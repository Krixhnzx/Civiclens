import { createPortal } from 'react-dom';
import { useState, useRef, useEffect } from 'react';
import { X, Heart, MessageCircle, Bookmark, MapPin, Clock, Send, ChevronLeft, ChevronRight } from 'lucide-react';
import { votes, bookmarks, commentDB, timeAgo, categoryMeta } from '../storage/db';

import ReportWorkflow from './ReportWorkflow';

const STATUS_STYLES = {
  pending:     'text-[#FF6584] bg-pink-500/15 border-pink-400/30',
  'in-progress': 'text-yellow-400 bg-yellow-400/15 border-yellow-400/30',
  resolved:    'text-[#43E0A2] bg-emerald-400/15 border-emerald-400/30',
};
const STATUS_LABELS = { pending: '● OPEN', 'in-progress': '◐ IN PROGRESS', resolved: '✓ RESOLVED' };

export default function ComplaintDetail({ complaint, currentUser, onClose, onToast, onChanged }) {
  const meta = categoryMeta(complaint.category);
  const uid = currentUser?.id;
  const {voted:liked,votes:voteCount,saved}=complaint;
  const [comments,setComments]=useState([]);
  const [commentText,setCommentText]=useState('');
  const [busy,setBusy]=useState(false);
  const [baPos,setBaPos]=useState(50);
  const baRef=useRef(null);
  useEffect(()=>{
    if(!uid)return;
    let active=true;
    commentDB.get(complaint.id).then(list=>{if(active)setComments(list);}).catch(e=>{if(active)onToast(e.message,'⚠️');});
    return ()=>{active=false;};
  },[uid,complaint.id,onToast]);
  async function react(kind){
    if(!uid){onToast('Please log in to continue','🔒');return;}
    if(busy)return;
    setBusy(true);
    try{
      const result=kind==='vote'?await votes.toggle(complaint.id,!liked):await bookmarks.toggle(complaint.id,!saved);
      onToast(kind==='vote'?(result.active?'Upvoted! +10 XP':'Vote removed'):(result.active?'Saved to bookmarks':'Bookmark removed'),'✅');
      await onChanged();
    }catch(e){onToast(e.message,'⚠️');}
    finally{setBusy(false);}
  }
  async function submitComment(){
    if(!commentText.trim()||busy)return;
    if(!uid){onToast('Please log in to comment','🔒');return;}
    setBusy(true);
    try{const c=await commentDB.add(complaint.id,commentText);setComments(list=>[...list,c]);setCommentText('');onToast('Comment posted','💬');}
    catch(e){onToast(e.message,'⚠️');}
    finally{setBusy(false);}
  }
  useEffect(()=>{
    const escape=e=>{if(e.key==='Escape')onClose();};
    document.addEventListener('keydown',escape);
    return ()=>document.removeEventListener('keydown',escape);
  },[onClose]);

  // BA slider
  function handleBAMove(e) {
    if (!baRef.current) return;
    const rect = baRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const pct = Math.max(5, Math.min(95, ((clientX - rect.left) / rect.width) * 100));
    setBaPos(pct);
  }

  return createPortal(
    <div className="fixed inset-0 z-[3000]" role="dialog" aria-modal="true" aria-label={complaint.title}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Sheet */}
      <div className="pointer-events-none absolute inset-0 p-2 sm:p-4 md:p-8 flex items-end md:items-center justify-center">
        <div className="pointer-events-auto w-full max-w-[980px] animate-slide-up rounded-[28px] md:rounded-[32px] overflow-hidden
          bg-white dark:bg-[#17162A] border border-gray-200/50 dark:border-white/10"
          style={{ maxHeight: '95dvh', display: 'flex', flexDirection: 'column' }}
        >
        {/* Close handle */}
        <div className="flex-shrink-0 relative pt-3 pb-2 flex items-center justify-between px-5">
          <div className="absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 bg-gray-300 dark:bg-white/20 rounded-full md:hidden" />
          <div className="mt-3" />
          <button aria-label="Close report" onClick={onClose} className="mt-3 w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 dark:bg-white/10 active:scale-90">
            <X className="w-4 h-4 text-gray-600 dark:text-gray-300" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Hero */}
          <div className={`relative h-[240px] md:h-[320px] bg-gradient-to-br ${meta.color} flex items-center justify-center mx-4 md:mx-6 rounded-3xl overflow-hidden mb-4`}>
            {complaint.imageDataUrl || complaint.images?.[0] ? (
              <img src={complaint.imageDataUrl || complaint.images?.[0]} className="absolute inset-0 w-full h-full object-cover" alt={complaint.title} />
            ) : (
              <span className="text-7xl">{meta.emoji}</span>
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/40" />
            <div className={`absolute top-3 right-3 text-[10px] font-bold font-syne px-2.5 py-1 rounded-full border ${STATUS_STYLES[complaint.status]}`}>
              {STATUS_LABELS[complaint.status]}
            </div>
          </div>

          <div className="px-5 md:px-8 lg:px-10">
            <h2 className="font-syne font-extrabold text-[20px] md:text-[28px] text-gray-900 dark:text-white leading-tight mb-2">
              {complaint.title}
            </h2>
            <p className="text-[14px] md:text-[16px] text-gray-500 dark:text-gray-400 leading-relaxed mb-4">{complaint.desc}</p>

            <div className="flex flex-wrap gap-2 mb-4">
              <span className="flex items-center gap-1 text-[12px] font-semibold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-white/[0.07] px-3 py-1.5 rounded-full">
                <MapPin className="w-3.5 h-3.5" />{complaint.location}
              </span>
              <span className="flex items-center gap-1 text-[12px] font-semibold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-white/[0.07] px-3 py-1.5 rounded-full">
                <Clock className="w-3.5 h-3.5" />{timeAgo(complaint.createdAt)}
              </span>
              <span className="text-[12px] font-semibold px-3 py-1.5 rounded-full bg-indigo-500/10 text-[#6C63FF] border border-indigo-400/20">
                {meta.label}
              </span>
            </div>

            {/* AI insight */}
            <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/8 border border-indigo-400/20 rounded-2xl p-4 mb-4 flex gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#6C63FF] to-[#8B5CF6] flex items-center justify-center text-lg flex-shrink-0">🤖</div>
              <div>
                <div className="text-[10px] font-bold text-[#6C63FF] font-syne uppercase tracking-widest mb-1">✦ AI Analysis</div>
                <div className="text-[13px] text-gray-700 dark:text-gray-300 leading-relaxed">
                  Priority score <strong className="text-[#6C63FF]">{complaint.aiScore}/100</strong>. 
                  {complaint.duplicate ? "A similar active report was found nearby." : complaint.method}
                </div>
              </div>
            </div>

            <ReportWorkflow report={complaint} user={currentUser} onToast={onToast} onChanged={onChanged} onClose={onClose}/>
            {/* Before/After (show for resolved) */}
            {complaint.imageDataUrl && complaint.evidence && (
              <div className="mb-4">
                <div className="text-[12px] font-bold text-gray-400 uppercase tracking-widest font-syne mb-2">Before / After</div>
                <div
                  ref={baRef}
                  className="relative h-[180px] rounded-2xl overflow-hidden cursor-ew-resize select-none"
                  onMouseMove={handleBAMove}
                  onTouchMove={handleBAMove}
                >
                  <div className={`absolute inset-0 bg-gradient-to-br ${meta.color} flex items-center justify-center`}>
                    <img src={complaint.evidence} alt="After resolution" className="absolute inset-0 w-full h-full object-cover"/>
                    <span className="absolute top-2 right-2 text-[11px] font-bold text-white bg-black/40 backdrop-blur-sm px-2.5 py-1 rounded-full font-syne">AFTER</span>
                  </div>
                  <div
                    className="absolute inset-0 flex items-center justify-center overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - baPos}% 0 0)` }}
                  >
                    <div className="absolute inset-0 bg-gradient-to-br from-red-900 to-orange-800 flex items-center justify-center">
                      <img src={complaint.imageDataUrl} alt="Before resolution" className="absolute inset-0 w-full h-full object-cover"/>
                    </div>
                    <span className="absolute top-2 left-2 text-[11px] font-bold text-white bg-black/40 backdrop-blur-sm px-2.5 py-1 rounded-full font-syne z-10">BEFORE</span>
                  </div>
                  <div className="absolute top-0 bottom-0 w-0.5 bg-white shadow-xl" style={{ left: `${baPos}%`, transform: 'translateX(-50%)' }}>
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white shadow-xl flex items-center justify-center gap-0.5">
                      <ChevronLeft className="w-3 h-3 text-[#6C63FF]" />
                      <ChevronRight className="w-3 h-3 text-[#6C63FF]" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 mb-5">
              <button onClick={()=>react('vote')} disabled={busy}
                className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl font-syne font-bold text-[13px] border transition-all active:scale-95
                  ${liked ? 'bg-pink-500/10 text-[#FF6584] border-pink-400/30' : 'bg-gray-100 dark:bg-white/[0.07] text-gray-600 dark:text-gray-300 border-transparent'}`}
              >
                <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                {voteCount} Upvotes
              </button>
              <button onClick={()=>react('bookmark')} disabled={busy}
                className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl font-syne font-bold text-[13px] border transition-all active:scale-95
                  ${saved ? 'bg-indigo-500/10 text-[#6C63FF] border-indigo-400/30' : 'bg-gray-100 dark:bg-white/[0.07] text-gray-600 dark:text-gray-300 border-transparent'}`}
              >
                <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
                {saved ? 'Saved' : 'Save'}
              </button>
            </div>

            {/* Author */}
            <div className="flex items-center gap-3 p-4 bg-gray-50 dark:bg-white/[0.04] rounded-2xl mb-5">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#6C63FF] to-[#FF6584] flex items-center justify-center text-white font-bold font-syne flex-shrink-0 overflow-hidden">
                {complaint.authorAvatarUrl ? (
                  <img src={complaint.authorAvatarUrl} alt={complaint.authorName} className="w-full h-full object-cover" />
                ) : (
                  complaint.authorAvatar
                )}
              </div>
              <div>
                <div className="font-syne font-bold text-[14px] text-gray-900 dark:text-white">{complaint.authorName}</div>
                <div className="text-[12px] text-gray-400">Reported {timeAgo(complaint.createdAt)}</div>
              </div>
              <div className={`ml-auto text-[10px] font-bold font-syne px-2.5 py-1 rounded-full border ${
                complaint.priority === 'high' ? 'text-[#FF6584] bg-pink-500/10 border-pink-400/20' :
                complaint.priority === 'medium' ? 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20' :
                'text-[#43E0A2] bg-emerald-400/10 border-emerald-400/20'
              }`}>
                {(complaint.priority || 'low').toUpperCase()} PRIORITY
              </div>
            </div>

            {/* Comments */}
            <div className="mb-4 pb-2">
              <div className="font-syne font-bold text-[15px] text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-[#6C63FF]" />
                Comments ({comments.length})
              </div>
              {comments.length === 0 ? (
                <div className="text-center py-6 text-gray-400 dark:text-gray-500 text-[14px]">No comments yet. Be the first!</div>
              ) : (
                <div className="flex flex-col gap-3">
                  {comments.map(c => (
                    <div key={c.id} className="flex gap-3">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#6C63FF] to-[#43E0A2] flex items-center justify-center text-white text-[11px] font-bold font-syne flex-shrink-0">
                        {c.authorAvatar.slice(0,2)}
                      </div>
                      <div className="flex-1 bg-gray-50 dark:bg-white/[0.05] rounded-2xl rounded-tl-sm px-3 py-2.5">
                        <div className="font-syne font-bold text-[12px] text-gray-900 dark:text-white mb-1">{c.authorName}</div>
                        <div className="text-[13px] text-gray-600 dark:text-gray-300 leading-relaxed">{c.text}</div>
                        <div className="text-[11px] text-gray-400 mt-1">{timeAgo(c.createdAt)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {/* Comment input */}
              <div className="flex gap-2 mt-4">
                <input
                  value={commentText}
                  onChange={e => setCommentText(e.target.value)}
                  placeholder="Write a comment..." maxLength={1000}
                  className="flex-1 bg-gray-100 dark:bg-white/[0.07] border border-gray-200 dark:border-white/10 rounded-2xl px-4 py-3 text-[14px] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 outline-none focus:border-[#6C63FF] transition-colors"
                  onKeyDown={e => e.key === 'Enter' && submitComment()}
                />
                <button
                  onClick={submitComment} disabled={busy}
                  className="w-11 h-11 bg-gradient-to-br from-[#6C63FF] to-[#8B5CF6] rounded-2xl flex items-center justify-center active:scale-90 transition-transform flex-shrink-0 shadow-lg shadow-indigo-500/30"
                >
                  <Send className="w-5 h-5 text-white" />
                </button>
              </div>
            </div>
          </div>
          <div className="h-8" />
        </div>
        </div>
      </div>
    </div>, document.body
  );
}
