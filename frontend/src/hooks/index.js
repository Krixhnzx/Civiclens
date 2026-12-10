import { useState, useEffect, useCallback } from 'react';
import { settings } from '../storage/db';

// ── useTheme ─────────────────────────────────────────────────
export function useTheme() {
  const [theme, setTheme] = useState(() => settings.get().theme || 'light');

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  function applyTheme(t) {
    const root = document.documentElement;
    if (t === 'system') {
      const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', dark);
    } else {
      root.classList.toggle('dark', t === 'dark');
    }
    settings.set({ theme: t });
    setTheme(t);
  }

  return { theme, setTheme: applyTheme };
}

// ── useToast ──────────────────────────────────────────────────
export function useToast() {
  const [toasts, setToasts] = useState([]);

  const show = useCallback((msg, emoji = '✅', duration = 3000) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, msg, emoji }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), duration);
  }, []);

  return { toasts, show };
}

// ── useLocalState ─────────────────────────────────────────────
export function useLocalState(key, initial) {
  const [val, setVal] = useState(() => {
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : initial; }
    catch { return initial; }
  });
  const save = useCallback((v) => {
    setVal(v);
    localStorage.setItem(key, JSON.stringify(v));
  }, [key]);
  return [val, save];
}
