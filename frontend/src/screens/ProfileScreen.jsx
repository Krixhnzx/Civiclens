import { useState } from 'react';
import { Sun, Moon, Monitor, Bell, Mail, MapPin, Eye, LogOut, ChevronRight, Shield, Star, HelpCircle, Edit3 } from 'lucide-react';
import { auth, settings as settingsDB, complaints, reportStreak, levelInfo } from '../storage/db';
import { useTheme } from '../hooks';

export default function ProfileScreen({ currentUser, onToast, onLogout, onNavigate, onChanged }) {
  const { theme, setTheme } = useTheme();
  const [cfg, setCfg] = useState(() => settingsDB.get());
  const [editMode, setEditMode] = useState(false);
  const [name, setName] = useState(currentUser?.name || '');
  const [help,setHelp]=useState('');

  if (!currentUser) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-[#F5F4FF] dark:bg-[#0F0E1A] px-6 text-center gap-5">
        <div className="text-6xl">👤</div>
        <h2 className="font-syne font-extrabold text-[22px] text-gray-900 dark:text-white">Your Profile</h2>
        <p className="text-[14px] text-gray-500 dark:text-gray-400">Sign in to view your profile, stats, and settings.</p>
        <button
          onClick={() => onNavigate('auth')}
          className="w-full max-w-xs py-4 rounded-2xl bg-gradient-to-r from-[#6C63FF] to-[#8B5CF6] text-white font-syne font-bold text-[16px] active:scale-95 transition-transform shadow-lg shadow-indigo-500/30"
        >
          Sign In / Sign Up
        </button>
      </div>
    );
  }

  const info = levelInfo(currentUser.points || 0);
  const myCount = complaints.byUser(currentUser.id).length;

  function toggle(key) {
    const next = { ...cfg, [key]: cfg[key]===false };
    setCfg(next);
    settingsDB.set(next);
    onToast(next[key] ? `${key} enabled` : `${key} disabled`, '⚙️');
  }

  async function saveProfile() {
    try{await auth.updateUser({name});await onChanged();setEditMode(false);onToast('Profile updated!','✅');}
    catch(e){onToast(e.message,'⚠️');}
  }
  const THEMES = [
    { id: 'light',  icon: Sun,     label: 'Light' },
    { id: 'dark',   icon: Moon,    label: 'Dark' },
    { id: 'system', icon: Monitor, label: 'System' },
  ];

  const TOGGLES = [
    { key:'locationSharing',icon:MapPin,label:'Location Access',sub:'Allow GPS for reports and nearby search',color:'indigo' },
  ];
  const COLOR_MAP = {
    yellow:  { bg: 'bg-yellow-400/10',  icon: 'text-yellow-400' },
    blue:    { bg: 'bg-blue-500/10',    icon: 'text-blue-400' },
    indigo:  { bg: 'bg-indigo-500/10',  icon: 'text-[#6C63FF]' },
    emerald: { bg: 'bg-emerald-400/10', icon: 'text-[#43E0A2]' },
    pink:    { bg: 'bg-pink-500/10',    icon: 'text-[#FF6584]' },
    gray:    { bg: 'bg-gray-200 dark:bg-white/10', icon: 'text-gray-500 dark:text-gray-300' },
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[#F5F4FF] dark:bg-[#0F0E1A]">
      {/* Profile Hero */}
      <div className="relative bg-gradient-to-br from-[#6C63FF] via-[#8B5CF6] to-[#FF6584] pt-14 pb-12 px-5 overflow-hidden">
        <div className="absolute inset-0 opacity-10"
          style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, white 1px, transparent 1px), radial-gradient(circle at 80% 20%, white 1px, transparent 1px)', backgroundSize: '30px 30px' }}
        />
        <div className="relative z-10 flex flex-col items-center text-center">
          {/* Avatar */}
          <div className="relative mb-4">
            <div className="w-[88px] h-[88px] rounded-full bg-white/20 backdrop-blur-sm border-3 border-white/40 flex items-center justify-center font-syne font-extrabold text-[28px] text-white shadow-2xl">
              {currentUser.avatar}
            </div>
            <button
              onClick={() => {setName(currentUser.name);setEditMode(e=>!e);}}
              className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-white flex items-center justify-center shadow-lg active:scale-90 transition-transform"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#6C63FF]" />
            </button>
          </div>

          {/* Name */}
          {editMode ? (
            <div className="flex gap-2 mb-2 w-full max-w-[200px]">
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                className="flex-1 bg-white/20 border border-white/30 rounded-xl px-3 py-2 text-white placeholder-white/60 text-[14px] outline-none text-center font-syne font-bold"
              />
              <button onClick={saveProfile} className="bg-white/20 border border-white/30 rounded-xl px-3 py-2 text-white text-[12px] font-bold font-syne active:scale-90">Save</button>
            </div>
          ) : (
            <h2 className="font-syne font-extrabold text-[22px] text-white mb-1 tracking-tight">{currentUser.name}</h2>
          )}
          {currentUser.joinedAt&&<p className="text-white/70 text-[13px] font-medium mb-4">Member since {new Date(currentUser.joinedAt).getFullYear()}</p>}

          {/* Badges */}
          <div className="flex gap-2 flex-wrap justify-center">
            <span className="flex items-center gap-1.5 bg-white/15 backdrop-blur-sm border border-white/20 text-white text-[12px] font-bold font-syne px-3 py-1.5 rounded-full">
              {info.emoji} {info.name}
            </span>
            <span className="flex items-center gap-1.5 bg-white/15 backdrop-blur-sm border border-white/20 text-white text-[12px] font-bold font-syne px-3 py-1.5 rounded-full">
              ⚡ Level {info.level}
            </span>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-0.5 mx-4 -mt-5 relative z-10 bg-white dark:bg-[#1E1D35] rounded-3xl overflow-hidden border border-gray-100 dark:border-white/[0.08] shadow-xl mb-5">
        {[
          { num: myCount, label: 'Reports', color: 'text-[#6C63FF]' },
          { num: currentUser.points || 0, label: 'XP Points', color: 'text-[#43E0A2]' },
          { num: reportStreak(complaints.byUser(currentUser.id)), label: 'Streak 🔥', color: 'text-[#FF6584]' },
        ].map((s, i) => (
          <div key={i} className="py-4 text-center border-r last:border-r-0 border-gray-100 dark:border-white/[0.07]">
            <div className={`font-syne font-extrabold text-[22px] ${s.color}`}>{s.num}</div>
            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-syne mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* XP progress */}
      <div className="mx-4 mb-5 bg-white dark:bg-white/[0.04] border border-gray-100 dark:border-white/[0.07] rounded-2xl p-4">
        <div className="flex justify-between items-center mb-2">
          <span className="font-syne font-bold text-[14px] text-gray-900 dark:text-white">{info.emoji} {info.name}</span>
          <span className="text-[12px] text-gray-400">{currentUser.points || 0} / {info.nextMin??"Top level"} XP</span>
        </div>
        <div className="h-2.5 bg-gray-100 dark:bg-white/10 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-[#6C63FF] to-[#8B5CF6] rounded-full transition-all duration-1000"
            style={{ width: `${info.pct}%` }} />
        </div>
      </div>

      {/* Appearance */}
      <Section title="Appearance">
        <div className="flex gap-1 bg-gray-100 dark:bg-white/[0.06] rounded-2xl p-1 mb-1">
          {THEMES.map(t => {
            const Icon = t.icon;
            return (
              <button key={t.id} onClick={() => setTheme(t.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-syne font-bold text-[12px] transition-all duration-200
                  ${theme === t.id ? 'bg-white dark:bg-[#6C63FF] text-gray-900 dark:text-white shadow' : 'text-gray-500 dark:text-gray-400'}`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      </Section>

      {/* Notifications & Privacy */}
      <Section title="Preferences">
        <MenuGroup>
          {TOGGLES.map(t => {
            const Icon = t.icon;
            const c = COLOR_MAP[t.color];
            return (
              <MenuItem
                key={t.key}
                icon={<Icon className={`w-[18px] h-[18px] ${c.icon}`} />}
                iconBg={c.bg}
                label={t.label}
                sub={t.sub}
                right={
                  <Toggle checked={cfg[t.key]!==false} onToggle={() => toggle(t.key)} />
                }
              />
            );
          })}
        </MenuGroup>
      </Section>

      {/* Account */}
      <Section title="Account">
        <MenuGroup>
          <MenuItem
            icon={<HelpCircle className="w-[18px] h-[18px] text-gray-400" />}
            iconBg="bg-gray-100 dark:bg-white/10"
            label="Help Center"
            sub="FAQs & support"
            right={<ChevronRight className="w-4 h-4 text-gray-400" />}
            onClick={() => setHelp(help==='help'?'':'help')}
          />
          <MenuItem
            icon={<Shield className="w-[18px] h-[18px] text-[#6C63FF]" />}
            iconBg="bg-indigo-500/10"
            label="Privacy Policy"
            sub="How we use your data"
            right={<ChevronRight className="w-4 h-4 text-gray-400" />}
            onClick={() => setHelp(help==='privacy'?'':'privacy')}
          />
          <MenuItem
            icon={<LogOut className="w-[18px] h-[18px] text-[#FF6584]" />}
            iconBg="bg-pink-500/10"
            label={<span className="text-[#FF6584]">Sign Out</span>}
            onClick={onLogout}
          />
        </MenuGroup>
      </Section>

      {help&&<p className="px-5 py-3 text-sm text-gray-600 dark:text-gray-300">{help==='help'?'Use Report to submit an issue. My Activity shows your reports and bookmarks. Open a resolved report to confirm or reopen it.':'Reports are private by default. When you choose community sharing, the report, display name, location and photos can appear in the community feed. Voice evidence and audit history are restricted to you and authorities.'}</p>}
      <div className="py-6 text-center">
        <div className="font-syne font-bold text-[14px] text-[#6C63FF] mb-1">CivicLens</div>
        <div className="text-[12px] text-gray-400">v1.0.0 · Made with ♥ for communities</div>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="px-4 mb-5">
      <h3 className="text-[11px] font-bold text-gray-400 uppercase tracking-widest font-syne mb-3">{title}</h3>
      {children}
    </div>
  );
}

function MenuGroup({ children }) {
  return (
    <div className="bg-white dark:bg-white/[0.04] border border-gray-100 dark:border-white/[0.07] rounded-2xl overflow-hidden">
      {children}
    </div>
  );
}

function MenuItem({ icon, iconBg, label, sub, right, onClick }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3.5 border-b last:border-b-0 border-gray-100 dark:border-white/[0.06] active:bg-gray-50 dark:active:bg-white/[0.04] transition-colors text-left"
    >
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${iconBg}`}>{icon}</div>
      <div className="flex-1 min-w-0">
        <div className="font-syne font-semibold text-[14px] text-gray-900 dark:text-white">{label}</div>
        {sub && <div className="text-[12px] text-gray-400 mt-0.5">{sub}</div>}
      </div>
      {right && <div className="flex-shrink-0">{right}</div>}
    </button>
  );
}

function Toggle({ checked, onToggle }) {
  return (
    <button
      onClick={e => { e.stopPropagation(); onToggle(); }}
      className={`w-12 h-6 rounded-full relative transition-all duration-300 flex-shrink-0 ${checked ? 'bg-[#6C63FF]' : 'bg-gray-300 dark:bg-white/20'}`}
    >
      <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-md transition-all duration-300 ${checked ? 'left-6' : 'left-0.5'}`} />
    </button>
  );
}
