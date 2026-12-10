import { useState } from 'react';
import { Bot, X } from 'lucide-react';
import { complaints } from '../storage/db';

export default function AIFab() {
  const [open,setOpen]=useState(false);
  const report=complaints.all().filter(r=>r.status!=='resolved').sort((a,b)=>b.severity-a.severity)[0];
  return <div className="absolute bottom-[84px] right-4 z-[800] flex flex-col items-end gap-3">
    {open&&<div className="animate-fade-up max-w-[225px] bg-white dark:bg-[#1E1D35] rounded-2xl px-4 py-3 shadow-2xl">
      <div className="text-[10px] font-bold text-[#6C63FF] uppercase">Report insight</div>
      <p className="text-[13px] text-gray-700 dark:text-gray-200">{report?`${report.title} · severity ${report.severity}/100 · ${report.department}`:'No visible open reports to assess.'}</p>
    </div>}
    <button aria-label="Report insight" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="w-14 h-14 rounded-full bg-gradient-to-br from-[#6C63FF] to-[#8B5CF6] flex items-center justify-center shadow-2xl shadow-indigo-500/50 animate-ai-pulse">
      {open?<X className="w-6 h-6 text-white"/>:<Bot className="w-6 h-6 text-white"/>}
    </button>
  </div>;
}
