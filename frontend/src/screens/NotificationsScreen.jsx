import {useState} from 'react';
import {api} from '../storage/db';
import {card,secondary} from '../components/styles';

export default function NotificationsScreen({items,onNavigate,onChanged,onToast}){
  const [busy,setBusy]=useState(false);
  async function mark(){
    setBusy(true);
    try{await api('/notifications/read','POST',{});await onChanged();}
    catch(e){onToast(e.message,'⚠️');}
    finally{setBusy(false);}
  }
  return <section className="h-full overflow-y-auto px-4 pt-12 pb-5 bg-[#F5F4FF] dark:bg-[#0F0E1A] space-y-3">
    <button className={secondary} onClick={()=>onNavigate('home')}>Back</button>
    <div className="flex justify-between gap-2"><h1 className="font-syne font-extrabold text-xl text-gray-900 dark:text-white">Notifications</h1>
      {items.some(i=>!i.read)&&<button className={secondary} onClick={mark} disabled={busy}>Mark all read</button>}</div>
    {items.length===0&&<p className={card}>No notifications yet.</p>}
    {items.map(n=><article key={n.id} className={card}><p className={n.read?'':'font-bold'}>{n.message}</p><time className="text-xs opacity-75">{new Date(n.at).toLocaleString()}</time></article>)}
  </section>;
}
