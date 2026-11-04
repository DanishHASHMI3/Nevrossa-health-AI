import React, { useState } from 'react';
import LoginForm from './LoginForm.jsx';
import SignupForm from './SignupForm.jsx';

export default function AuthModal({
  isOpen,
  onClose,
  initialMode = 'login', // 'login' | 'signup'
  onAuthSuccess,
  onShowToast,
}) {
  const [mode, setMode] = useState(initialMode);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade">
      <div className="relative w-full max-w-lg bg-[#0A1628] border border-slate-700/80 rounded-2xl shadow-2xl p-6 sm:p-8 text-white overflow-hidden">
        {/* Subtle decorative glow effect */}
        <div className="absolute -top-24 -left-24 w-56 h-56 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-56 h-56 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Control Bar */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-6 relative z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-teal-400 flex items-center justify-center shadow-md">
              <i className="fa-solid fa-heart-pulse text-white text-sm" />
            </div>
            <div>
              <span className="text-white font-bold text-sm tracking-tight">Nevrossa Health AI</span>
              <p className="text-[10px] text-teal-400 font-mono">Authentication Suite</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode Segmented Switch */}
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  mode === 'login'
                    ? 'bg-gradient-to-r from-blue-600 to-teal-500 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  mode === 'signup'
                    ? 'bg-gradient-to-r from-blue-600 to-teal-500 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition"
              title="Close authentication"
            >
              <i className="fa-solid fa-xmark text-sm" />
            </button>
          </div>
        </div>

        {/* Dynamic Form Content */}
        <div className="relative z-10">
          {mode === 'login' ? (
            <LoginForm
              onLoginSuccess={(user) => {
                onAuthSuccess?.(user);
                onClose?.();
              }}
              onSwitchToSignup={() => setMode('signup')}
              onShowToast={onShowToast}
            />
          ) : (
            <SignupForm
              onSignupSuccess={(user) => {
                onAuthSuccess?.(user);
                onClose?.();
              }}
              onSwitchToLogin={() => setMode('login')}
              onShowToast={onShowToast}
            />
          )}
        </div>
      </div>
    </div>
  );
}
