import { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Modal({ open, onClose, title, children, height = '90vh' }) {
  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[2000] flex flex-col justify-end"
      style={{ maxWidth: 430, left: '50%', transform: 'translateX(-50%)' }}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      {/* Sheet */}
      <div
        className="relative animate-slide-up rounded-t-[32px] overflow-hidden
          bg-white dark:bg-[#17162A]
          border-t border-gray-200/50 dark:border-white/10
          shadow-2xl flex flex-col"
        style={{ maxHeight: height }}
      >
        <div className="flex-shrink-0 flex items-center justify-between px-5 pt-4 pb-3 border-b border-gray-100 dark:border-white/[0.07]">
          <div className="w-10 h-1 bg-gray-300 dark:bg-white/20 rounded-full mx-auto absolute top-3 left-1/2 -translate-x-1/2" />
          <h2 className="font-syne font-bold text-[17px] text-gray-900 dark:text-white mt-2">{title}</h2>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 dark:bg-white/10 active:scale-90 transition-transform mt-2">
            <X className="w-4 h-4 text-gray-600 dark:text-gray-300" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
