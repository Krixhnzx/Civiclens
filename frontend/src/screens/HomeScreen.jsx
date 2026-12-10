import { useState, useEffect } from 'react';
import { Search, Bell, ChevronRight } from 'lucide-react';
import ComplaintCard from '../components/ComplaintCard';
import StoryBar from '../components/StoryBar';
import ComplaintDetail from '../components/ComplaintDetail';
import { api, complaints, distance, settings } from '../storage/db';

export default function HomeScreen({ currentUser, onToast, onNavigate, onChanged, unread }) {
  const [filter,setFilter]=useState('trending');
  const [selected,setSelected]=useState(null);
  const [search,setSearch]=useState('');
  const [position,setPosition]=useState(null);
  const [summary,setSummary]=useState(null);
  const list=complaints.all();
  useEffect(()=>{
    let active=true;
    api('/community/summary').then(value=>{if(active)setSummary(value);}).catch(()=>{if(active)setSummary(null);});
    return ()=>{active=false;};
  },[list]);
  
  const ordered=[...list].sort((a,b)=>filter==='trending'?b.votes-a.votes||b.createdAt-a.createdAt:filter==='nearby'&&position?distance(position,a)-distance(position,b):b.createdAt-a.createdAt);
  const displayed=(filter==='nearby'?(position?ordered.filter(r=>distance(position,r)<=10000):[]):ordered)
    .filter(r=>[r.title,r.location].some(v=>v.toLowerCase().includes(search.toLowerCase())));
  const highest=[...list].filter(r=>r.status!=='resolved').sort((a,b)=>b.severity-a.severity)[0];
  const insight=highest?{emoji:'🔍',text:`${highest.title} has the highest estimated severity (${highest.severity}/100) among visible open reports.`}:{emoji:'🔍',text:'Report recommendations appear here when open issues are available.'};
  function chooseFilter(value){
    setFilter(value);
    if(value!=='nearby')return;
    if(settings.get().locationSharing===false || !navigator.geolocation){onToast('Enable location access in Profile to view nearby reports.','📍');return;}
    navigator.geolocation.getCurrentPosition(p=>setPosition({lat:p.coords.latitude,lng:p.coords.longitude}),()=>onToast('Location access unavailable.','⚠️'),{timeout:10000});
  }
  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[#F5F4FF] dark:bg-[#0F0E1A]">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-[#F5F4FF]/90 dark:bg-[#0F0E1A]/90 backdrop-blur-xl border-b border-gray-200/40 dark:border-white/[0.06]">
        <div className="flex items-center justify-between px-4 pt-12 pb-3">
          <div>
            <h1 className="font-syne font-extrabold text-[22px] text-gray-900 dark:text-white tracking-tight bg-gradient-to-r from-[#6C63FF] to-[#FF6584] bg-clip-text text-transparent">
              CivicLens
            </h1>
            <p className="text-[12px] text-gray-500 dark:text-gray-400 font-medium">
              {currentUser ? `Hey, ${currentUser.name.split(' ')[0]} 👋` : 'Your city, your voice'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              aria-label="Notifications" onClick={() => onNavigate(currentUser?'notifications':'auth')}
              className="w-10 h-10 rounded-2xl bg-white/80 dark:bg-white/[0.08] backdrop-blur-sm border border-gray-200/60 dark:border-white/10 flex items-center justify-center active:scale-90 transition-transform relative shadow-sm"
            >
              <Bell className="w-[18px] h-[18px] text-gray-700 dark:text-gray-200" />
              {unread>0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#FF6584] rounded-full border border-white dark:border-gray-900" />}
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="px-4 pb-3">
          <div className="flex items-center gap-3 bg-white/80 dark:bg-white/[0.07] backdrop-blur-sm border border-gray-200/60 dark:border-white/10 rounded-2xl px-4 py-3 shadow-sm focus-within:border-[#6C63FF] transition-colors">
            <Search className="w-[18px] h-[18px] text-gray-400 flex-shrink-0" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search complaints, locations..."
              className="flex-1 bg-transparent text-[14px] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 outline-none"
            />
          </div>
        </div>
      </div>

      {/* Stories */}
      <div className="bg-white/50 dark:bg-white/[0.03] border-b border-gray-100 dark:border-white/[0.05]">
        <StoryBar reports={list} onAdd={() => onNavigate('report')} />
      </div>

      {/* AI Card */}
      <div className="px-4 pt-4">
        <div
          className="flex gap-3 items-start bg-gradient-to-br from-indigo-500/10 to-purple-500/8 border border-indigo-400/20 rounded-2xl p-4 active:scale-[0.98] transition-transform cursor-pointer"
          onClick={() => onToast(insight.text, insight.emoji)}
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#6C63FF] to-[#8B5CF6] flex items-center justify-center text-lg flex-shrink-0">🤖</div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-bold text-[#6C63FF] font-syne uppercase tracking-widest mb-1">✦ AI Insight</div>
            <div className="text-[13px] text-gray-700 dark:text-gray-200 font-medium leading-snug">{insight.text}</div>
          </div>
        </div>
      </div>

      {summary&&<section aria-label="Community dashboard" className="mx-4 mt-4 rounded-2xl border border-indigo-400/20 bg-white dark:bg-white/[0.04] p-4">
        <h2 className="font-syne font-bold dark:text-white">Community dashboard</h2>
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-700 dark:text-gray-200">
          <span><strong>{summary.total}</strong> shared reports</span>
          <span><strong>{summary.total-summary.resolved}</strong> open</span>
          <span><strong>{summary.resolved}</strong> resolved</span>
        </p>
      </section>}

      {/* Filter chips */}
      <div className="flex gap-2 px-4 pt-4 overflow-x-auto">
        {['trending','latest','nearby','all'].map(f => (
          <button
            key={f}
            onClick={() => chooseFilter(f)}
            className={`flex-shrink-0 px-4 py-2 rounded-full font-syne font-bold text-[12px] border transition-all active:scale-95
              ${filter === f
                ? 'bg-[#6C63FF] text-white border-[#6C63FF] shadow-lg shadow-indigo-500/30'
                : 'bg-white/80 dark:bg-white/[0.07] text-gray-500 dark:text-gray-400 border-gray-200 dark:border-white/10'
              }`}
          >
            {f === 'trending' ? '🔥 Trending' : f === 'latest' ? '⏰ Latest' : f === 'nearby' ? '📍 Nearby' : '📋 All'}
          </button>
        ))}
      </div>

      {/* Section title */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <h2 className="font-syne font-bold text-[17px] text-gray-900 dark:text-white">
          {filter === 'trending' ? '🔥 Trending Issues' : filter === 'latest' ? '⏰ Latest Reports' : filter === 'nearby' ? '📍 Nearby You' : '📋 All Reports'}
        </h2>
        <span className="text-[12px] font-semibold text-[#6C63FF]">{displayed.length} reports</span>
      </div>

      {/* Cards */}
      <div className="flex flex-col gap-4 px-4 pb-4">
        {displayed.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-5xl mb-3">🔍</div>
            <div className="font-syne font-bold text-[16px] text-gray-600 dark:text-gray-300 mb-1">No reports found</div>
            <div className="text-[13px] text-gray-400">Try a different filter or be the first to report!</div>
          </div>
        ) : (
          displayed.map((c, i) => (
            <ComplaintCard
              key={c.id}
              complaint={c}
              currentUser={currentUser}
              delay={i * 60}
              onPress={(c, mode) => setSelected({ c, mode })}
              onChange={onChanged} onError={msg=>onToast(msg,'⚠️')} onLike={active => onToast(currentUser ? (active?'Upvoted! +10 XP':'Vote removed') : 'Please log in to vote', currentUser ? '❤️' : '🔒')}
              onBookmark={(saved) => onToast(saved ? 'Saved to bookmarks!' : 'Removed', saved ? '🔖' : '📌')}
            />
          ))
        )}
      </div>

      <div className="h-6" />

      {/* Detail */}
      {selected && (
        <ComplaintDetail
          complaint={complaints.get(selected.c.id)||selected.c} onChanged={onChanged}
          currentUser={currentUser}
          onClose={() => setSelected(null)}
          onToast={onToast}
        />
      )}
    </div>
  );
}
