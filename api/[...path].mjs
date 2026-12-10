import {createHash, createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual} from 'node:crypto';
import {AsyncLocalStorage} from 'node:async_hooks';
import {Readable} from 'node:stream';
import postgres from 'postgres';
import sharp from 'sharp';
import {createClient} from '@supabase/supabase-js';
import {analytics, analyze, categories, distance} from '../analysis.mjs';

const bucket = 'civiclens-media';
const transactions = new AsyncLocalStorage();
let database;
let storage;
let auditKey;

const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const digest = value => createHash('sha256').update(value).digest('hex');
const equal = (a, b) => {
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

function db() {
  if (!database) {
    if (!process.env.SUPABASE_DB_URL) fail(503, 'Database is not configured.');
    database = postgres(process.env.SUPABASE_DB_URL, {max: 1, prepare: false, connect_timeout: 10});
  }
  return database;
}

function objectStorage() {
  if (!storage) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      fail(503, 'File storage is not configured.');
    }
    storage = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {autoRefreshToken: false, persistSession: false}
    });
  }
  return storage;
}

function signingKey() {
  if (!auditKey) {
    const key = process.env.CIVIC_AUDIT_KEY || '';
    if (!/^[\da-f]{64}$/i.test(key)) fail(503, 'Audit signing key is not configured.');
    auditKey = Buffer.from(key, 'hex');
  }
  return auditKey;
}

function pgQuery(query) {
  let index = 0;
  return query.replace(/\?/g, () => '$' + (++index));
}

async function execute(query, params) {
  const client = transactions.getStore() || db();
  return client.unsafe(pgQuery(query), params);
}

function sql(query) {
  return {
    get: async (...params) => (await execute(query, params))[0],
    all: async (...params) => execute(query, params),
    run: async (...params) => execute(query, params)
  };
}

const tx = fn => db().begin(client => transactions.run(client, fn));
const stamp = hash => createHmac('sha256', signingKey()).update(hash).digest('hex');

async function body(req, max = 12 * 1024 * 1024) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) fail(415, 'Send JSON.');
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > max) fail(413, 'Request is too large.');
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks)); } catch { fail(400, 'Invalid JSON.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(422, 'Expected a JSON object.');
  return value;
}

async function rawBody(req, max) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > max) fail(413, 'Each file must be 4 MB or smaller.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function str(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    fail(422, label + ' must contain ' + min + '–' + max + ' characters.');
  }
  return value.trim();
}

function number(value, label, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    fail(422, label + ' must be between ' + min + ' and ' + max + '.');
  }
  return value;
}

const coordinates = value => ({
  lat: number(value.lat, 'Latitude', -90, 90),
  lng: number(value.lng, 'Longitude', -180, 180)
});

function password(value, salt) {
  return scryptSync(value, salt, 64).toString('hex');
}

function email(value) {
  const result = str(value, 'Email', 5, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) fail(422, 'Enter a valid email address.');
  return result;
}

function limit(key, max, window = 60000) {
  const now = Date.now();
  if (!globalThis.civicRates) globalThis.civicRates = new Map();
  const rates = globalThis.civicRates;
  if (rates.size > 2000) for (const [name, item] of rates) if (item.end <= now) rates.delete(name);
  let rate = rates.get(key);
  if (!rate || rate.end <= now) {
    rate = {end: now + window, count: 0};
    rates.set(key, rate);
  }
  if (++rate.count > max) fail(429, 'Too many requests. Wait and try again.');
}

function validateAttachment(mime, bytes, kind) {
  if (bytes.length < 16 || bytes.length > 4 * 1024 * 1024) {
    fail(422, 'Each file must be between 16 bytes and 4 MB.');
  }
  const head = bytes.subarray(0, 16).toString('hex');
  const signatures = kind === 'photo' || kind === 'evidence' ? {
    'image/jpeg': /^ffd8ff/,
    'image/png': /^89504e470d0a1a0a/,
    'image/webp': /^52494646.{8}57454250/
  } : {
    'audio/webm': /^1a45dfa3/,
    'audio/ogg': /^4f676753/,
    'audio/wav': /^52494646.{8}57415645/,
    'audio/mpeg': /^(494433|fff|ffe)/,
    'audio/mp4': /^(........66747970)/
  };
  if (!Object.hasOwn(signatures, mime) || !signatures[mime].test(head)) {
    fail(422, 'Unsupported ' + (kind === 'photo' || kind === 'evidence' ? 'image' : 'audio') + ' format.');
  }
  return {mime, bytes, hash: digest(bytes)};
}

async function quality(image) {
  try {
    const metadata = await sharp(image.bytes, {limitInputPixels: 32_000_000}).metadata();
    if (!metadata.width || !metadata.height || metadata.width * metadata.height > 32_000_000) {
      fail(422, 'Photo resolution exceeds 32 megapixels.');
    }
    const {data, info} = await sharp(image.bytes, {limitInputPixels: 32_000_000})
      .rotate()
      .greyscale()
      .resize({width: 512, height: 512, fit: 'inside', withoutEnlargement: true})
      .raw()
      .toBuffer({resolveWithObject: true});
    let brightnessTotal = 0, edgeTotal = 0, edgeCount = 0;
    for (const value of data) brightnessTotal += value;
    for (let y = 1; y < info.height - 1; y++) {
      for (let x = 1; x < info.width - 1; x++) {
        const i = y * info.width + x;
        const gx = -data[i - info.width - 1] - 2 * data[i - 1] - data[i + info.width - 1]
          + data[i - info.width + 1] + 2 * data[i + 1] + data[i + info.width + 1];
        const gy = -data[i - info.width - 1] - 2 * data[i - info.width] - data[i - info.width + 1]
          + data[i + info.width - 1] + 2 * data[i + info.width] + data[i + info.width + 1];
        edgeTotal += Math.min(255, (Math.abs(gx) + Math.abs(gy)) / 4);
        edgeCount++;
      }
    }
    const brightness = Math.round(brightnessTotal / data.length);
    const edgeDetail = Math.round((edgeCount ? edgeTotal / edgeCount : 0) * 10) / 10;
    const flags = [];
    if (Math.min(info.width, info.height) < 300) flags.push('small image');
    if (brightness < 45) flags.push('very dark');
    if (brightness > 220) flags.push('very bright');
    if (edgeDetail < 3) flags.push('low visible detail');
    return {width: metadata.width, height: metadata.height, brightness, edgeDetail, flags};
  } catch (error) {
    if (error.status) throw error;
    fail(422, 'The photo could not be decoded or exceeds 32 megapixels.');
  }
}

async function getObject(path) {
  const {data, error} = await objectStorage().storage.from(bucket).download(path);
  if (error || !data) {
    console.error('Supabase media download failed', error?.message || 'No object returned.');
    fail(503, 'Stored media is unavailable. Try again later.');
  }
  return Buffer.from(await data.arrayBuffer());
}

async function removeObjects(paths) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return;
  const {error} = await objectStorage().storage.from(bucket).remove(unique);
  if (error) {
    console.error('Supabase media cleanup failed', error.message);
    fail(503, 'The report changed, but attachment cleanup failed. Contact an administrator.');
  }
}

async function uploadRef(value, kind, user) {
  if (value == null || value === '') return null;
  if (!value || typeof value !== 'object' || typeof value.uploadId !== 'string') {
    fail(422, 'Invalid attachment reference.');
  }
  const item = await sql('SELECT * FROM pending_uploads WHERE id=? AND owner=? AND kind=?')
    .get(value.uploadId, user.id, kind);
  if (!item) fail(422, 'Attachment expired or does not belong to this account. Upload it again.');
  return item;
}

async function attach(report, kind, value, user) {
  const item = await uploadRef(value, kind, user);
  if (!item) return null;
  await sql('INSERT INTO media (report,kind,mime,hash,object_path) VALUES (?,?,?,?,?)')
    .run(report, kind, item.mime, item.hash, item.object_path);
  await sql('DELETE FROM pending_uploads WHERE id=?').run(item.id);
  return item;
}

async function upload(req, kind, user) {
  if (!user) fail(401, 'Sign in to upload a file.');
  if (kind === 'evidence' ? user.role !== 'authority' : user.role !== 'citizen') {
    fail(403, 'This account cannot upload that attachment.');
  }
  const mime = (req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
  const bytes = await rawBody(req, 4 * 1024 * 1024);
  const item = validateAttachment(mime, bytes, kind);
  const id = randomUUID();
  const objectPath = 'uploads/' + user.id + '/' + id;
  const {error} = await objectStorage().storage.from(bucket).upload(objectPath, bytes, {
    contentType: mime,
    upsert: false
  });
  if (error) {
    console.error('Supabase media upload failed', error.message);
    fail(503, 'Could not store the attachment. Try again.');
  }
  try {
    await sql(`INSERT INTO pending_uploads (id,owner,kind,mime,hash,object_path,created)
      VALUES (?,?,?,?,?,?,?)`).run(id, user.id, kind, mime, item.hash, objectPath, Date.now());
  } catch (error) {
    await removeObjects([objectPath]);
    throw error;
  }
  return {uploadId: id};
}

async function vision(uploaded) {
  if (!uploaded) return null;
  const image = {mime: uploaded.mime, bytes: await getObject(uploaded.object_path)};
  const metrics = await quality(image);
  const summary = metrics.width + ' × ' + metrics.height + ' px · luminance ' + metrics.brightness
    + '/255 · edge detail ' + metrics.edgeDetail + '/255'
    + (metrics.flags.length ? ' · ' + metrics.flags.join(', ') : ' · no image quality flags');
  if (!process.env.CIVIC_VISION_MODEL) return {state: 'quality', message: summary, metrics};
  try {
    const response = await fetch((process.env.CIVIC_OLLAMA || 'http://127.0.0.1:11434')
      + '/api/generate', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        model: process.env.CIVIC_VISION_MODEL,
        stream: false,
        images: [image.bytes.toString('base64')],
        prompt: 'Describe only visible evidence of public infrastructure or environmental damage in this image. Identify visible hazards, if any. If unclear say so. Do not infer locations or people’s identities. Keep it under 70 words.'
      })
    });
    if (!response.ok) throw new Error('Vision service returned ' + response.status);
    const result = await response.json();
    if (!result.response?.trim()) throw new Error('Empty vision response');
    const semantic = result.response.trim().slice(0, 1200);
    return {state: 'analyzed', message: summary + ' · ' + semantic, metrics, semantic};
  } catch (error) {
    console.error('Vision processing failed', error.message);
    return {state: 'unavailable', message: summary + ' · Semantic vision service unavailable.', metrics};
  }
}

async function reportBy(id) {
  return sql('SELECT * FROM reports WHERE id=? AND deleted=false').get(id);
}

async function shared(id) {
  return !!(await sql('SELECT 1 FROM report_shares WHERE report=?').get(id));
}

function avatar(name) {
  return name.split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toUpperCase();
}

async function profile(user) {
  if (!user) return null;
  const {id, name, email: address, role} = user;
  const stats = await sql(`SELECT count(*)::int AS reports, count(resolved_at)::int AS resolved
    FROM reports WHERE owner=? AND deleted=false`).get(id);
  const votes = await sql(`SELECT count(*)::int AS n FROM reactions x JOIN reports r ON r.id=x.report
    WHERE x.user_id=? AND x.kind='vote' AND r.deleted=false`).get(id);
  const joined = await sql('SELECT joined FROM account_dates WHERE user_id=?').get(id);
  return {
    id, name, email: address, role, joinedAt: joined?.joined ?? null,
    avatar: avatar(name), points: stats.reports * 100 + votes.n * 10,
    resolved: stats.resolved, complaints: stats.reports
  };
}

async function allowed(report, user) {
  return !!user && (user.role === 'authority' || report.owner === user.id);
}

async function view(report, user) {
  if (!report) return null;
  const privateAccess = await allowed(report, user);
  const published = await shared(report.id);
  const actor = await sql('SELECT name FROM users WHERE id=?').get(report.owner);
  const name = privateAccess || published ? actor.name : 'Community member';
  const visible = privateAccess ? report : {
    id: report.id, title: report.title, description: report.description,
    category: report.category, department: report.department, severity: report.severity,
    status: report.status, created: report.created, updated: report.updated,
    location: report.location, lat: report.lat, lng: report.lng,
    resolved_at: report.resolved_at, method: report.method
  };
  const reactions = user?.id
    ? await sql('SELECT kind FROM reactions WHERE user_id=? AND report=?').all(user.id, report.id) : [];
  const candidate = privateAccess && report.duplicate ? await reportBy(report.duplicate) : null;
  const duplicate = privateAccess && report.duplicate
    ? (candidate && (!user || await allowed(candidate, user) || await shared(candidate.id)) ? candidate.id : true)
    : null;
  const voteCount = await sql(`SELECT count(*)::int AS n FROM reactions
    WHERE report=? AND kind='vote'`).get(report.id);
  const media = await sql(`SELECT kind,mime,hash FROM media WHERE report=? ORDER BY kind`).all(report.id);
  return {
    ...visible, duplicate, vision: visible.vision && JSON.parse(visible.vision),
    shared: published, authorName: name, authorAvatar: avatar(name),
    votes: voteCount.n,
    voted: reactions.some(item => item.kind === 'vote'),
    saved: reactions.some(item => item.kind === 'bookmark'),
    media: media.filter(item => privateAccess || item.kind === 'photo' || item.kind === 'evidence')
  };
}

async function current(req) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)civic_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return null;
  return sql(`SELECT u.id,u.name,u.email,u.role FROM users u
    JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?`).get(digest(token), Date.now());
}

async function reportComments(id) {
  const rows = await sql(`SELECT c.id,c.text,c.created,u.name FROM comments c
    JOIN users u ON u.id=c.author WHERE c.report=? ORDER BY c.created`).all(id);
  return rows.map(comment => ({
    id: comment.id, text: comment.text, createdAt: comment.created,
    authorName: comment.name, authorAvatar: avatar(comment.name)
  }));
}

async function notify(report, message) {
  await sql('INSERT INTO notifications (owner,report,message,at) VALUES (?,?,?,?)')
    .run(report.owner, report.id, message, Date.now());
}

async function addAudit(report, actor, action, payload) {
  const head = await sql('SELECT seq,hash FROM ledger_head WHERE id=true FOR UPDATE').get();
  const latest = await sql('SELECT seq,hash FROM ledger ORDER BY seq DESC LIMIT 1').get();
  if (!head || Number(head.seq) !== Number(latest?.seq || 0)
    || head.hash !== (latest?.hash || '0'.repeat(64))) {
    fail(503, 'Audit ledger integrity check failed.');
  }
  const block = {
    seq: Number(head.seq) + 1, previous: head.hash,
    report, actor, action, at: Date.now(), payload: JSON.stringify(payload)
  };
  const hash = digest(JSON.stringify(block));
  await sql(`INSERT INTO ledger (seq,previous,report,actor,action,at,payload,hash,signature)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(...Object.values(block), hash, stamp(hash));
  await sql('UPDATE ledger_head SET seq=?,hash=? WHERE id=true').run(block.seq, hash);
}

function auditValid(blocks) {
  let previous = '0'.repeat(64);
  return blocks.every(({hash, signature, ...block}, index) => {
    const valid = block.previous === previous && Number(block.seq) === index + 1
      && digest(JSON.stringify({...block, seq: Number(block.seq), at: Number(block.at)})) === hash
      && equal(signature, stamp(hash));
    previous = hash;
    return valid;
  });
}

async function session(req, res, user) {
  const token = randomBytes(32).toString('hex');
  const existing = req.headers.cookie?.match(/(?:^|;\s*)civic_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (existing) await sql('DELETE FROM sessions WHERE token=?').run(digest(existing));
  await sql('DELETE FROM sessions WHERE expires<=?').run(Date.now());
  await sql('INSERT INTO sessions (token,user_id,expires) VALUES (?,?,?)')
    .run(digest(token), user.id, Date.now() + 7 * 86400000);
  res.setHeader('Set-Cookie', 'civic_session=' + token + '; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=604800');
  return profile(user);
}

const states = {
  submitted: ['assigned'],
  assigned: ['in_progress'],
  in_progress: ['resolved'],
  resolved: [],
  verified: []
};

async function api(req, res, path, url) {
  const method = req.method;
  if (method === 'POST' && ['/api/register', '/api/login'].includes(path)) {
    limit('auth:' + (req.socket?.remoteAddress || 'unknown'), 25, 600000);
    const value = await body(req, 16000);
    const login = email(value.email);
    const pass = str(value.password, 'Password', path.endsWith('register') ? 12 : 1, 128);
    if (path.endsWith('register')) {
      const name = str(value.name, 'Name', 2, 100);
      if (await sql('SELECT id FROM users WHERE email=?').get(login)) fail(409, 'An account already uses this email.');
      return session(req, res, await tx(async () => {
        const salt = randomBytes(16).toString('hex'), id = randomUUID();
        await sql('INSERT INTO users (id,name,email,salt,password,role) VALUES (?,?,?,?,?,?)')
          .run(id, name, login, salt, password(pass, salt), 'citizen');
        await sql('INSERT INTO account_dates (user_id,joined) VALUES (?,?)').run(id, Date.now());
        return {id, name, email: login, role: 'citizen'};
      }));
    }
    const user = await sql('SELECT * FROM users WHERE email=?').get(login);
    const comparison = password(pass, user?.salt || '0'.repeat(32));
    if (!user || !equal(comparison, user.password)) fail(401, 'Invalid email or password.');
    return session(req, res, user);
  }

  if (method === 'POST' && path === '/api/sensors') {
    const token = req.headers.authorization?.match(/^Bearer ([^ ]+)$/)?.[1];
    let configured;
    try { configured = JSON.parse(process.env.CIVIC_SENSOR_KEYS || '{}'); } catch { fail(503, 'Sensor keys are misconfigured.'); }
    const device = token && Object.entries(configured).find(([, value]) =>
      typeof value === 'string' && value.length >= 24 && equal(digest(value), digest(token)))?.[0];
    if (!device) fail(401, 'Invalid sensor credentials.');
    limit('sensor:' + device, 120);
    const value = await body(req, 16000), point = coordinates(value);
    const level = number(value.level, 'Water level (cm)', 0, 100000);
    const threshold = number(value.threshold, 'Alert threshold (cm)', 0.1, 100000);
    const taken = value.taken == null ? Date.now() : number(value.taken, 'Reading timestamp', 0, Date.now() + 300000);
    await sql(`INSERT INTO readings (device,taken,lat,lng,level,threshold) VALUES (?,?,?,?,?,?)
      ON CONFLICT (device,taken) DO NOTHING`).run(device, taken, point.lat, point.lng, level, threshold);
    return {device, taken};
  }

  const user = await current(req);
  const uploadMatch = path.match(/^\/api\/uploads\/(photo|audio|evidence)$/);
  if (method === 'POST' && uploadMatch) return upload(req, uploadMatch[1], user);

  if (path === '/api/session' && method === 'GET') return {user: await profile(user), categories};
  if (path === '/api/community/summary' && method === 'GET') {
    const counts = await sql(`SELECT r.category,count(*)::int AS total,
      count(r.resolved_at)::int AS resolved FROM reports r JOIN report_shares s ON s.report=r.id
      WHERE r.deleted=false GROUP BY r.category ORDER BY total DESC,r.category`).all();
    return {
      categories: counts,
      total: counts.reduce((total, row) => total + row.total, 0),
      resolved: counts.reduce((total, row) => total + row.resolved, 0)
    };
  }
  if (path === '/api/community' && method === 'GET') {
    const reports = await sql(`SELECT r.* FROM reports r JOIN report_shares sh ON sh.report=r.id
      WHERE r.deleted=false ORDER BY r.created DESC LIMIT 250`).all();
    return Promise.all(reports.map(report => view(report, user || {})));
  }
  if (path === '/api/profile' && method === 'PATCH') {
    if (!user) fail(401, 'Sign in to continue.');
    const value = await body(req, 4000), name = str(value.name, 'Name', 2, 100);
    await sql('UPDATE users SET name=? WHERE id=?').run(name, user.id);
    return profile({...user, name});
  }
  const publicMedia = method === 'GET' && /^\/api\/reports\/[\da-f-]{36}\/(photo|evidence)$/.test(path);
  if (!user && !publicMedia) fail(401, 'Sign in to continue.');
  if (path === '/api/logout' && method === 'POST') {
    const token = req.headers.cookie?.match(/(?:^|;\s*)civic_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (token) await sql('DELETE FROM sessions WHERE token=?').run(digest(token));
    res.setHeader('Set-Cookie', 'civic_session=; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=0');
    return {ok: true};
  }
  if (path === '/api/bookmarks' && method === 'GET') {
    const rows = await sql(`SELECT r.* FROM reports r JOIN reactions x ON x.report=r.id
      WHERE x.user_id=? AND x.kind='bookmark' AND r.deleted=false
      AND (?='authority' OR r.owner=? OR EXISTS(SELECT 1 FROM report_shares s WHERE s.report=r.id))
      ORDER BY r.created DESC`).all(user.id, user.role, user.id);
    return Promise.all(rows.map(report => view(report, user)));
  }
  if (path === '/api/reports' && method === 'GET') {
    const rows = user.role === 'authority'
      ? await sql('SELECT * FROM reports WHERE deleted=false ORDER BY created DESC').all()
      : await sql('SELECT * FROM reports WHERE owner=? AND deleted=false ORDER BY created DESC').all(user.id);
    return Promise.all(rows.map(report => view(report, user)));
  }
  if (path === '/api/reports' && method === 'POST') {
    if (user.role !== 'citizen') fail(403, 'Report submission requires a citizen account.');
    limit('report:' + user.id, 15);
    const value = await body(req), point = coordinates(value);
    const title = str(value.title, 'Title', 3, 150);
    const description = str(value.description ?? '', 'Description', 0, 4000);
    const transcript = str(value.transcript ?? '', 'Transcript', 0, 4000);
    const location = str(value.location, 'Location label', 2, 200);
    const language = value.language || 'en';
    if (!['en', 'ta', 'hi', 'other'].includes(language)) fail(422, 'Choose a supported report language.');
    const category = value.category || null;
    if (category && !Object.hasOwn(categories, category)) fail(422, 'Unknown category.');
    const photo = await uploadRef(value.photo, 'photo', user);
    const audio = await uploadRef(value.audio, 'audio', user);
    if (!description && !transcript && !photo && !audio) fail(422, 'Add a description, transcript, photo or audio.');
    const visual = await vision(photo);
    return tx(async () => {
      const matches = await sql(`SELECT * FROM reports WHERE deleted=false
        AND status IN ('submitted','assigned','in_progress') AND created>=?`)
        .all(Date.now() - 90 * 86400000);
      const result = analyze({
        title,
        description: description + (visual?.state === 'analyzed' ? ' ' + visual.semantic : ''),
        transcript, category, ...point
      }, matches);
      const id = randomUUID(), created = Date.now();
      await sql(`INSERT INTO reports
        (id,owner,title,description,transcript,location,lat,lng,category,department,severity,duplicate,
         method,language,vision,status,created,updated)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'submitted',?,?)`)
        .run(id, user.id, title, description, transcript, location, point.lat, point.lng,
          result.category, result.department, result.severity, result.duplicate,
          result.method, language, visual ? JSON.stringify(visual) : null, created, created);
      await attach(id, 'photo', value.photo, user);
      await attach(id, 'audio', value.audio, user);
      if (value.share === true) await sql('INSERT INTO report_shares (report) VALUES (?)').run(id);
      const report = await view(await reportBy(id), user);
      await addAudit(id, user.id, 'submitted', report);
      await notify(report, 'Your report was submitted.');
      return report;
    });
  }
  if (path === '/api/notifications' && method === 'GET') {
    return sql(`SELECT id,owner,report,message,at,is_read AS read FROM notifications
      WHERE owner=? ORDER BY id DESC LIMIT 100`).all(user.id);
  }
  if (path === '/api/notifications/read' && method === 'POST') {
    await sql('UPDATE notifications SET is_read=true WHERE owner=?').run(user.id);
    return {ok: true};
  }
  if (path === '/api/dashboard' && method === 'GET') {
    if (user.role !== 'authority') fail(403, 'Authority access required.');
    let reports = await sql('SELECT * FROM reports WHERE deleted=false').all();
    let sensors = await sql('SELECT * FROM readings WHERE taken>=? ORDER BY taken DESC LIMIT 10000')
      .all(Date.now() - 30 * 86400000);
    if (url.searchParams.has('radius')) {
      const point = coordinates({lat: Number(url.searchParams.get('lat')), lng: Number(url.searchParams.get('lng'))});
      const radius = number(Number(url.searchParams.get('radius')), 'Radius (km)', 0.05, 500) * 1000;
      reports = reports.filter(report => distance(point, report) <= radius);
      sensors = sensors.filter(sensor => distance(point, sensor) <= radius);
    }
    const latest = [...new Map(sensors.slice().reverse().map(sensor => [sensor.device, sensor])).values()]
      .sort((a, b) => b.taken - a.taken);
    return {
      ...analytics(reports, sensors), sensors: latest,
      totals: {reports: reports.length, closed: reports.filter(report => report.resolved_at).length}
    };
  }
  if (path === '/api/ledger' && method === 'GET') {
    if (user.role !== 'authority') fail(403, 'Authority access required.');
    const blocks = await sql('SELECT * FROM ledger ORDER BY seq').all();
    const head = await sql('SELECT seq,hash FROM ledger_head WHERE id=true').get();
    const latest = blocks.at(-1);
    const valid = auditValid(blocks) && !!head
      && Number(head.seq) === Number(latest?.seq || 0)
      && head.hash === (latest?.hash || '0'.repeat(64));
    return {valid, blocks};
  }

  const match = path.match(/^\/api\/reports\/([\da-f-]{36})(?:\/(history|status|verify|photo|audio|evidence|comments|vote|bookmark))?$/);
  if (!match) fail(404, 'Endpoint not found.');
  const [, id, action] = match;
  const report = await reportBy(id);
  const privateAccess = report && await allowed(report, user);
  const published = report && await shared(id);
  if (!report || (!privateAccess && !published)) fail(404, 'Report not found.');
  if (method === 'GET' && !action) return view(report, user || {});
  if (action === 'comments' && method === 'GET') return reportComments(id);
  if (action === 'comments' && method === 'POST') {
    limit('comment:' + user.id, 30);
    const value = await body(req, 8000);
    const comment = str(value.text, 'Comment', 1, 1000), created = Date.now(), commentId = randomUUID();
    return tx(async () => {
      const live = await reportBy(id);
      if (!live || (!await allowed(live, user) && !await shared(id))) fail(404, 'Report not found.');
      await sql('INSERT INTO comments (id,report,author,text,created) VALUES (?,?,?,?,?)')
        .run(commentId, id, user.id, comment, created);
      if (live.owner !== user.id) await notify(live, 'New comment on your report.');
      return {id: commentId, text: comment, createdAt: created, authorName: user.name, authorAvatar: avatar(user.name)};
    });
  }
  if (['vote', 'bookmark'].includes(action) && method === 'POST') {
    const value = await body(req, 4000);
    if (typeof value.active !== 'boolean') fail(422, 'Provide the desired reaction state.');
    return tx(async () => {
      const live = await reportBy(id);
      if (!live || (!await allowed(live, user) && !await shared(id))) fail(404, 'Report not found.');
      if (value.active) {
        await sql(`INSERT INTO reactions (user_id,report,kind) VALUES (?,?,?)
          ON CONFLICT (user_id,report,kind) DO NOTHING`).run(user.id, id, action);
      } else {
        await sql('DELETE FROM reactions WHERE user_id=? AND report=? AND kind=?').run(user.id, id, action);
      }
      const votes = await sql(`SELECT count(*)::int AS n FROM reactions
        WHERE report=? AND kind='vote'`).get(id);
      return {active: value.active, votes: votes.n};
    });
  }
  if (!privateAccess && !['photo', 'evidence'].includes(action)) fail(404, 'Report not found.');

  if (method === 'GET' && ['photo', 'audio', 'evidence'].includes(action)) {
    const media = await sql('SELECT mime,object_path FROM media WHERE report=? AND kind=?').get(id, action);
    if (!media) fail(404, 'Attachment not found.');
    const bytes = await getObject(media.object_path), length = bytes.length;
    const raw = req.headers.range;
    if (raw) {
      const range = raw.match(/^bytes=(\d*)-(\d*)$/);
      const start = range?.[1] ? Number(range[1]) : Math.max(0, length - Number(range?.[2] || 0));
      const end = range?.[1] && range[2] ? Math.min(length - 1, Number(range[2])) : length - 1;
      if (!range || start > end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
        res.writeHead(416, {'Content-Range': 'bytes */' + length});
        res.end();
        return;
      }
      res.writeHead(206, {
        'Content-Type': media.mime, 'Accept-Ranges': 'bytes',
        'Content-Range': 'bytes ' + start + '-' + end + '/' + length,
        'Content-Length': end - start + 1
      });
      res.end(bytes.subarray(start, end + 1));
      return;
    }
    res.writeHead(200, {
      'Content-Type': media.mime, 'Accept-Ranges': 'bytes', 'Content-Length': length
    });
    res.end(bytes);
    return;
  }
  if (method === 'GET' && action === 'history') {
    const blocks = await sql('SELECT * FROM ledger ORDER BY seq').all();
    const head = await sql('SELECT seq,hash FROM ledger_head WHERE id=true').get();
    const latest = blocks.at(-1);
    const valid = auditValid(blocks) && !!head
      && Number(head.seq) === Number(latest?.seq || 0)
      && head.hash === (latest?.hash || '0'.repeat(64));
    const latestResolution = blocks.findLast(block => block.report === id && block.action === 'resolved');
    const proof = await sql(`SELECT hash,object_path FROM media
      WHERE report=? AND kind='evidence'`).get(id);
    const proofHash = latestResolution && valid ? JSON.parse(latestResolution.payload).evidence : null;
    const hasResolution = ['resolved', 'verified'].includes(report.status);
    let evidence = null;
    if (proof || hasResolution && proofHash) {
      const bytes = proof ? await getObject(proof.object_path) : null;
      evidence = {valid: !!proof && !!proofHash && proof.hash === proofHash && digest(bytes) === proofHash};
    }
    return {
      valid, evidence,
      events: blocks.filter(block => block.report === id).map(block => ({
        action: block.action, at: Number(block.at), hash: block.hash,
        note: block.action === 'submitted' ? null : JSON.parse(block.payload).note || null
      }))
    };
  }
  if (method === 'PATCH' && !action) {
    if (report.owner !== user.id || report.status !== 'submitted') {
      fail(403, 'Only the owner can edit a newly submitted report.');
    }
    const value = await body(req, 20000);
    return tx(async () => {
      const live = await reportBy(id);
      if (!live || live.status !== 'submitted') fail(409, 'Report changed. Reload and try again.');
      const title = value.title === undefined ? live.title : str(value.title, 'Title', 3, 150);
      const description = value.description === undefined ? live.description : str(value.description, 'Description', 0, 4000);
      if (!description && !live.transcript && await sql('SELECT 1 FROM media WHERE report=?').get(id) === undefined) {
        fail(422, 'Add a description.');
      }
      const visual = live.vision && JSON.parse(live.vision);
      const category = value.category === undefined
        ? (live.method.startsWith('Citizen category') ? live.category : null) : value.category;
      if (category !== null && !Object.hasOwn(categories, category)) fail(422, 'Unknown category.');
      const matches = await sql(`SELECT * FROM reports WHERE id<>? AND deleted=false
        AND status IN ('submitted','assigned','in_progress') AND created>=?`)
        .all(id, Date.now() - 90 * 86400000);
      const result = analyze({
        ...live, title,
        description: description + (visual?.semantic ? ' ' + visual.semantic : ''),
        category
      }, matches);
      await sql(`UPDATE reports SET title=?,description=?,category=?,department=?,severity=?,
        duplicate=?,method=?,updated=? WHERE id=?`)
        .run(title, description, result.category, result.department, result.severity,
          result.duplicate, result.method, Date.now(), id);
      if (value.share === true) {
        await sql('INSERT INTO report_shares (report) VALUES (?) ON CONFLICT (report) DO NOTHING').run(id);
      }
      if (value.share === false) await sql('DELETE FROM report_shares WHERE report=?').run(id);
      const details = await view(await reportBy(id), user);
      await addAudit(id, user.id, 'edited', details);
      return details;
    });
  }
  if (method === 'DELETE' && !action) {
    if (report.owner !== user.id || report.status !== 'submitted') {
      fail(403, 'Only the owner can withdraw a newly submitted report.');
    }
    const paths = await tx(async () => {
      const live = await reportBy(id);
      if (!live || live.status !== 'submitted') fail(409, 'Report changed. Reload and try again.');
      const media = await sql('SELECT object_path FROM media WHERE report=?').all(id);
      await sql('UPDATE reports SET deleted=true,updated=? WHERE id=?').run(Date.now(), id);
      await sql('DELETE FROM media WHERE report=?').run(id);
      await sql('UPDATE reports SET duplicate=NULL WHERE duplicate=?').run(id);
      await addAudit(id, user.id, 'withdrawn', {});
      return media.map(item => item.object_path);
    });
    await removeObjects(paths);
    return {ok: true};
  }
  if (method === 'POST' && ['status', 'verify'].includes(action)) {
    const value = await body(req);
    const note = str(value.note ?? '', 'Update note', 3, 1500);
    const proof = action === 'status' && value.status === 'resolved'
      ? await uploadRef(value.evidence, 'evidence', user) : null;
    if (value.evidence && !proof) fail(422, 'Resolution evidence is required.');
    if (proof) await quality({bytes: await getObject(proof.object_path)});
    const oldEvidence = [];
    const result = await tx(async () => {
      const live = await reportBy(id);
      if (!live) fail(404, 'Report not found.');
      let status, department = live.department, resolvedAt = live.resolved_at;
      if (action === 'status') {
        if (user.role !== 'authority') fail(403, 'Authority access required.');
        status = value.status;
        if (!states[live.status].includes(status)) fail(409, 'That status transition is unavailable.');
        if (value.department !== undefined) {
          if (status !== 'assigned' || !Object.values(categories).some(item => item[1] === value.department)) {
            fail(422, 'Select a valid department at assignment.');
          }
          department = value.department;
        }
        if (status === 'resolved') {
          resolvedAt = Date.now();
          await attach(id, 'evidence', value.evidence, user);
        }
      } else {
        if (live.owner !== user.id || user.role !== 'citizen') fail(403, 'Only the reporting citizen can verify.');
        if (live.status !== 'resolved') fail(409, 'Only resolved reports can be reviewed.');
        if (typeof value.accept !== 'boolean') fail(422, 'Choose whether the issue was resolved.');
        status = value.accept ? 'verified' : 'in_progress';
        if (!value.accept) {
          resolvedAt = null;
          const evidence = await sql(`SELECT object_path FROM media WHERE report=?
            AND kind='evidence'`).get(id);
          if (evidence) oldEvidence.push(evidence.object_path);
          await sql(`DELETE FROM media WHERE report=? AND kind='evidence'`).run(id);
        }
      }
      await sql(`UPDATE reports SET status=?,department=?,updated=?,resolved_at=? WHERE id=?`)
        .run(status, department, Date.now(), resolvedAt, id);
      await addAudit(id, user.id, status, {
        note, department, evidence: proof?.hash || null, from: live.status
      });
      await notify(live, 'Report ' + status.replaceAll('_', ' ') + '. ' + note);
      return view(await reportBy(id), user);
    });
    await removeObjects(oldEvidence);
    return result;
  }
  fail(405, 'Method not allowed.');
}

async function handleNode(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('Cache-Control', 'no-store');
  try {
    const url = new URL(req.url, 'https://civiclens.invalid');
    if (!url.pathname.startsWith('/api/')) fail(404, 'Endpoint not found.');
    if (req.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Cross-site API requests are blocked.');
    const result = await api(req, res, url.pathname, url);
    if (res.writableEnded) return;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(result));
  } catch (error) {
    if (!error.status) console.error(error);
    if (res.headersSent) return;
    const status = error.status || (error.code === '23505' ? 409 : 500);
    const message = error.status ? error.message
      : error.code === '23505' ? 'A record with these details already exists.'
      : 'Server error. Try again.';
    res.writeHead(status, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({error: message}));
  }
}

export default {
  async fetch(request) {
    const responseHeaders = new Headers();
    let status = 200, responseBody = null, headersSent = false, writableEnded = false;
    const req = {
      method: request.method,
      url: request.url,
      headers: Object.fromEntries(request.headers.entries()),
      socket: {remoteAddress: request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown'},
      async *[Symbol.asyncIterator]() {
        if (!request.body) return;
        const stream = Readable.fromWeb(request.body);
        for await (const chunk of stream) yield chunk;
      }
    };
    const res = {
      setHeader(name, value) { responseHeaders.set(name, String(value)); },
      writeHead(code, headers = {}) {
        status = code;
        for (const [name, value] of Object.entries(headers)) responseHeaders.set(name, String(value));
        headersSent = true;
      },
      end(value = null) {
        responseBody = value;
        writableEnded = true;
        headersSent = true;
      },
      get headersSent() { return headersSent; },
      get writableEnded() { return writableEnded; }
    };
    await handleNode(req, res);
    return new Response(responseBody, {status, headers: responseHeaders});
  }
};

export {quality, validateAttachment};
