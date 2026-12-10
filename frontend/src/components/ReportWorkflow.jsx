import {useEffect,useState} from 'react';
import {api,encode,issueCategories} from '../storage/db';
import {card,field,primary,secondary} from './styles';

const steps={submitted:'assigned',assigned:'in_progress',in_progress:'resolved'};
export const statusLabel=s=>({in_progress:'In progress',verified:'Verified',resolved:'Resolved',assigned:'Assigned',submitted:'Submitted'}[s]||s);

export default function ReportWorkflow({report,user,onToast,onChanged,onClose}){
  const [history,setHistory]=useState(null);
  const [issue,setIssue]=useState('');
  const [busy,setBusy]=useState(false);
  const [editing,setEditing]=useState(false);
  const staff=user?.role==='authority';
  const owner=!!user&&report.userId===user.id;
  const path='/reports/'+report.id;
  const state=report.lifecycle;
  useEffect(()=>{
    if(!owner&&!staff)return;
    let active=true;
    api(path+'/history').then(value=>{if(active){setHistory(value);setIssue('');}}).catch(e=>{if(active)setIssue(e.message);});
    return ()=>{active=false;};
  },[path,owner,staff,report.updated]);
  async function update(event,action){
    event.preventDefault();
    if(busy)return;
    const f=new FormData(event.currentTarget);
    const kind=event.nativeEvent.submitter?.value;
    setBusy(true);
    try{
      if(action==='status'){
        const payload={status:steps[state],note:f.get('note')};
        if(state==='submitted')payload.department=f.get('department');
        if(state==='in_progress')payload.evidence=await encode(f.get('evidence'));
        await api(path+'/status','POST',payload);
      }
      if(action==='verify')await api(path+'/verify','POST',{note:f.get('note'),accept:kind==='verify'});
      if(action==='edit'){await api(path,'PATCH',{title:f.get('title'),description:f.get('description'),category:f.get('category')==='auto'?null:f.get('category'),share:f.has('share')});setEditing(false);}
      onToast('Report updated.','✅');await onChanged();
    }catch(e){onToast(e.message,'⚠️');}
    finally{setBusy(false);}
  }
  async function withdraw(){
    if(busy||!window.confirm('Withdraw this report?'))return;
    setBusy(true);
    try{await api(path,'DELETE');await onChanged();onToast('Report withdrawn.','✅');onClose();}
    catch(e){onToast(e.message,'⚠️');}
    finally{setBusy(false);}
  }
  const departments=['Road Maintenance','Stormwater','Sanitation','Water Supply','Sewerage','Street Lighting','Electrical Safety','Urban Forestry','Environmental Health','Public Safety','Traffic Management','Community Intake'];
  return <section className={card+' mb-4 space-y-3'}>
    <div className="flex justify-between gap-2"><h3 className="font-syne font-bold">Report progress</h3><strong className="text-[#6C63FF]">{statusLabel(state)}</strong></div>
    <p className="text-sm">{report.department}{report.duplicate?' · Possible duplicate nearby':''}</p>
    {report.audio&&<audio aria-label="Voice evidence" className="max-w-full" controls src={report.audio}/>}
    {report.transcript&&<p className="text-sm whitespace-pre-wrap"><strong>Transcript</strong><br/>{report.transcript}</p>}
    {report.vision&&<p className="text-sm"><strong>Image review</strong><br/>{report.vision.message}</p>}
    {report.evidence&&<a className="text-[#6C63FF] font-bold text-sm" href={report.evidence} target="_blank" rel="noopener">View resolution photo</a>}
    {staff&&steps[state]&&<form className="space-y-2" onSubmit={e=>update(e,'status')}>
      {state==='submitted'&&<label className="block text-sm">Department<select className={field} name="department" defaultValue={report.department}>{departments.map(d=><option key={d}>{d}</option>)}</select></label>}
      <label className="block text-sm">Update note<textarea className={field} name="note" required minLength={3} maxLength={1500}/></label>
      {state==='in_progress'&&<label className="block text-sm">Resolution photo<input className={field} type="file" name="evidence" accept="image/jpeg,image/png,image/webp"/></label>}
      <button disabled={busy} className={primary}>{({submitted:'Assign report',assigned:'Start work',in_progress:'Record resolution'})[state]}</button>
    </form>}
    {owner&&state==='resolved'&&<form className="space-y-2" onSubmit={e=>update(e,'verify')}>
      <label className="block text-sm">Your observations<textarea className={field} required minLength={3} maxLength={1500} name="note"/></label>
      <div className="flex flex-wrap gap-2"><button className={primary} disabled={busy} value="verify">Confirm resolved</button><button className={secondary} disabled={busy} value="reopen">Reopen issue</button></div>
    </form>}
    {owner&&state==='submitted'&&<div className="space-y-2">
      <div className="flex gap-2"><button className={secondary} onClick={()=>setEditing(v=>!v)}>{editing?'Cancel edit':'Edit report'}</button><button className={secondary} disabled={busy} onClick={withdraw}>Withdraw</button></div>
      {editing&&<form className="space-y-2" onSubmit={e=>update(e,'edit')}>
        <label className="block text-sm">Title<input className={field} name="title" defaultValue={report.title} required minLength={3} maxLength={150}/></label>
        <label className="block text-sm">Description<textarea className={field} name="description" defaultValue={report.desc} maxLength={4000}/></label>
        <label className="block text-sm">Issue category<select className={field} name="category" defaultValue={report.method?.startsWith('Citizen category')?report.category:'auto'}>
          <option value="auto">Auto-detect (suggested: {issueCategories[report.category]?.[0] || report.category})</option>
          {Object.entries(issueCategories).map(([id,[label]])=><option key={id} value={id}>{label}</option>)}
        </select></label>
        <label className="block text-sm"><input type="checkbox" name="share" defaultChecked={report.shared}/> Share my name, location and photos with the community</label>
        <button disabled={busy} className={primary}>Save changes</button>
      </form>}
    </div>}
    {(staff||owner)&&<div className="text-sm">
      <h4 className="font-bold">Audit history</h4>
      {issue&&<p role="alert">{issue}</p>}
      {!history&&!issue&&<p>Loading history…</p>}
      {history&&<><p className={history.valid?'text-emerald-600':'text-red-500'}>{history.valid?'Chain verified':'Chain integrity check failed'}</p>
      {history.evidence&&<p className={history.evidence.valid?'text-emerald-600':'text-red-500'}>{history.evidence.valid?'Resolution photo matches the audit record':'Resolution photo integrity check failed'}</p>}
      <ol className="space-y-2 mt-2">{history.events.map(event=><li key={event.hash} className="border-l-2 border-indigo-300 pl-3">
        <strong>{statusLabel(event.action)}</strong> · {new Date(event.at).toLocaleString()}
        {event.note&&<p>{event.note}</p>}<code className="break-all text-[10px]">{event.hash}</code>
      </li>)}</ol></>}
    </div>}
  </section>;
}
