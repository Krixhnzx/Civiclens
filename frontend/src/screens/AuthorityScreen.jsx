import {useEffect,useState} from 'react';
import {Activity,Shield,Radio,MapPin} from 'lucide-react';
import {api,complaints,formatReport} from '../storage/db';
import {card,field,primary,secondary} from '../components/styles';
import CityMap from '../components/CityMap';
import {CHENNAI_AREA,CHENNAI_FRAME} from '../components/GeoTiles';
import ComplaintDetail from '../components/ComplaintDetail';
import {statusLabel} from '../components/ReportWorkflow';

const time=t=>new Date(t).toLocaleString();
const NumberCard=({value,label})=><div className={card}><strong className="font-syne text-2xl text-[#6C63FF]">{value}</strong><div className="text-xs">{label}</div></div>;

export default function AuthorityScreen({currentUser,onChanged,onToast,onLogout}){
  const [tab,setTab]=useState('overview');
  const [area,setArea]=useState(CHENNAI_AREA);
  const [dashboard,setDashboard]=useState(null);
  const [ledger,setLedger]=useState(null);
  const [error,setError]=useState('');
  const [selected,setSelected]=useState(null);
  const [focus,setFocus]=useState(null);
  const [frame,setFrame]=useState(CHENNAI_FRAME);
  const query=area?'?'+new URLSearchParams(area):'';
  useEffect(()=>{
    let active=true;
    setError('');
    if(tab==='overview')setDashboard(null);
    if(tab==='ledger')setLedger(null);
    async function load(){
      try{
        if(tab==='overview'){const result=await api('/dashboard'+query);if(active)setDashboard(result);}
        if(tab==='ledger'){const result=await api('/ledger');if(active)setLedger(result);}
      }catch(e){if(active)setError(e.message);}
    }
    load();
    const timer=tab==='overview'?setInterval(load,30000):null;
    return ()=>{active=false;clearInterval(timer);};
  },[tab,query,currentUser]);
  function changeArea(next){
    setFocus(null);setArea(next);
    setFrame(next?{lat:next.lat,lng:next.lng,z:Math.max(4,Math.min(16,Math.floor(15-Math.log2(next.radius))))}:CHENNAI_FRAME);
  }
  function applyArea(e){
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    changeArea({lat:Number(f.get('lat')),lng:Number(f.get('lng')),radius:Number(f.get('radius'))});
  }
  function focusCell(cell){
    setFocus(cell);
    setFrame({lat:cell.lat,lng:cell.lng,z:15});
  }
  const cells=dashboard?.cells||[];
  const reportList=tab==='reports'?complaints.all():dashboard?.queue.map(formatReport)||[];
  return <div className="h-full overflow-y-auto bg-[#F5F4FF] dark:bg-[#0F0E1A] text-gray-900 dark:text-white">
    <header className="sticky top-0 z-50 bg-[#F5F4FF]/95 dark:bg-[#0F0E1A]/95 backdrop-blur-xl pt-9 px-5 pb-3 border-b border-gray-200 dark:border-white/10">
      <div className="flex items-center justify-between mb-3"><div><h1 className="text-[23px] font-syne font-extrabold text-[#6C63FF]">CivicLens</h1><p className="text-xs text-gray-500">Authority workspace · {currentUser.name}</p></div><button className={secondary} onClick={onLogout}>Sign out</button></div>
      <nav className="flex gap-2" aria-label="Authority navigation">{[['overview','Dashboard'],['reports','Reports'],['ledger','Audit ledger']].map(([id,label])=><button key={id} aria-current={tab===id?'page':undefined} className={tab===id?primary:secondary} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    </header>
    <main className="max-w-5xl mx-auto p-4 space-y-4">
      {error&&<p role="alert" className="text-red-500">{error}</p>}
      {tab==='overview'&&<>
        <form key={query} className={card+' space-y-3'} onSubmit={applyArea}>
          <h2 className="font-syne font-bold flex gap-2"><MapPin size={19}/> Monitoring area</h2>
          <div className="grid grid-cols-3 gap-2">
            {[['lat','Latitude',-90,90],['lng','Longitude',-180,180],['radius','Radius (km)',.05,500]].map(([key,label,min,max])=><label key={key} className="text-xs">{label}<input required className={field} name={key} type="number" step="any" min={min} max={max} defaultValue={area?.[key]??(key==='radius'?30:'')}/></label>)}
          </div>
          <div className="flex gap-2"><button className={primary}>Apply area</button><button type="button" className={secondary} onClick={()=>changeArea(CHENNAI_AREA)}>Chennai area</button><button type="button" className={secondary} onClick={()=>changeArea(null)}>All areas</button></div>
        </form>
        {!dashboard&&!error&&<p role="status">Loading dashboard…</p>}
        {dashboard&&<>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2"><NumberCard value={dashboard.totals.reports} label="Reports"/><NumberCard value={dashboard.queue.length} label="Open priority queue"/><NumberCard value={dashboard.totals.closed} label="Resolved or verified"/><NumberCard value={dashboard.sensors.length} label="Sensors"/></div>
          <div className="grid md:grid-cols-2 gap-4">
            <section className={card+' space-y-2'}>
              <h2 className="font-syne font-bold">Geographic risk heatmap</h2>
              <CityMap frame={frame} onFrame={setFrame} label="Authority Chennai risk map" testId="authority-risk-map" className="rounded-xl h-[300px]">
                {position=>cells.map(c=>{
                  const p=position(c);
                  return p.left>=0&&p.left<=100&&p.top>=0&&p.top<=100&&<button key={c.lat+':'+c.lng} aria-label={`Risk ${c.risk} of 100`} onClick={()=>focusCell(c)} className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full text-white shadow-lg border-2 border-white text-xs font-bold ${c.risk>=45?'bg-rose-600':'bg-indigo-600'}`} style={{left:p.left+'%',top:p.top+'%',width:24+c.risk/2,height:24+c.risk/2}}>{c.risk}</button>;
                })}
              </CityMap>
              <p className="text-xs">Relative risk from recent reports and drainage readings.</p>
              {focus&&<p className="text-xs">{focus.lat.toFixed(4)}, {focus.lng.toFixed(4)} · {focus.count} reports · risk {focus.risk}/100</p>}
            </section>
            <section className={card}><h2 className="font-syne font-bold mb-2">High-risk cells</h2>{cells.length===0&&<p className="text-sm">Risk estimates appear as reports or readings arrive.</p>}
              <ul className="text-sm space-y-1">{cells.slice(0,12).map(c=><li key={c.lat+':'+c.lng}><button className={secondary+' w-full text-left'} onClick={()=>focusCell(c)}>{c.lat.toFixed(4)}, {c.lng.toFixed(4)} · {c.count} reports · {c.risk}/100</button></li>)}</ul>
            </section>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <section className={card}><h2 className="font-syne font-bold mb-2">Recurring issues · 90 days</h2>{cells.every(c=>Object.values(c.byCategory).every(n=>n<2))&&<p className="text-sm">No repeated issues in a cell yet.</p>}
              <ul className="text-sm space-y-1">{cells.flatMap(c=>Object.entries(c.byCategory).filter(([,n])=>n>=2).map(([key,n])=><li key={c.lat+':'+c.lng+':'+key}>{key} · {n} reports · {c.lat.toFixed(4)}, {c.lng.toFixed(4)}</li>))}</ul></section>
            <section className={card}><h2 className="font-syne font-bold mb-2 flex gap-2"><Activity size={19}/> Department performance</h2>{dashboard.departments.length===0&&<p className="text-sm">No department activity yet.</p>}
              <ul className="text-sm space-y-2">{dashboard.departments.map(d=><li key={d.department}><strong>{d.department}</strong><p>{d.total} total · {d.resolved} closed · {d.verified} verified · {d.averageHours??'—'} avg hours</p></li>)}</ul></section>
          </div>
          <section className={card}><h2 className="font-syne font-bold mb-2 flex gap-2"><Radio size={19}/> Drainage water levels</h2>{dashboard.sensors.length===0&&<p className="text-sm">No device readings in this area.</p>}
            <ul className="text-sm space-y-2">{dashboard.sensors.map(s=><li key={s.device}><strong>{s.device}</strong> · {s.level} cm / {s.threshold} cm · {Date.now()-s.taken>900000?'Stale':s.level>=s.threshold?'Above threshold':'Normal'}<br/><small>{time(s.taken)}</small></li>)}</ul></section>
        </>}
      </>}
      {tab!=='ledger'&&<section className={card}>
        <h2 className="font-syne font-bold mb-3">{tab==='reports'?'All reports':'Priority queue'}</h2>
        {reportList.length===0&&<p className="text-sm">No reports in this view.</p>}
        {reportList.map(r=><button key={r.id} className={secondary+' w-full text-left mb-2'} onClick={()=>setSelected(r.id)}><strong>{r.title}</strong><span className="block text-xs">{r.location} · {statusLabel(r.lifecycle)} · Severity {r.severity}</span></button>)}
      </section>}
      {tab==='ledger'&&<section className={card}>
        <h2 className="font-syne font-bold mb-3 flex gap-2"><Shield size={19}/> Chain integrity</h2>
        {!ledger&&!error&&<p>Loading ledger…</p>}
        {ledger&&<><p className={ledger.valid?'text-emerald-600':'text-red-500'}>{ledger.valid?'Verified':'Integrity check failed'}</p>
          <a className={primary+' inline-block mt-2'} href="/api/ledger" download="civiclens-ledger.json">Export ledger JSON</a>
          <ol className="mt-3 space-y-2">{[...ledger.blocks].reverse().map(b=><li key={b.seq} className="text-sm"><strong>#{b.seq} · {statusLabel(b.action)}</strong> · {time(b.at)}<br/><code className="text-[10px] break-all">{b.hash}</code></li>)}</ol></>}
      </section>}
    </main>
    {selected&&complaints.get(selected)&&<ComplaintDetail key={selected} complaint={complaints.get(selected)} currentUser={currentUser} onClose={()=>setSelected(null)} onToast={onToast} onChanged={onChanged}/>}
  </div>;
}
