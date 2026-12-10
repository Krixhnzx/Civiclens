import { Home, Map, Plus, Activity, User } from 'lucide-react';

const tabs = [
  { id: 'home',     icon: Home,     label: 'Home' },
  { id: 'map',      icon: Map,      label: 'Map' },
  { id: 'report',   icon: Plus,     label: null, center: true },
  { id: 'activity', icon: Activity, label: 'Activity' },
  { id: 'profile',  icon: User,     label: 'Profile' },
];

export default function BottomNav({ active, onChange }) {
  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-[500]
      bg-white/85 dark:bg-gray-950/90 backdrop-blur-2xl
      border-t border-gray-200/60 dark:border-white/10
      flex items-center justify-around
      pb-safe" style={{ height: 'calc(72px + env(safe-area-inset-bottom, 0px))' }}>
      {tabs.map(tab => {
        const Icon = tab.icon;
        const isActive = active === tab.id;
        if (tab.center) return (
          <button
            key={tab.id}
            aria-label={tab.label||'Report issue'} aria-current={isActive?'page':undefined}
            onClick={() => onChange(tab.id)}
            className={`flex items-center justify-center w-14 h-14 rounded-full -mt-5
              bg-gradient-to-br from-[#6C63FF] to-[#8B5CF6]
              shadow-lg shadow-indigo-500/40
              active:scale-90 transition-all duration-200
              ${isActive ? 'ring-4 ring-indigo-300/40' : ''}
            `}
          >
            <Icon className="w-6 h-6 text-white" strokeWidth={2.5} />
          </button>
        );
        return (
          <button
            key={tab.id}
            aria-label={tab.label||'Report issue'} aria-current={isActive?'page':undefined}
            onClick={() => onChange(tab.id)}
            className="flex flex-col items-center gap-1 px-4 py-1 rounded-2xl
              active:scale-90 transition-all duration-200 relative min-w-[52px]"
          >
            <div className={`transition-all duration-300 ${isActive ? '-translate-y-1 scale-110' : ''}`}>
              <Icon
                className={`w-[22px] h-[22px] transition-colors duration-300 ${
                  isActive ? 'text-[#6C63FF]' : 'text-gray-400 dark:text-gray-500'
                }`}
                strokeWidth={isActive ? 2.2 : 1.8}
              />
            </div>
            <span className={`text-[10px] font-semibold font-syne transition-colors duration-300 ${
              isActive ? 'text-[#6C63FF]' : 'text-gray-400 dark:text-gray-500'
            }`}>{tab.label}</span>
            {isActive && (
              <span className="absolute -bottom-0.5 w-1 h-1 rounded-full bg-[#6C63FF] animate-scale-in" />
            )}
          </button>
        );
      })}
    </nav>
  );
}
