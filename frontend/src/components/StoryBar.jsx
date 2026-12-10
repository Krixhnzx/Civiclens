import { createPortal } from 'react-dom';
import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { categoryMeta } from '../storage/db';

export default function StoryBar({ onAdd, reports }) {
  const [viewed,setViewed]=useState({});
  const list=[...reports].sort((a,b)=>b.updated-a.updated).slice(0,8).map(r=>{
    const meta=categoryMeta(r.category);
    return { id:r.id, authorName:r.authorName, authorAvatar:r.authorAvatar, imageUrl:r.imageDataUrl,
      emoji:meta.emoji,bg:meta.color,caption:r.title+' · '+r.lifecycle.replaceAll('_',' '),viewed:viewed[r.id] };
  });
  function openStory(story) {
    setActiveStory(story);
    setViewed(previous=>({...previous,[story.id]:true}));
  }
  const [activeStory, setActiveStory] = useState(null);

  return (
    <>
      <div className="flex gap-3 px-4 py-3 overflow-x-auto">
        {/* Add story */}
        <button
          onClick={onAdd}
          className="flex flex-col items-center gap-1.5 flex-shrink-0 active:scale-90 transition-transform"
        >
          <div className="w-16 h-16 rounded-full p-[2.5px]
            bg-gray-100 dark:bg-white/10
            border-2 border-dashed border-indigo-400/50
            flex items-center justify-center text-2xl">
            ➕
          </div>
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 max-w-[64px] truncate">Report</span>
        </button>

        {list.map(s => (
          <button
            key={s.id}
            onClick={() => openStory(s)}
            className="flex flex-col items-center gap-1.5 flex-shrink-0 active:scale-90 transition-transform"
          >
            <div className={`w-16 h-16 rounded-full p-[2.5px]
              ${s.viewed
                ? 'bg-gray-300 dark:bg-white/20'
                : 'bg-gradient-to-br from-[#6C63FF] via-[#FF6584] to-[#43E0A2]'
              }`}>
              <div className="w-full h-full rounded-full border-2 border-white dark:border-gray-900
                flex items-center justify-center text-lg font-bold font-syne
                bg-gradient-to-br from-[#6C63FF] to-[#FF6584] text-white overflow-hidden">
                {s.authorAvatarUrl ? (
                  <img src={s.authorAvatarUrl} alt={s.authorName} className="w-full h-full object-cover" />
                ) : (
                  s.authorAvatar.slice(0, 2)
                )}
              </div>
            </div>
            <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 max-w-[64px] truncate">{s.authorName}</span>
          </button>
        ))}
      </div>

      {activeStory && (
        <StoryViewer story={activeStory} onClose={() => setActiveStory(null)} />
      )}
    </>
  );
}

function StoryViewer({ story, onClose }) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const start=Date.now();
    const interval=setInterval(()=>{
      const percent=Math.min(100,(Date.now()-start)/40);
      setProgress(percent);
      if(percent===100){clearInterval(interval);onClose();}
    },100);
    return ()=>clearInterval(interval);
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[5000] flex flex-col"
      style={{ maxWidth: 430, left: '50%', transform: 'translateX(-50%)', background: '#000' }}
      onClick={onClose}
    >
      {/* Progress */}
      <div className="absolute top-0 left-0 right-0 z-10 flex gap-1 p-3 pt-12">
        <div className="flex-1 h-[3px] bg-white/30 rounded-full overflow-hidden">
          <div className="h-full bg-white rounded-full transition-none" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {/* Close btn */}
      <button
        onClick={(e) => { e.stopPropagation(); onClose(); }}
        className="absolute top-12 right-3 z-20 w-9 h-9 rounded-full bg-white/20 flex items-center justify-center"
      >
        <X className="w-5 h-5 text-white" />
      </button>

      {/* User info */}
      <div className="absolute top-14 left-3 z-20 flex items-center gap-2">
        <div className="w-9 h-9 rounded-full border-2 border-white bg-gradient-to-br from-[#6C63FF] to-[#FF6584]
          flex items-center justify-center text-white font-bold text-sm font-syne overflow-hidden">
          {story.authorAvatarUrl ? (
            <img src={story.authorAvatarUrl} alt={story.authorName} className="w-full h-full object-cover" />
          ) : (
            story.authorAvatar.slice(0, 2)
          )}
        </div>
        <div>
          <div className="text-white font-bold text-[13px] font-syne">{story.authorName}</div>
          <div className="text-white/70 text-[11px]">Report update</div>
        </div>
      </div>

      {/* BG */}
      <div className={`relative flex-1 flex items-center justify-center bg-gradient-to-br ${story.bg}`}>
        {story.imageUrl && (
          <img src={story.imageUrl} alt={story.caption} className="absolute inset-0 w-full h-full object-cover opacity-85" />
        )}
        <div className="absolute inset-0 bg-black/25" />
        <span className="relative z-10 text-[90px]">{story.emoji}</span>
      </div>

      {/* Caption */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-5 pb-8">
        <p className="text-white text-[15px] font-medium leading-relaxed">{story.caption}</p>
      </div>
    </div>, document.body
  );
}
