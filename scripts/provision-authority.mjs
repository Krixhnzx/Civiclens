import {createHash, createHmac, randomBytes, randomUUID, scryptSync} from 'node:crypto';
import postgres from 'postgres';

const connection = process.env.SUPABASE_DB_URL;
const keyValue = process.env.CIVIC_AUDIT_KEY || '';
const email = (process.argv[2] || '').trim().toLowerCase();
const password = process.env.CIVIC_AUTHORITY_PASSWORD || '';

if (!connection) throw new Error('Set SUPABASE_DB_URL before provisioning an authority.');
if (!/^[\da-f]{64}$/i.test(keyValue)) throw new Error('Set CIVIC_AUDIT_KEY to the same 64-character hex key used by Vercel.');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Provide a valid authority email address.');
if (password.length < 12 || password.length > 128) throw new Error('CIVIC_AUTHORITY_PASSWORD must be 12–128 characters.');

const database = postgres(connection, {max: 1, prepare: false, connect_timeout: 10});
const id = randomUUID();
const salt = randomBytes(16).toString('hex');
const hashPassword = scryptSync(password, salt, 64).toString('hex');
const auditKey = Buffer.from(keyValue, 'hex');
const digest = value => createHash('sha256').update(value).digest('hex');

try {
  await database.begin(async transaction => {
    const existing = await transaction`SELECT id FROM users WHERE email=${email}`;
    if (existing.length) throw new Error('An account already uses this email.');

    await transaction`
      INSERT INTO users (id,name,email,salt,password,role)
      VALUES (${id},${'Municipal Operations'},${email},${salt},${hashPassword},${'authority'})`;
    await transaction`
      INSERT INTO account_dates (user_id,joined) VALUES (${id},${Date.now()})`;

    const previous = await transaction`SELECT seq,hash FROM ledger_head WHERE id=true FOR UPDATE`;
    const latest = await transaction`SELECT seq,hash FROM ledger ORDER BY seq DESC LIMIT 1`;
    if (!previous[0] || Number(previous[0].seq) !== Number(latest[0]?.seq || 0)
      || previous[0].hash !== (latest[0]?.hash || '0'.repeat(64))) {
      throw new Error('Audit ledger integrity check failed.');
    }
    const block = {
      seq: Number(previous[0]?.seq || 0) + 1,
      previous: previous[0]?.hash || '0'.repeat(64),
      report: null,
      actor: id,
      action: 'authority_provisioned',
      at: Date.now(),
      payload: JSON.stringify({role: 'authority'})
    };
    const blockHash = digest(JSON.stringify(block));
    const signature = createHmac('sha256', auditKey).update(blockHash).digest('hex');
    await transaction`
      INSERT INTO ledger (seq,previous,report,actor,action,at,payload,hash,signature)
      VALUES (${block.seq},${block.previous},${block.report},${block.actor},${block.action},
        ${block.at},${block.payload},${blockHash},${signature})`;
    await transaction`
      UPDATE ledger_head SET seq=${block.seq},hash=${blockHash} WHERE id=true`;
  });
  console.log('Authority account created.');
} finally {
  await database.end();
}
