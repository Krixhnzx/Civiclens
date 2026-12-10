/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        syne: ['Syne', 'sans-serif'],
        dm: ['DM Sans', 'sans-serif'],
      },
      colors: {
        accent: '#6C63FF',
        accent2: '#FF6584',
        accent3: '#43E0A2',
      },
      animation: {
        'fade-up': 'fadeUp 0.35s ease both',
        'scale-in': 'scaleIn 0.3s cubic-bezier(0.34,1.56,0.64,1) both',
        'slide-up': 'slideUp 0.4s cubic-bezier(0.4,0,0.2,1) both',
        'heart-pop': 'heartPop 0.4s cubic-bezier(0.34,1.56,0.64,1)',
        'pin-drop': 'pinDrop 0.5s cubic-bezier(0.34,1.56,0.64,1) both',
        'pulse-ring': 'pulseRing 1.5s ease infinite',
        'shimmer': 'shimmer 1.5s infinite',
        'ai-pulse': 'aiPulse 2.5s ease infinite',
        'success-pop': 'successPop 0.6s cubic-bezier(0.34,1.56,0.64,1) 0.1s both',
        'story-progress': 'storyProgress 4s linear forwards',
      },
      keyframes: {
        fadeUp: { from: { opacity: 0, transform: 'translateY(14px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        scaleIn: { from: { opacity: 0, transform: 'scale(0.85)' }, to: { opacity: 1, transform: 'scale(1)' } },
        slideUp: { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        heartPop: { '0%': { transform: 'scale(1)' }, '40%': { transform: 'scale(1.5)' }, '70%': { transform: 'scale(0.9)' }, '100%': { transform: 'scale(1)' } },
        pinDrop: { '0%': { transform: 'translate(-50%,-150%) scale(0.5)', opacity: 0 }, '60%': { transform: 'translate(-50%,-90%) scale(1.15)' }, '100%': { transform: 'translate(-50%,-100%) scale(1)', opacity: 1 } },
        pulseRing: { '0%,100%': { boxShadow: '0 0 0 0 rgba(108,99,255,0.4)' }, '50%': { boxShadow: '0 0 0 10px rgba(108,99,255,0)' } },
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
        aiPulse: { '0%,100%': { boxShadow: '0 8px 28px rgba(108,99,255,0.5)' }, '50%': { boxShadow: '0 8px 36px rgba(108,99,255,0.7), 0 0 0 8px rgba(108,99,255,0.1)' } },
        successPop: { '0%': { transform: 'scale(0) rotate(-15deg)', opacity: 0 }, '60%': { transform: 'scale(1.15) rotate(5deg)' }, '100%': { transform: 'scale(1) rotate(0)', opacity: 1 } },
        storyProgress: { from: { width: '0%' }, to: { width: '100%' } },
      },
      backdropBlur: { xs: '4px' },
    },
  },
  plugins: [],
}
