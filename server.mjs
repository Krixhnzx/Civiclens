import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes, randomUUID, createHash, createHmac, scryptSync, timingSafeEqual} from 'node:crypto';
import {categories, analyze, analytics, distance} from './analysis.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const data=resolve(process.env.CIVIC_DATA || root+'/data');
mkdirSync(data,{recursive:true,mode:0o700});
const db=new DatabaseSync(data+'/civiclens.sqlite');
db.exec(readFileSync(root+'/schema.sql','utf8'));
const sql=(query)=>db.prepare(query);
const digest=value=>createHash('sha256').update(value).digest('hex');
const secretFile=data+'/audit.key';
try { writeFileSync(secretFile,randomBytes(32),{flag:'wx',mode:0o600}); } catch(e) { if(e.code!=='EEXIST')throw e; }
const auditKey=readFileSync(secretFile);
function equal(a,b){
 const left=Buffer.from(a),right=Buffer.from(b);
 return left.length===right.length && timingSafeEqual(left,right);
}
const stamp=(hash)=>createHmac('sha256',auditKey).update(hash).digest('hex');
function tx(fn){
 db.exec('BEGIN IMMEDIATE');
 try {const value=fn();db.exec('COMMIT');return value;}
 catch(e){db.exec('ROLLBACK');throw e;}
}
function addAudit(report,actor,action,payload){
 const previous=sql('SELECT seq,hash FROM ledger ORDER BY seq DESC LIMIT 1').get();
 const block={seq:(previous?.seq||0)+1,previous:previous?.hash||'0'.repeat(64),report,actor,action,at:Date.now(),payload:JSON.stringify(payload)};
 const hash=digest(JSON.stringify(block));
 sql('INSERT INTO ledger VALUES (?,?,?,?,?,?,?,?,?)').run(...Object.values(block),hash,stamp(hash));
}
function auditValid(blocks){
 let previous='0'.repeat(64);
 return blocks.every(({hash,signature,...block},i)=>{
   const valid=block.previous===previous && block.seq===i+1 && digest(JSON.stringify(block))===hash && equal(signature,stamp(hash));
   previous=hash;
   return valid;
 });
}
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
function str(v, label, min, max){
 if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)fail(422,label+' must contain '+min+'–'+max+' characters.');
 return v.trim();
}
function number(v, label, min, max){
 if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail(422,label+' must be between '+min+' and '+max+'.');
 return v;
}
const coordinates=p=>({lat:number(p.lat,'Latitude',-90,90),lng:number(p.lng,'Longitude',-180,180)});
function password(pass,salt){return scryptSync(pass,salt,64).toString('hex');}
function addUser(name,email,pass,role){
 const salt=randomBytes(16).toString('hex'),id=randomUUID();
 sql('INSERT INTO users VALUES (?,?,?,?,?,?)').run(id,name,email,salt,password(pass,salt),role);
 sql('INSERT INTO account_dates VALUES (?,?)').run(id,Date.now());
 return {id,name,email,role};
}
function email(s){
 const value=str(s,'Email',5,254).toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))fail(422,'Enter a valid email address.');
 return value;
}
if(process.argv[2]==='authority'){
 const login=email(process.argv[3]);
 const pass=str(process.env.CIVIC_AUTHORITY_PASSWORD,'Password',12,128);
 if(sql('SELECT id FROM users WHERE email=?').get(login))throw new Error('Email already registered.');
 tx(()=>{const u=addUser('Municipal Operations',login,pass,'authority');addAudit(null,u.id,'authority_provisioned',{role:u.role});});
 console.log('Authority account created.');
 process.exit(0);
}
const secure=process.env.CIVIC_SECURE_COOKIE==='1'?'; Secure':'';
const cookie=(value,max)=>'civic_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+max+secure;
const sessionToken=req=>req.headers.cookie?.match(/(?:^|;\s*)civic_session=([a-f0-9]{64})(?:;|$)/)?.[1];
function current(req){
 const token=sessionToken(req);
 return token && sql('SELECT u.id,u.name,u.email,u.role FROM users u JOIN sessions s ON s.user=u.id WHERE s.token=? AND s.expires>?').get(digest(token),Date.now());
}
function session(req,res,user){
 const token=randomBytes(32).toString('hex');
 const existing=sessionToken(req);
 if(existing)sql('DELETE FROM sessions WHERE token=?').run(digest(existing));
 sql('DELETE FROM sessions WHERE expires<=?').run(Date.now());
 sql('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),user.id,Date.now()+7*86400000);
 res.setHeader('Set-Cookie',cookie(token,604800));
 return profile(user);
}
const rates=new Map();
function limit(key, max, window=60000) {
 const now=Date.now();
 if(rates.size>2000)for(const [k,v] of rates)if(v.end<=now)rates.delete(k);
 let rate=rates.get(key);
 if(!rate||rate.end<=now){rate={end:now+window,count:0};rates.set(key,rate);}
 if(++rate.count>max)fail(429,'Too many requests. Wait and try again.');
}
async function body(req,max=12*1024*1024){
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail(415,'Send JSON.');
 const chunks=[];let length=0;
 for await(const chunk of req){length+=chunk.length;if(length>max)fail(413,'Request is too large.');chunks.push(chunk);}
 let p;try{p=JSON.parse(Buffer.concat(chunks));}catch{fail(400,'Invalid JSON.');}
 if(!p||typeof p!=='object'||Array.isArray(p))fail(422,'Expected a JSON object.');
 return p;
}
function attachment(value,kind){
 if(value==null||value==='')return null;
 if(typeof value!=='string')fail(422,'Invalid attachment.');
 const parts=value.match(/^data:([^;,]+)(?:;codecs=[^;,]+)?;base64,([\da-z+/]+={0,2})$/i);
 if(!parts)fail(422,'Invalid attachment encoding.');
 const mime=parts[1], bytes=Buffer.from(parts[2],'base64');
 if(bytes.length<16||bytes.length>4*1024*1024)fail(422,'Each file must be between 16 bytes and 4 MB.');
 const head=bytes.subarray(0,16).toString('hex');
 const signatures=kind==='image'?{
 'image/jpeg':/^ffd8ff/, 'image/png':/^89504e470d0a1a0a/, 'image/webp':/^52494646.{8}57454250/
 }:{'audio/webm':/^1a45dfa3/,'audio/ogg':/^4f676753/,'audio/wav':/^52494646.{8}57415645/,'audio/mpeg':/^(494433|fff|ffe)/,'audio/mp4':/^(........66747970)/};
 if(!Object.hasOwn(signatures,mime)||!signatures[mime].test(head))fail(422,'Unsupported '+kind+' format.');
 return {mime,bytes,hash:digest(bytes)};
}
function quality(image){
 return new Promise((resolve,reject)=>{
  const python=process.env.CIVIC_PYTHON||(process.platform==='win32'?'python':'python3');
  const child=spawn(python,[root+'/image_quality.py'],{timeout:8000,stdio:['pipe','pipe','pipe']});
  let out='',error='';
  child.stdout.on('data',bytes=>out+=bytes);
  child.stderr.on('data',bytes=>error+=bytes);
  child.stdin.on('error',()=>{});
  child.once('error',reject);
  child.once('close',code=>{
   if(code!==0){
    if(error.includes("No module named 'PIL'")||code==null)return reject(new Error('Image quality processor unavailable.'));
    return reject(Object.assign(new Error('The photo could not be decoded or exceeds 32 megapixels.'),{status:422}));
   }
   try{resolve(JSON.parse(out));}catch(e){reject(e);}
  });
  child.stdin.end(image.bytes);
 });
}
async function vision(image){
 if(!image)return null;
 const metrics=await quality(image).catch(e=>{
  if(e.status)throw e;
  console.error('Image quality processing failed',e.message);
  fail(503,'Photo processing is unavailable. Retry or submit the report without the photo.');
 });
 const summary=metrics.width+' × '+metrics.height+' px · luminance '+metrics.brightness+'/255 · edge detail '+metrics.edgeDetail+'/255'+
  (metrics.flags.length?' · '+metrics.flags.join(', '):' · no image quality flags');
 if(!process.env.CIVIC_VISION_MODEL)return {state:'quality',message:summary,metrics};
 try{
 const response=await fetch((process.env.CIVIC_OLLAMA || 'http://127.0.0.1:11434')+'/api/generate',{
  method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(25000),
  body:JSON.stringify({model:process.env.CIVIC_VISION_MODEL,stream:false,images:[image.bytes.toString('base64')],prompt:'Describe only visible evidence of public infrastructure or environmental damage in this image. Identify visible hazards, if any. If unclear say so. Do not infer locations or people’s identities. Keep it under 70 words.'})
 });
 if(!response.ok)throw new Error('Vision service returned '+response.status);
 const result=await response.json();
 if(!result.response?.trim())throw new Error('Empty vision response');
 const semantic=result.response.trim().slice(0,1200);
 return {state:'analyzed',message:summary+' · '+semantic,metrics,semantic};
 }catch(e){console.error('Vision processing failed',e.message);return {state:'unavailable',message:summary+' · Semantic vision service unavailable.',metrics};}
}
function attach(r,kind,value){
 if(value)sql('INSERT INTO media VALUES(?,?,?,?,?)').run(r,kind,value.mime,value.hash,value.bytes);
}
const reportBy=id=>sql('SELECT * FROM reports WHERE id=? AND deleted=0').get(id);
const shared=id=>!!sql('SELECT 1 FROM report_shares WHERE report=?').get(id);
function avatar(name){return name.split(/\s+/).slice(0,2).map(word=>[...word][0]).join('').toUpperCase();}
function profile(u){
 if(!u)return null;
 const {id,name,email,role}=u;
 const stats=sql('SELECT count(*) AS reports, count(resolved_at) AS resolved FROM reports WHERE owner=? AND deleted=0').get(id);
 const votes=sql("SELECT count(*) AS n FROM reactions x JOIN reports r ON r.id=x.report WHERE x.user=? AND x.kind='vote' AND r.deleted=0").get(id).n;
 const joinedAt=sql('SELECT joined FROM account_dates WHERE user=?').get(id)?.joined??null;
 return {id,name,email,role,joinedAt,avatar:avatar(name),points:stats.reports*100+votes*10,resolved:stats.resolved,complaints:stats.reports};
}
function view(r,u){
 if(!r)return null;
 const privateAccess=u?allowed(r,u):true;
 const published=shared(r.id);
 const actor=sql('SELECT name FROM users WHERE id=?').get(r.owner);
 const name=privateAccess||published?actor.name:'Community member';
 const report=privateAccess?r:{id:r.id,title:r.title,description:r.description,category:r.category,department:r.department,
  severity:r.severity,status:r.status,created:r.created,updated:r.updated,location:r.location,lat:r.lat,lng:r.lng,
  resolved_at:r.resolved_at,method:r.method};
 const reactions=u?.id?sql('SELECT kind FROM reactions WHERE user=? AND report=?').all(u.id,r.id):[];
 const candidate=privateAccess&&r.duplicate?reportBy(r.duplicate):null;
 const duplicate=privateAccess&&!!r.duplicate?(candidate&&(!u||allowed(candidate,u)||shared(candidate.id))?candidate.id:true):null;
 return {...report,duplicate,vision:report.vision&&JSON.parse(report.vision),shared:published,authorName:name,authorAvatar:avatar(name),
  votes:sql("SELECT count(*) AS n FROM reactions WHERE report=? AND kind='vote'").get(r.id).n,
  voted:reactions.some(x=>x.kind==='vote'),saved:reactions.some(x=>x.kind==='bookmark'),
  media:sql("SELECT kind,mime,hash FROM media WHERE report=? ORDER BY kind").all(r.id).filter(x=>privateAccess||x.kind==='photo'||x.kind==='evidence')};
}
function allowed(r,u){return !!u&&(u.role==='authority'||r.owner===u.id);}
function reportComments(id){
 return sql('SELECT c.id,c.text,c.created,u.name FROM comments c JOIN users u ON u.id=c.author WHERE c.report=? ORDER BY c.created').all(id)
  .map(c=>({id:c.id,text:c.text,createdAt:c.created,authorName:c.name,authorAvatar:avatar(c.name)}));
}
function notify(r,text){
 sql('INSERT INTO notifications (owner,report,message,at) VALUES(?,?,?,?)').run(r.owner,r.id,text,Date.now());
}
const states={submitted:['assigned'],assigned:['in_progress'],in_progress:['resolved'],resolved:[],verified:[]};
async function api(req,res,path,url){
 const method=req.method;
 if(method==='POST' && ['/api/register','/api/login'].includes(path)){
  limit('auth:'+req.socket.remoteAddress,25,600000);
  const p=await body(req,16000),login=email(p.email);
  const pass=str(p.password,'Password',path.endsWith('register')?12:1,128);
  if(path.endsWith('register')){
   const name=str(p.name,'Name',2,100);
   if(sql('SELECT id FROM users WHERE email=?').get(login))fail(409,'An account already uses this email.');
   return session(req,res,tx(()=>addUser(name,login,pass,'citizen')));
  }
  const u=sql('SELECT * FROM users WHERE email=?').get(login);
  const comparison=password(pass,u?.salt||'0'.repeat(32));
  if(!u||!equal(comparison,u.password))fail(401,'Invalid email or password.');
  return session(req,res,{id:u.id,name:u.name,email:u.email,role:u.role});
 }
 if(method==='POST'&&path==='/api/sensors'){
  const token=req.headers.authorization?.match(/^Bearer ([^ ]+)$/)?.[1];
  const keys=Object.entries(JSON.parse(process.env.CIVIC_SENSOR_KEYS||'{}'));
  const device=token&&keys.find(([,value])=>typeof value==='string'&&value.length>=24&&equal(digest(value),digest(token)))?.[0];
  if(!device)fail(401,'Invalid sensor credentials.');
  limit('sensor:'+device,120);
  const p=await body(req,16000),c=coordinates(p);
  const level=number(p.level,'Water level (cm)',0,100000);
  const threshold=number(p.threshold,'Alert threshold (cm)',0.1,100000);
  const taken=p.taken==null?Date.now():number(p.taken,'Reading timestamp',0,Date.now()+300000);
  sql('INSERT INTO readings VALUES(?,?,?,?,?,?) ON CONFLICT(device,taken) DO NOTHING').run(device,taken,c.lat,c.lng,level,threshold);
  return {device,taken};
 }
 const u=current(req);
 if(path==='/api/session'&&method==='GET')return {user:profile(u),categories};
 if(path==='/api/community/summary'&&method==='GET'){
  const counts=sql(`SELECT r.category, count(*) AS total, count(r.resolved_at) AS resolved
   FROM reports r JOIN report_shares s ON s.report=r.id WHERE r.deleted=0
   GROUP BY r.category ORDER BY total DESC,r.category`).all();
  return {categories:counts,total:counts.reduce((n,row)=>n+row.total,0),
   resolved:counts.reduce((n,row)=>n+row.resolved,0)};
 }
 if(path==='/api/community'&&method==='GET'){
  return sql('SELECT r.* FROM reports r JOIN report_shares sh ON sh.report=r.id WHERE r.deleted=0 ORDER BY r.created DESC LIMIT 250').all().map(r=>view(r,u||{}));
 }
 if(path==='/api/profile'&&method==='PATCH'){
  if(!u)fail(401,'Sign in to continue.');
  const p=await body(req,4000),name=str(p.name,'Name',2,100);
  sql('UPDATE users SET name=? WHERE id=?').run(name,u.id);
  return profile({...u,name});
 }
 const publicMedia=method==='GET'&&/^\/api\/reports\/[\da-f-]{36}\/(photo|evidence)$/.test(path);
 if(!u&&!publicMedia)fail(401,'Sign in to continue.');
 if(path==='/api/logout'&&method==='POST'){
  sql('DELETE FROM sessions WHERE token=?').run(digest(sessionToken(req)));
  res.setHeader('Set-Cookie',cookie('',0));return {ok:true};
 }
 if(path==='/api/bookmarks'&&method==='GET'){
  return sql("SELECT r.* FROM reports r JOIN reactions x ON x.report=r.id WHERE x.user=? AND x.kind='bookmark' AND r.deleted=0 AND (?='authority' OR r.owner=? OR EXISTS(SELECT 1 FROM report_shares s WHERE s.report=r.id)) ORDER BY r.created DESC")
   .all(u.id,u.role,u.id).map(r=>view(r,u));
 }
 if(path==='/api/reports'&&method==='GET'){
  return (u.role==='authority'?sql('SELECT * FROM reports WHERE deleted=0 ORDER BY created DESC').all():sql('SELECT * FROM reports WHERE owner=? AND deleted=0 ORDER BY created DESC').all(u.id)).map(r=>view(r,u));
 }
 if(path==='/api/reports'&&method==='POST'){
  if(u.role!=='citizen')fail(403,'Report submission requires a citizen account.');
  limit('report:'+u.id,15);
  const p=await body(req),c=coordinates(p);
  const title=str(p.title,'Title',3,150),description=str(p.description??'','Description',0,4000),transcript=str(p.transcript??'','Transcript',0,4000);
  const location=str(p.location,'Location label',2,200);
  const language=p.language||'en';
  if(!['en','ta','hi','other'].includes(language))fail(422,'Choose a supported report language.');
  const category=p.category||null;
  if(category&&!Object.hasOwn(categories,category))fail(422,'Unknown category.');
  const photo=attachment(p.photo,'image'), audio=attachment(p.audio,'audio');
  if(!description&&!transcript&&!photo&&!audio)fail(422,'Add a description, transcript, photo or audio.');
  const visual=await vision(photo);
  return tx(()=>{
   const a=analyze({title,description:description+(visual?.state==='analyzed'?' '+visual.semantic:''),transcript,category,...c},
    sql("SELECT * FROM reports WHERE deleted=0 AND status IN ('submitted','assigned','in_progress') AND created>=?").all(Date.now()-90*86400000));
   const id=randomUUID(),created=Date.now();
   sql(`INSERT INTO reports (id,owner,title,description,transcript,location,lat,lng,category,department,severity,duplicate,method,language,vision,status,created,updated)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'submitted',?,?)`).run(id,u.id,title,description,transcript,location,c.lat,c.lng,a.category,a.department,a.severity,a.duplicate,a.method,language,visual?JSON.stringify(visual):null,created,created);
   attach(id,'photo',photo);attach(id,'audio',audio);
   if(p.share===true)sql('INSERT INTO report_shares VALUES (?)').run(id);
   const r=view(reportBy(id),u);addAudit(id,u.id,'submitted',r);notify(r,'Your report was submitted.'); return r;
  });
 }
 if(path==='/api/notifications'&&method==='GET')return sql('SELECT * FROM notifications WHERE owner=? ORDER BY id DESC LIMIT 100').all(u.id);
 if(path==='/api/notifications/read'&&method==='POST'){sql('UPDATE notifications SET read=1 WHERE owner=?').run(u.id);return {ok:true};}
 if(path==='/api/dashboard'&&method==='GET'){
  if(u.role!=='authority')fail(403,'Authority access required.');
  let all=sql('SELECT * FROM reports WHERE deleted=0').all();
  let sensors=sql('SELECT * FROM readings WHERE taken>=? ORDER BY taken DESC LIMIT 10000').all(Date.now()-30*86400000);
  if(url.searchParams.has('radius')){
   const c=coordinates({lat:Number(url.searchParams.get('lat')),lng:Number(url.searchParams.get('lng'))});
   const radius=number(Number(url.searchParams.get('radius')),'Radius (km)',0.05,500)*1000;
   all=all.filter(r=>distance(c,r)<=radius);sensors=sensors.filter(s=>distance(c,s)<=radius);
  }
  const latest=[...new Map(sensors.slice().reverse().map(s=>[s.device,s])).values()].sort((a,b)=>b.taken-a.taken);
  return {...analytics(all,sensors),sensors:latest,totals:{reports:all.length,closed:all.filter(r=>r.resolved_at).length}};
 }
 if(path==='/api/ledger'&&method==='GET'){
  if(u.role!=='authority')fail(403,'Authority access required.');
  const blocks=sql('SELECT * FROM ledger ORDER BY seq').all();return {valid:auditValid(blocks),blocks};
 }
 const match=path.match(/^\/api\/reports\/([\da-f-]{36})(?:\/(history|status|verify|photo|audio|evidence|comments|vote|bookmark))?$/);
 if(!match)fail(404,'Endpoint not found.');
 const [,id,action]=match;
 const r=reportBy(id);
 const privateAccess=r&&allowed(r,u);
 const published=r&&shared(id);
 if(!r||(!privateAccess&&!published))fail(404,'Report not found.');
 if(method==='GET'&&!action)return view(r,u||{});
 if(action==='comments'&&method==='GET')return reportComments(id);
 if(action==='comments'&&method==='POST'){
  limit('comment:'+u.id,30);
  const p=await body(req,8000),comment=str(p.text,'Comment',1,1000),created=Date.now(),commentId=randomUUID();
  return tx(()=>{
   const live=reportBy(id);
   if(!live||(!allowed(live,u)&&!shared(id)))fail(404,'Report not found.');
   sql('INSERT INTO comments VALUES(?,?,?,?,?)').run(commentId,id,u.id,comment,created);
   if(live.owner!==u.id)notify(live,'New comment on your report.');
   return {id:commentId,text:comment,createdAt:created,authorName:u.name,authorAvatar:avatar(u.name)};
  });
 }
 if(['vote','bookmark'].includes(action)&&method==='POST'){
  const p=await body(req,4000);
  if(typeof p.active!=='boolean')fail(422,'Provide the desired reaction state.');
  return tx(()=>{
   const live=reportBy(id);
   if(!live||(!allowed(live,u)&&!shared(id)))fail(404,'Report not found.');
   if(p.active)sql('INSERT OR IGNORE INTO reactions VALUES(?,?,?)').run(u.id,id,action);
   else sql('DELETE FROM reactions WHERE user=? AND report=? AND kind=?').run(u.id,id,action);
   return {active:p.active,votes:sql("SELECT count(*) AS n FROM reactions WHERE report=? AND kind='vote'").get(id).n};
  });
 }
 if(!privateAccess&&!['photo','evidence'].includes(action))fail(404,'Report not found.');

 if(method==='GET'&&['photo','audio','evidence'].includes(action)){
  const m=sql('SELECT mime,bytes FROM media WHERE report=? AND kind=?').get(id,action);
  if(!m)fail(404,'Attachment not found.');
  const bytes=Buffer.from(m.bytes), length=bytes.length;
  const raw=req.headers.range;
  if(raw){
   const range=raw.match(/^bytes=(\d*)-(\d*)$/);
   const start=range?.[1]?Number(range[1]):Math.max(0,length-Number(range?.[2]||0));
   const end=range?.[1]&&range[2]?Math.min(length-1,Number(range[2])):length-1;
   if(!range||start>end||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)){
    res.writeHead(416,{'Content-Range':'bytes */'+length});res.end();return;
   }
   res.writeHead(206,{'Content-Type':m.mime,'Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${length}`,'Content-Length':end-start+1});
   res.end(bytes.subarray(start,end+1));return;
  }
  res.writeHead(200,{'Content-Type':m.mime,'Accept-Ranges':'bytes','Content-Length':length});res.end(bytes);return;
 }
 if(method==='GET'&&action==='history'){
  const all=sql('SELECT * FROM ledger ORDER BY seq').all();
  const valid=auditValid(all);
  const latestResolution=all.findLast(b=>b.report===id&&b.action==='resolved');
  const proof=sql("SELECT hash,bytes FROM media WHERE report=? AND kind='evidence'").get(id);
  const proofHash=latestResolution&&valid?JSON.parse(latestResolution.payload).evidence:null;
  const hasResolution=['resolved','verified'].includes(r.status);
  const evidence=proof||hasResolution&&proofHash
   ?{valid:!!proof&&!!proofHash&&proof.hash===proofHash&&digest(proof.bytes)===proofHash}:null;
  return {valid,evidence,events:all.filter(b=>b.report===id).map(b=>({action:b.action,at:b.at,hash:b.hash,note:b.action==='submitted'?null:JSON.parse(b.payload).note||null}))};
 }
 if(method==='PATCH'&&!action){
  if(r.owner!==u.id||r.status!=='submitted')fail(403,'Only the owner can edit a newly submitted report.');
  const p=await body(req,20000);
  return tx(()=>{
   const live=reportBy(id);
   if(!live||live.status!=='submitted')fail(409,'Report changed. Reload and try again.');
   const title=p.title===undefined?live.title:str(p.title,'Title',3,150);
   const description=p.description===undefined?live.description:str(p.description,'Description',0,4000);
   if(!description&&!live.transcript&&!sql('SELECT 1 FROM media WHERE report=?').get(id))fail(422,'Add a description.');
   const visual=live.vision&&JSON.parse(live.vision);
   const category=p.category===undefined?(live.method.startsWith('Citizen category')?live.category:null):p.category;
   if(category!==null&&!Object.hasOwn(categories,category))fail(422,'Unknown category.');
   const a=analyze({...live,title,description:description+(visual?.semantic?' '+visual.semantic:''),category},sql("SELECT * FROM reports WHERE id<>? AND deleted=0 AND status IN ('submitted','assigned','in_progress') AND created>=?").all(id,Date.now()-90*86400000));
   sql('UPDATE reports SET title=?,description=?,category=?,department=?,severity=?,duplicate=?,method=?,updated=? WHERE id=?').run(title,description,a.category,a.department,a.severity,a.duplicate,a.method,Date.now(),id);
   if(p.share===true)sql('INSERT OR IGNORE INTO report_shares VALUES (?)').run(id);
   if(p.share===false)sql('DELETE FROM report_shares WHERE report=?').run(id);
   const details=view(reportBy(id),u);addAudit(id,u.id,'edited',details);return details;
  });
 }
 if(method==='DELETE'&&!action){
  if(r.owner!==u.id||r.status!=='submitted')fail(403,'Only the owner can withdraw a newly submitted report.');
  return tx(()=>{
   const live=reportBy(id);
   if(!live||live.status!=='submitted')fail(409,'Report changed. Reload and try again.');
   sql('UPDATE reports SET deleted=1,updated=? WHERE id=?').run(Date.now(),id);
   sql('DELETE FROM media WHERE report=?').run(id);
   sql('UPDATE reports SET duplicate=NULL WHERE duplicate=?').run(id);
   addAudit(id,u.id,'withdrawn',{});return {ok:true};
  });
 }
 if(method==='POST'&&['status','verify'].includes(action)){
  const p=await body(req);
  const note=str(p.note??'','Update note',3,1500);
  const proof=action==='status'&&p.status==='resolved'?attachment(p.evidence,'image'):null;
  if(proof){
   if(u.role!=='authority')fail(403,'Authority access required.');
   await quality(proof);
  }
  return tx(()=>{
   const live=reportBy(id);
   if(!live)fail(404,'Report not found.');
   let status,department=live.department,resolvedAt=live.resolved_at;
   if(action==='status'){
    if(u.role!=='authority')fail(403,'Authority access required.');
    status=p.status;
    if(!states[live.status].includes(status))fail(409,'That status transition is unavailable.');
    if(p.department!==undefined){
     if(status!=='assigned'||!Object.values(categories).some(item=>item[1]===p.department))fail(422,'Select a valid department at assignment.');
     department=p.department;
    }
    if(status==='resolved'){resolvedAt=Date.now();attach(id,'evidence',proof);}
   }else{
    if(live.owner!==u.id||u.role!=='citizen')fail(403,'Only the reporting citizen can verify.');
    if(live.status!=='resolved')fail(409,'Only resolved reports can be reviewed.');
    if(typeof p.accept!=='boolean')fail(422,'Choose whether the issue was resolved.');
    status=p.accept?'verified':'in_progress';
    if(!p.accept){resolvedAt=null;sql("DELETE FROM media WHERE report=? AND kind='evidence'").run(id);}
   }
   sql('UPDATE reports SET status=?,department=?,updated=?,resolved_at=? WHERE id=?').run(status,department,Date.now(),resolvedAt,id);
   addAudit(id,u.id,status,{note,department,evidence:proof?.hash||null,from:live.status});
   notify(live,'Report '+status.replaceAll('_',' ')+'. '+note);return view(reportBy(id),u);
  });
 }
 fail(405,'Method not allowed.');
}
const dist=root+'/frontend/dist';
function asset(path){
 if(path==='/manifest.webmanifest')return ['manifest.webmanifest','application/manifest+json'];
 if(path==='/icon.svg')return ['icon.svg','image/svg+xml'];
 if(path==='/')return ['index.html','text/html; charset=utf-8'];
 const match=path.match(/^\/assets\/([\w-]+)\.(js|css)$/);
 if(match)return [path.slice(1),match[2]==='js'?'text/javascript; charset=utf-8':'text/css; charset=utf-8'];
 return null;
}
const server=createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 res.setHeader('Cache-Control','no-store');
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/')){
   if(req.headers['sec-fetch-site']==='cross-site')fail(403,'Cross-site API requests are blocked.');
   const result=await api(req,res,url.pathname,url);
   if(res.writableEnded)return;
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));
  }else if(['GET','HEAD'].includes(req.method)&&asset(url.pathname)){
   const [name,type]=asset(url.pathname);res.setHeader('Content-Type',type);
   try{res.end(readFileSync(dist+'/'+name));}catch(e){if(e.code==='ENOENT')fail(503,'Run npm run build to build the React frontend.');throw e;}
  }else fail(404,'Page not found.');
 }catch(e){
  if(!e.status)console.error(e);
  if(!res.headersSent){res.writeHead(e.status||500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.status?e.message:'Server error. Try again.'}));}
 }
});
server.requestTimeout=45000;
server.listen(Number(process.env.PORT||3000),process.env.CIVIC_HOST||'127.0.0.1',()=>console.log('CivicLens running at '+JSON.stringify(server.address())));
