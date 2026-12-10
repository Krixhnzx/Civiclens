export default function Toast({ toasts }) {
  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[9999] flex flex-col gap-2 w-full max-w-[400px] px-4 pointer-events-none">
      {toasts.map(t => (
        <div
          key={t.id}
          className="animate-fade-up flex items-center gap-2 px-4 py-3 rounded-2xl
            bg-white/90 dark:bg-gray-900/90 backdrop-blur-xl
            border border-white/40 dark:border-white/10
            shadow-xl text-gray-900 dark:text-white
            font-syne font-semibold text-sm"
        >
          <span>{t.emoji}</span>
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}
