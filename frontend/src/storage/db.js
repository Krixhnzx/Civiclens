export async function api(path, method = 'GET', data) {
  let payload = data;
  if (import.meta.env.MODE === 'vercel' && data) {
    payload = {...data};
    for (const [field, kind] of [['photo', 'photo'], ['audio', 'audio'], ['evidence', 'evidence']]) {
      const value = payload[field];
      if (typeof value !== 'string' || !value.startsWith('data:')) continue;
      const match = value.match(/^data:([^;,]+)(?:;codecs=[^;,]+)?;base64,([\da-z+/]+={0,2})$/i);
      if (!match) throw new Error('Invalid attachment encoding.');
      let binary;
      try { binary = atob(match[2]); } catch { throw new Error('Invalid attachment encoding.'); }
      const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
      const upload = await fetch('/api/uploads/' + kind, {
        method: 'POST',
        headers: {'Content-Type': match[1]},
        body: bytes,
      });
      const uploaded = await upload.json();
      if (!upload.ok) throw new Error(uploaded.error || 'Could not upload the attachment.');
      payload[field] = {uploadId: uploaded.uploadId};
    }
  }
  const response = await fetch('/api' + path, {
    method,
    headers: payload === undefined ? undefined : {'Content-Type':'application/json'},
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed.');
  return result;
}

let records = [], session = null, revision=0;
export let issueCategories = {};
export const formatReport = r => ({
  ...r, userId:r.owner, desc:r.description, createdAt:r.created, aiScore:r.severity,
  lifecycle:r.status, status:['resolved','verified'].includes(r.status)?'resolved':r.status==='in_progress'?'in-progress':'pending',
  priority:r.severity>=65?'high':r.severity>=45?'medium':'low',
  imageDataUrl:r.media?.some(m=>m.kind==='photo')?'/api/reports/'+r.id+'/photo':null,
  evidence:r.media?.some(m=>m.kind==='evidence')?'/api/reports/'+r.id+'/evidence':null,
  audio:r.media?.some(m=>m.kind==='audio')?'/api/reports/'+r.id+'/audio':null,
});
export async function refreshData() {
  const run=++revision;
  const {user,categories} = await api('/session');
  const [mine, community, saved] = await Promise.all([user?api('/reports'):[],api('/community'),user?api('/bookmarks'):[]]);
  if(run!==revision)return user;
  session=user;
  issueCategories=categories;
  records=[...new Map([...community,...saved,...mine].map(r=>[r.id,formatReport(r)])).values()];
  return user;
}
export const auth = {
  current:()=>session,
  login:(email,password)=>api('/login','POST',{email,password}),
  signup:(name,email,password)=>api('/register','POST',{name,email,password}),
  async logout(){
    await api('/logout','POST',{});
    revision++;records=[];session=null;
  },
  updateUser:updates=>api('/profile','PATCH',updates),
};
export const complaints = {
  all:()=>records,
  get:id=>records.find(r=>r.id===id),
  byUser:id=>records.filter(r=>r.userId===id),
  add:data=>api('/reports','POST',data),
};
function reaction(kind,id,active) {
  return api('/reports/'+id+'/'+kind,'POST',{active}).then(result=>{
    const row=complaints.get(id);
    if(row){row[kind==='vote'?'voted':'saved']=result.active;row.votes=result.votes;}
    return result;
  });
}
export const votes={toggle:(id,active)=>reaction('vote',id,active)};
export const bookmarks={toggle:(id,active)=>reaction('bookmark',id,active)};
export const commentDB={
  get:id=>api('/reports/'+id+'/comments'),
  add:(id,text)=>api('/reports/'+id+'/comments','POST',{text}),
};
export const settings={
  get(){try{return JSON.parse(localStorage.getItem('civiclens-ui'))||{};}catch{return {};}},
  set(data){localStorage.setItem('civiclens-ui',JSON.stringify({...this.get(),...data}));},
};
export function encode(file){
  if(!file?.size)return Promise.resolve(null);
  if(file.size>4*1024*1024)return Promise.reject(new Error('Each file must be 4 MB or smaller.'));
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}
export function distance(a,b){
  const rad=Math.PI/180;
  const x=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lng-a.lng)*rad/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,x)));
}
export function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s/60)}m ago`;
  if (s < 86400) return `${Math.floor(s/3600)}h ago`;
  return `${Math.floor(s/86400)}d ago`;
}

export function reportStreak(reports) {
  const day=timestamp=>new Date(timestamp).toLocaleDateString('en-CA');
  const dates=new Set(reports.map(r=>day(r.createdAt)));
  const cursor=new Date();
  if(!dates.has(day(cursor)))cursor.setDate(cursor.getDate()-1);
  let streak=0;
  while(dates.has(day(cursor))){streak++;cursor.setDate(cursor.getDate()-1);}
  return streak;
}
export function levelInfo(points) {
  const levels = [
    { min: 0,    max: 199,  name: 'Newcomer',     emoji: '🌱' },
    { min: 200,  max: 499,  name: 'Observer',      emoji: '👀' },
    { min: 500,  max: 999,  name: 'Reporter',      emoji: '📋' },
    { min: 1000, max: 1999, name: 'Advocate',      emoji: '📢' },
    { min: 2000, max: 3999, name: 'Champion',      emoji: '🏆' },
    { min: 4000, max: 9999, name: 'Power Reporter', emoji: '⚡' },
    { min: 10000, max: Infinity, name: 'CivicLens Hero', emoji: '🦸' },
  ];
  const l = levels.find(l => points >= l.min && points <= l.max) || levels[0];
  const next = levels[levels.indexOf(l) + 1];
  const pct = next ? Math.min(100, ((points - l.min) / (next.min - l.min)) * 100) : 100;
  return { ...l, pct, level:levels.indexOf(l)+1, nextMin:next?.min??null };
}

export function categoryMeta(cat) {
  const map = {
    road:     { emoji: '🕳️', label: 'Road',     color: 'from-slate-800 to-indigo-900' },
    lighting: { emoji: '💡', label: 'Lighting', color: 'from-emerald-900 to-teal-800' },
    waste:    { emoji: '🗑️', label: 'Waste',    color: 'from-amber-900 to-orange-800' },
    flood: { emoji: '🌊', label: 'Waterlogging', color: 'from-blue-900 to-cyan-800' },
    drainage: { emoji: '🚧', label: 'Drains', color: 'from-blue-900 to-cyan-800' },
    sewage: { emoji: '🧪', label: 'Sewage', color: 'from-blue-900 to-cyan-800' },
    electric: { emoji: '⚡', label: 'Electrical', color: 'from-red-900 to-rose-800' },
    tree: { emoji: '🌳', label: 'Fallen trees', color: 'from-green-900 to-teal-900' },
    air: { emoji: '🌫️', label: 'Air quality', color: 'from-gray-800 to-slate-700' },
    safety: { emoji: '⚠️', label: 'Safety', color: 'from-red-900 to-rose-800' },
    traffic: { emoji: '🚦', label: 'Traffic', color: 'from-amber-900 to-orange-800' },
    water:    { emoji: '💧', label: 'Water',    color: 'from-blue-900 to-cyan-800' },
    park:     { emoji: '🌳', label: 'Park',     color: 'from-green-900 to-teal-900' },
    noise:    { emoji: '🔊', label: 'Noise',    color: 'from-red-900 to-rose-800' },
    other:    { emoji: '📍', label: 'Other',    color: 'from-gray-800 to-slate-700' },
  };
  return map[cat] || map.other;
}
