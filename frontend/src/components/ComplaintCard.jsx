import { useState } from 'react';
import { Heart, MessageCircle, Bookmark, MapPin, Clock } from 'lucide-react';
import { votes, bookmarks, timeAgo, categoryMeta } from '../storage/db';

const STATUS_STYLES = {
  pending:     'text-[#FF6584] bg-pink-500/15 border-pink-400/30',
  'in-progress': 'text-yellow-400 bg-yellow-400/15 border-yellow-400/30',
  resolved:    'text-[#43E0A2] bg-emerald-400/15 border-emerald-400/30',
};
const STATUS_LABELS = { pending: '● OPEN', 'in-progress': '◐ IN PROGRESS', resolved: '✓ RESOLVED' };

export default function ComplaintCard({ complaint, currentUser, onPress, onLike, onBookmark, onChange, onError, delay = 0 }) {
  const meta = categoryMeta(complaint.category);
  const coverImage = complaint.imageDataUrl || complaint.images?.[0];
  const userId = currentUser?.id;
  const {voted:liked,votes:voteCount,saved}=complaint;
  const [likeAnim,setLikeAnim]=useState(false);
  const [busy,setBusy]=useState(false);
  async function change(event,kind){
    event.stopPropagation();
    if(!userId){if(kind==='vote')onLike?.();else onError?.('Please log in to save.');return;}
    if(busy)return;
    setBusy(true);
    try{
      const result=kind==='vote'?await votes.toggle(complaint.id,!liked):await bookmarks.toggle(complaint.id,!saved);
      if(kind==='vote'){setLikeAnim(true);setTimeout(()=>setLikeAnim(false),400);onLike?.(result.active);}
      else onBookmark?.(result.active);
      await onChange?.();
    }catch(e){onError?.(e.message);}
    finally{setBusy(false);}
  }
  const handleLike=e=>change(e,'vote');
  const handleBookmark=e=>change(e,'bookmark');

  return (
    <div
      className="animate-fade-up cursor-pointer active:scale-[0.98] transition-transform duration-150"
      style={{ animationDelay: `${delay}ms` }}
      onClick={() => onPress?.(complaint)}
    >
      <div className="bg-white/80 dark:bg-white/[0.06] backdrop-blur-xl rounded-3xl border border-gray-200/60 dark:border-white/10 shadow-sm overflow-hidden">
        {/* Image area */}
        <div className={`relative h-[200px] bg-gradient-to-br ${meta.color} flex items-center justify-center overflow-hidden`}>
          {coverImage ? (
            <img src={coverImage} alt={complaint.title} className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <span className="text-6xl z-10">{meta.emoji}</span>
          )}
          <div className={`absolute inset-0 bg-gradient-to-b ${coverImage ? 'from-black/20 via-transparent to-black/40' : 'from-transparent'}`} />
          <div className="absolute top-3 left-3 bg-black/50 backdrop-blur-md text-white text-[11px] font-bold font-syne px-3 py-1 rounded-full tracking-wide">
            {meta.label.toUpperCase()}
          </div>
          <div className={`absolute top-3 right-3 text-[10px] font-bold font-syne px-2.5 py-1 rounded-full border ${STATUS_STYLES[complaint.status]}`}>
            {STATUS_LABELS[complaint.status]}
          </div>
          {complaint.aiScore >= 85 && (
            <div className="absolute bottom-3 left-3 flex items-center gap-1 bg-black/50 backdrop-blur-md text-white text-[11px] font-bold px-2.5 py-1 rounded-full">
              🔥 AI Score: {complaint.aiScore}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="px-4 pt-3 pb-4">
          <h3 className="font-syne font-bold text-[15px] text-gray-900 dark:text-white leading-snug mb-1.5 line-clamp-1">
            {complaint.title}
          </h3>
          <p className="text-[13px] text-gray-500 dark:text-gray-400 leading-relaxed mb-3 line-clamp-2">
            {complaint.desc}
          </p>
          <div className="flex items-center gap-1.5 text-[12px] text-gray-400 dark:text-gray-500 mb-3">
            <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{complaint.location}</span>
            <Clock className="w-3.5 h-3.5 ml-auto flex-shrink-0" />
            <span className="flex-shrink-0">{timeAgo(complaint.createdAt)}</span>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-white/[0.07]">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#6C63FF] to-[#FF6584] flex items-center justify-center text-white text-[11px] font-bold font-syne flex-shrink-0 overflow-hidden">
                {complaint.authorAvatarUrl ? (
                  <img src={complaint.authorAvatarUrl} alt={complaint.authorName} className="w-full h-full object-cover" />
                ) : (
                  complaint.authorAvatar
                )}
              </div>
              <span className="text-[12px] font-semibold text-gray-600 dark:text-gray-300">{complaint.authorName}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                aria-label="Upvote report" aria-pressed={liked} onClick={handleLike}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[12px] font-semibold transition-all duration-200 active:scale-90
                  ${liked
                    ? 'bg-pink-500/10 text-[#FF6584] border-pink-400/30'
                    : 'bg-gray-100 dark:bg-white/[0.06] text-gray-500 dark:text-gray-400 border-transparent'
                  } ${likeAnim ? 'animate-heart-pop' : ''}`}
              >
                <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                <span>{voteCount}</span>
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); onPress?.(complaint, 'comments'); }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border bg-gray-100 dark:bg-white/[0.06] text-gray-500 dark:text-gray-400 border-transparent text-[12px] font-semibold active:scale-90 transition-transform"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </button>
              <button
                aria-label="Bookmark report" aria-pressed={saved} onClick={handleBookmark}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[12px] font-semibold transition-all duration-200 active:scale-90
                  ${saved
                    ? 'bg-indigo-500/10 text-[#6C63FF] border-indigo-400/30'
                    : 'bg-gray-100 dark:bg-white/[0.06] text-gray-500 dark:text-gray-400 border-transparent'
                  }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
