export const categories = {
 road:['Damaged roads / potholes','Road Maintenance','pothole|damaged road|cracked road|குண்டும் குழியும்|சாலை சேதம்|गड्ढा|टूटी सड़क'],
 flood:['Waterlogging','Stormwater','waterlogging|flood|standing water|வெள்ளம்|தண்ணீர் தேக்கம்|जलभराव|बाढ़'],
 drainage:['Blocked drains','Stormwater','blocked drain|drainage|clogged drain|வடிகால்|नाली|जल निकासी'],
 waste:['Garbage accumulation','Sanitation','garbage|trash|rubbish|waste|குப்பை|कचरा'],
 water:['Water supply disruption','Water Supply','water supply|no water|pipe leak|water pressure|குடிநீர்|पानी की आपूर्ति'],
 sewage:['Sewage leakage','Sewerage','sewage|sewer|கழிவுநீர்|सीवर|सीवेज'],
 lighting:['Faulty streetlights','Street Lighting','streetlight|street lamp|street light|தெருவிளக்கு|स्ट्रीट लाइट'],
 electric:['Electrical hazards','Electrical Safety','live wire|electric|sparking|மின்சாரம்|மின்கம்பி|बिजली|करंट'],
 tree:['Fallen trees','Urban Forestry','fallen tree|tree fell|uprooted|மரம் விழுந்தது|पेड़ गिर'],
 air:['Air pollution','Environmental Health','air pollution|smoke|smog|dust|காற்று மாசு|புகை|वायु प्रदूषण|धुआँ'],
 noise:['Noise pollution','Environmental Health','noise|loudspeaker|ஒலி மாசு|சத்தம்|शोर|ध्वनि प्रदूषण'],
 safety:['Unsafe public spaces','Public Safety','unsafe|broken railing|exposed edge|பாதுகாப்பற்ற|असुरक्षित'],
 traffic:['Traffic issues','Traffic Management','traffic|congestion|blocked intersection|போக்குவரத்து|यातायात|ट्रैफिक'],
 other:['Other / needs review','Community Intake','']
};
const tokens = s => new Set(s.toLowerCase().normalize().match(/[\p{L}\p{M}\p{N}]+/gu) || []);
// Character trigram profiles tolerate short spelling variations across writing systems.
function trigrams(text) {
 const profile=new Map();
 for(const word of tokens(text)){
  const letters=[...'^'+word+'$'];
  for(let i=0;i+2<letters.length;i++){
   const key=letters.slice(i,i+3).join('');
   profile.set(key,(profile.get(key)||0)+1);
  }
 }
 return profile;
}
const profiles=Object.entries(categories).filter(([key])=>key!=='other').map(([key,info])=>[key,info[2].split('|').map(trigrams)]);
const norm=p=>Math.sqrt([...p.values()].reduce((sum,n)=>sum+n*n,0));
function fuzzyCategory(text){
 const sample=trigrams(text), sampleNorm=norm(sample);
 if(!sampleNorm)return null;
 const scores=profiles.map(([key,examples])=>[key,Math.max(...examples.map(example=>{
  let dot=0;
  for(const [k,n] of example)dot+=n*(sample.get(k)||0);
  return dot/(sampleNorm*norm(example));
 }))]).sort((a,b)=>b[1]-a[1]);
 return scores[0][1]>=.56&&scores[0][1]-scores[1][1]>=.13?scores[0][0]:null;
}
export function distance(a,b) {
 const rad = Math.PI / 180;
 const n = Math.sin((b.lat-a.lat)*rad/2)**2 + Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lng-a.lng)*rad/2)**2;
 return 12742000*Math.asin(Math.sqrt(Math.min(1,n)));
}
export function analyze(report, candidates) {
 const input = (report.title+' '+report.description+' '+report.transcript).normalize().toLowerCase();
 const scores = Object.entries(categories).filter(([key])=>key!=='other').map(([key,info])=>[key,info[2].split('|').reduce((sum,term)=>sum+(input.includes(term)?(term.includes(' ')?3:1):0),0)]).sort((a,b)=>b[1]-a[1]);
 const fuzzy=!scores[0][1]&&!report.category?fuzzyCategory(report.title):null;
 const category = report.category || (scores[0][1] ? scores[0][0] : fuzzy||'other');
 const danger = /live wire|sparking|injur|school|hospital|deep|emergency|உயிர்|மின்கம்பி|करंट|घायल/u.test(input);
 const obstructed = /blocked|overflow|no water|major|spill|அடைப்பு|रुक|रिसाव/u.test(input);
 const severity = Math.min(100,25 + (['electric','sewage','flood','safety'].includes(category)?25:0) + (danger?40:0) + (obstructed?20:0));
 const terms = tokens(input);
 const matches = candidates.filter(c=>c.category===category && distance(c,report)<=175).map(c=>{
   const previous=tokens(c.title+' '+c.description+' '+c.transcript);
   const similarity=[...terms].filter(word=>previous.has(word)).length/Math.max(1,new Set([...terms,...previous]).size);
   return {id:c.id,similarity};
 }).filter(c=>c.similarity>=0.28).sort((a,b)=>b.similarity-a.similarity);
 return {category,department:categories[category][1],severity,duplicate:matches[0]?.id ?? null,
   method:report.category?'Citizen category · rules-based severity':fuzzy?'Multilingual character-trigram model':'Multilingual weighted text rules'};
}
export function analytics(reports,readings, now=Date.now()) {
 const bins=new Map(), departments=new Map();
 for(const r of reports){
  const d=departments.get(r.department)||{department:r.department,total:0,resolved:0,verified:0,hours:0};
  d.total++; if(r.resolved_at){ d.resolved++; d.hours+=(r.resolved_at-r.created)/3600000; } if(r.status==='verified')d.verified++;
  departments.set(r.department,d);
  if(now-r.created>90*86400000 || r.duplicate)continue;
  const key=[Math.floor(r.lat*200)/200+0.0025,Math.floor(r.lng*200)/200+0.0025].join(',');
  const cell=bins.get(key)||{lat:Number(key.split(',')[0]),lng:Number(key.split(',')[1]),count:0,weighted:0,byCategory:{},sensor:0};
  cell.count++;
  cell.byCategory[r.category]=(cell.byCategory[r.category]||0)+1;
  cell.weighted+=Math.exp(-(now-r.created)/(30*86400000))*(r.severity/100);
  bins.set(key,cell);
 }
 const seen=new Set();
 for(const s of readings){
   if(seen.has(s.device)||now-s.taken>86400000)continue;
   seen.add(s.device);
   const lat=Math.floor(s.lat*200)/200+0.0025,lng=Math.floor(s.lng*200)/200+0.0025;
   const key=[lat,lng].join(',');
   const cell=bins.get(key)||{lat,lng,count:0,weighted:0,byCategory:{},sensor:0};
   cell.sensor=Math.max(cell.sensor,s.level/s.threshold);
   bins.set(key,cell);
 }
 return {
  cells:[...bins.values()].map(c=>({...c,risk:Math.min(100,Math.round(100*(1-Math.exp(-c.weighted/2))+Math.min(45,c.sensor*30)))})).sort((a,b)=>b.risk-a.risk),
  departments:[...departments.values()].map(d=>({...d,averageHours:d.resolved?Math.round(10*d.hours/d.resolved)/10:null})),
  queue:reports.filter(r=>['submitted','assigned','in_progress'].includes(r.status)).sort((a,b)=>b.severity-a.severity||a.created-b.created)
 };
}
