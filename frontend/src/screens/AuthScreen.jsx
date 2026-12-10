import { useState } from 'react';
import { Eye, EyeOff, Mail, Lock, User, ArrowRight } from 'lucide-react';
import { auth } from '../storage/db';

export default function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login'); // login | signup
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if(loading)return;
    setError('');
    if (mode === 'signup' && name.trim().length<2) return setError('Please enter your name');
    if (!email.trim() || !email.includes('@')) return setError('Please enter a valid email');
    if (mode==='signup' && password.length<12) return setError('Password must be at least 12 characters');
    setLoading(true);
    try {
      const user=mode==='login'?await auth.login(email,password):await auth.signup(name,email,password);
      await onAuth(user);
    } catch(e){setError(e.message);}
    finally{setLoading(false);}
  }

  return (
    <div className="min-h-screen bg-[#F5F4FF] dark:bg-[#0F0E1A] flex flex-col">
      {/* Hero */}
      <div className="relative flex-shrink-0 h-[280px] bg-gradient-to-br from-[#6C63FF] via-[#8B5CF6] to-[#FF6584] flex flex-col items-center justify-end pb-8 overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: 'radial-gradient(circle at 30% 40%, white 1px, transparent 1px), radial-gradient(circle at 70% 70%, white 1px, transparent 1px)', backgroundSize: '40px 40px' }}
        />
        <div className="relative z-10 text-center">
          <div className="text-5xl mb-3">🏙️</div>
          <h1 className="font-syne font-extrabold text-[28px] text-white tracking-tight">CivicLens</h1>
          <p className="text-white/80 text-[14px] font-medium mt-1">Your city. Your voice. Your impact.</p>
        </div>
        {/* Wave */}
        <div className="absolute bottom-0 left-0 right-0">
          <svg viewBox="0 0 390 40" className="w-full fill-[#F5F4FF] dark:fill-[#0F0E1A]">
            <path d="M0,20 Q97.5,40 195,20 Q292.5,0 390,20 L390,40 L0,40 Z" />
          </svg>
        </div>
      </div>

      {/* Form */}
      <div className="flex-1 px-5 pt-8 pb-10 flex flex-col">
        {/* Tab switcher */}
        <div className="flex gap-1 bg-gray-100 dark:bg-white/[0.07] rounded-2xl p-1 mb-6">
          {['login', 'signup'].map(m => (
            <button key={m} onClick={() => { setMode(m); setError(''); }}
              className={`flex-1 py-2.5 rounded-xl font-syne font-bold text-[14px] transition-all duration-200
                ${mode === m ? 'bg-white dark:bg-[#6C63FF] text-gray-900 dark:text-white shadow-md' : 'text-gray-500 dark:text-gray-400'}`}
            >
              {m === 'login' ? '👋 Log In' : '✨ Sign Up'}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-2xl text-red-600 dark:text-red-400 text-[13px] font-medium animate-fade-up">
            ⚠️ {error}
          </div>
        )}

        <div className="flex flex-col gap-4">
          {mode === 'signup' && (
            <div className="relative animate-fade-up">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                value={name} onChange={e => setName(e.target.value)}
                placeholder="Full name"
                className="w-full pl-12 pr-4 py-4 bg-white dark:bg-white/[0.07] border border-gray-200 dark:border-white/10 rounded-2xl text-[15px] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 outline-none focus:border-[#6C63FF] transition-colors"
              />
            </div>
          )}
          <div className="relative">
            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="email" value={email} onChange={e => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full pl-12 pr-4 py-4 bg-white dark:bg-white/[0.07] border border-gray-200 dark:border-white/10 rounded-2xl text-[15px] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 outline-none focus:border-[#6C63FF] transition-colors"
            />
          </div>
          <div className="relative">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
              placeholder="Password"
              onKeyDown={e => e.key === 'Enter' && handleSubmit()}
              className="w-full pl-12 pr-12 py-4 bg-white dark:bg-white/[0.07] border border-gray-200 dark:border-white/10 rounded-2xl text-[15px] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 outline-none focus:border-[#6C63FF] transition-colors"
            />
            <button onClick={() => setShowPw(p => !p)} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 active:scale-90">
              {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <button
          onClick={handleSubmit}
          disabled={loading}
          className="mt-6 w-full flex items-center justify-center gap-2 py-4 rounded-2xl
            bg-gradient-to-r from-[#6C63FF] to-[#8B5CF6] text-white
            font-syne font-bold text-[16px] shadow-xl shadow-indigo-500/40
            active:scale-95 transition-all duration-200 disabled:opacity-60"
        >
          {loading ? (
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              {mode === 'login' ? 'Log In' : 'Create Account'}
              <ArrowRight className="w-5 h-5" />
            </>
          )}
        </button>

        <p className="text-center text-[13px] text-gray-400 mt-4">
          {mode === 'login' ? "Don't have an account? " : "Already have an account? "}
          <button onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}
            className="text-[#6C63FF] font-semibold"
          >
            {mode === 'login' ? 'Sign up' : 'Log in'}
          </button>
        </p>
      </div>
    </div>
  );
}
