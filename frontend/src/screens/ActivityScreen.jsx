import { useState, useEffect } from 'react';
import { TrendingUp, CheckCircle, Clock, AlertCircle, MapPin } from 'lucide-react';
import { complaints, bookmarks, timeAgo, reportStreak, levelInfo, categoryMeta } from '../storage/db';
import ComplaintDetail from '../components/ComplaintDetail';

const STATUS_CONFIG = {
  pending:      { icon: AlertCircle, color: 'text-[#FF6584]', bg: 'bg-pink-500/15 border-pink-400/30', label: 'Open' },
  'in-progress':{ icon: Clock,       color: 'text-yellow-400', bg: 'bg-yellow-400/15 border-yellow-400/30', label: 'In Progress' },
  resolved:     { icon: CheckCircle, color: 'text-[#43E0A2]', bg: 'bg-emerald-400/15 border-emerald-400/30', label: 'Resolved' },
};

export default function ActivityScreen({ currentUser, onToast, onNavigate, onChanged }) {
  const [tab, setTab] = useState('mine');
  const [selected, setSelected] = useState(null);
  const myComplaints=complaints.byUser(currentUser?.id);
  const saved=complaints.all().filter(c=>c.saved);
  
  if (!currentUser) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-[#F5F4FF] dark:bg-[#0F0E1A] px-6 text-center gap-4">
        <div className="text-6xl">🔒</div>
        <h2 className="font-syne font-extrabold text-[22px] text-gray-900 dark:text-white">Log In to View Activity</h2>
        <p className="text-[14px] text-gray-500 dark:text-gray-400">Track your complaints, badges, and civic impact.</p>
        <button
          onClick={() => onNavigate?.('auth')}
          className="w-full max-w-xs py-4 rounded-2xl bg-gradient-to-r from-[#6C63FF] to-[#8B5CF6] text-white font-syne font-bold text-[15px] active:scale-95 transition-transform shadow-lg shadow-indigo-500/30"
        >
          Sign In / Sign Up
        </button>
      </div>
    );
  }

  const info = levelInfo(currentUser.points || 0);
  const totalResolved = myComplaints.filter(c => c.status === 'resolved').length;
  const totalVotes = myComplaints.reduce((s, c) => s + (c.votes || 0), 0);

  const streak=reportStreak(myComplaints);
  const badges=[
    {emoji:'🏆',label:info.name,color:'bg-yellow-400/10 text-yellow-500 border-yellow-400/25',earned:(currentUser.points||0)>0},
    {emoji:'📸',label:'Photo Pro',color:'bg-indigo-500/10 text-[#6C63FF] border-indigo-400/25',earned:myComplaints.some(r=>r.imageDataUrl)},
    {emoji:'🔥',label:`${streak}d Streak`,color:'bg-orange-400/10 text-orange-500 border-orange-400/25',earned:streak>=2},
    {emoji:'⚡',label:'Quick Filer',color:'bg-purple-500/10 text-purple-500 border-purple-400/25',earned:myComplaints.length>=3},
    {emoji:'🌿',label:'Green Warrior',color:'bg-emerald-400/10 text-[#43E0A2] border-emerald-400/25',earned:myComplaints.some(r=>r.lifecycle==='verified')},
  ].filter(b=>b.earned);

  const displayList = tab === 'mine' ? myComplaints : saved;

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[#F5F4FF] dark:bg-[#0F0E1A]">
      {/* Header */}
      <div className="bg-gradient-to-br from-[#6C63FF] via-[#8B5CF6] to-[#FF6584] pt-14 pb-8 px-5 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10"
          style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, white 1px, transparent 1px), radial-gradient(circle at 80% 20%, white 1px, transparent 1px)', backgroundSize: '30px 30px' }}
        />
        <h1 className="font-syne font-extrabold text-[22px] text-white mb-1">Activity</h1>
        <p className="text-white/70 text-[13px] font-medium mb-5">Your civic contributions</p>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { num: myComplaints.length, label: 'Reports', color: 'text-white' },
            { num: totalResolved,        label: 'Resolved', color: 'text-[#43E0A2]' },
            { num: totalVotes,           label: 'Upvotes',  color: 'text-[#FF6584]' },
          ].map((s, i) => (
            <div key={i} className="bg-white/15 backdrop-blur-sm rounded-2xl py-3 text-center border border-white/20">
              <div className={`font-syne font-extrabold text-[24px] ${s.color}`}>{s.num}</div>
              <div className="text-white/70 text-[11px] font-semibold font-syne uppercase tracking-wide">{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* XP Card */}
      <div className="mx-4 -mt-4 relative z-10 bg-white dark:bg-[#1E1D35] rounded-3xl shadow-xl border border-gray-100 dark:border-white/[0.08] p-4 mb-4">
        <div className="flex items-center gap-4">
          {/* Ring */}
          <div className="relative flex-shrink-0">
            <svg width="72" height="72" className="-rotate-90">
              <circle cx="36" cy="36" r="30" fill="none" stroke="currentColor" strokeWidth="6" className="text-gray-100 dark:text-white/10" />
              <circle cx="36" cy="36" r="30" fill="none" stroke="#6C63FF" strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 30}`}
                strokeDashoffset={`${2 * Math.PI * 30 * (1 - info.pct / 100)}`}
                className="transition-all duration-1000"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-syne font-extrabold text-[15px] text-gray-900 dark:text-white">Lv.{info.level}</span>
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className="font-syne font-extrabold text-[17px] text-gray-900 dark:text-white">{info.emoji} {info.name}</span>
            </div>
            <div className="text-[12px] text-gray-400 mb-2">{currentUser.points || 0} XP · {info.nextMin?info.nextMin-(currentUser.points||0)+" to next level":"Top level"}</div>
            <div className="h-2 bg-gray-100 dark:bg-white/10 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-[#6C63FF] to-[#8B5CF6] rounded-full transition-all duration-1000"
                style={{ width: `${info.pct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Streak & Badges */}
      <div className="mx-4 mb-4">
        <div className="flex gap-3">
          <div className="flex-1 flex items-center gap-3 bg-gradient-to-br from-yellow-400/10 to-orange-400/8 border border-yellow-400/25 rounded-2xl p-3">
            <span className="text-2xl">🔥</span>
            <div>
              <div className="font-syne font-extrabold text-[16px] text-yellow-500">{streak}-Day Streak</div>
              <div className="text-[11px] text-gray-400">Keep it up!</div>
            </div>
          </div>
          <div className="flex-1 flex items-center gap-3 bg-gradient-to-br from-indigo-500/10 to-purple-500/8 border border-indigo-400/25 rounded-2xl p-3">
            <span className="text-2xl">🏆</span>
            <div>
              <div className="font-syne font-extrabold text-[16px] text-[#6C63FF]">{badges.length} Badges</div>
              <div className="text-[11px] text-gray-400">Earned</div>
            </div>
          </div>
        </div>
      </div>

      {/* Badges row */}
      <div className="px-4 mb-4">
        <h3 className="font-syne font-bold text-[13px] text-gray-400 uppercase tracking-widest mb-3">Your Badges</h3>
        <div className="flex gap-2 flex-wrap">
          {!badges.length&&<p className="text-xs text-gray-500">Earn badges by filing reports and verifying repairs.</p>}
          {badges.map((b, i) => (
            <span key={i} className={`flex items-center gap-1.5 text-[12px] font-bold font-syne px-3 py-1.5 rounded-full border ${b.color}`}>
              {b.emoji} {b.label}
            </span>
          ))}
        </div>
      </div>

      {/* Tab switcher */}
      <div className="flex gap-1 mx-4 mb-4 bg-gray-100 dark:bg-white/[0.06] rounded-2xl p-1">
        {[
          { id: 'mine',  label: `My Reports (${myComplaints.length})` },
          { id: 'saved', label: `Saved (${saved.length})` },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex-1 py-2.5 rounded-xl font-syne font-bold text-[13px] transition-all duration-200
              ${tab === t.id ? 'bg-white dark:bg-[#6C63FF] text-gray-900 dark:text-white shadow' : 'text-gray-500 dark:text-gray-400'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Timeline / list */}
      <div className="px-4 pb-8 relative">
        {/* Timeline line */}
        {tab === 'mine' && displayList.length > 0 && (
          <div className="absolute left-[30px] top-0 bottom-0 w-0.5 bg-gradient-to-b from-[#6C63FF]/40 to-transparent" />
        )}

        {displayList.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-5xl mb-3">{tab === 'mine' ? '📋' : '🔖'}</div>
            <div className="font-syne font-bold text-[16px] text-gray-600 dark:text-gray-300 mb-1">
              {tab === 'mine' ? 'No reports yet' : 'No saved items'}
            </div>
            <div className="text-[13px] text-gray-400">
              {tab === 'mine' ? 'Submit your first complaint!' : 'Bookmark reports to save them here.'}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {displayList.map((c, i) => {
              const cfg = STATUS_CONFIG[c.status] || STATUS_CONFIG.pending;
              const Icon = cfg.icon;
              const meta = categoryMeta(c.category);
              return (
                <div
                  key={c.id}
                  className="flex gap-3 animate-fade-up"
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  {tab === 'mine' && (
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border z-10 ${cfg.bg}`}>
                      <Icon className={`w-4 h-4 ${cfg.color}`} />
                    </div>
                  )}
                  <div
                    className="flex-1 bg-white/80 dark:bg-white/[0.06] backdrop-blur-sm rounded-2xl border border-gray-200/60 dark:border-white/10 p-4 cursor-pointer active:scale-[0.98] transition-transform shadow-sm"
                    onClick={() => setSelected(c)}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0 bg-gradient-to-br ${meta.color}`}>
                        {meta.emoji}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-syne font-bold text-[14px] text-gray-900 dark:text-white line-clamp-1 mb-1">{c.title}</h4>
                        <div className="flex items-center gap-1.5 text-[12px] text-gray-400 mb-2">
                          <MapPin className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">{c.location}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold font-syne px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.color}`}>
                            {cfg.label.toUpperCase()}
                          </span>
                          <span className="text-[11px] text-gray-400">· {timeAgo(c.createdAt)}</span>
                          <span className="text-[11px] text-gray-400 ml-auto">❤️ {c.votes}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {selected && (
        <ComplaintDetail complaint={complaints.get(selected.id)||selected} onChanged={onChanged} currentUser={currentUser} onClose={() => setSelected(null)} onToast={onToast} />
      )}
    </div>
  );
}
