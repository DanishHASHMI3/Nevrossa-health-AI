import React, { useState } from 'react';
import LoginForm from '../components/auth/LoginForm.jsx';
import SignupForm from '../components/auth/SignupForm.jsx';

export default function AuthView({ onAuthSuccess, onNavigate, onShowToast }) {
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup'

  const handleSuccess = (userData) => {
    onAuthSuccess?.(userData);
    onNavigate?.('dashboard');
  };

  return (
    <div className="p-6 md:p-8 animate-fade">
      {/* Container matching dark clinical luxury aesthetic */}
      <div className="max-w-5xl mx-auto rounded-3xl bg-[#0A1628] border border-slate-800 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[640px]">
        {/* Left Column: Clinical Luxury Hero & Security Trust Badges */}
        <div className="lg:col-span-5 p-8 bg-gradient-to-br from-[#070e1a] via-[#0A1628] to-[#132238] border-b lg:border-b-0 lg:border-r border-slate-800/80 flex flex-col justify-between relative overflow-hidden">
          {/* Subtle background ambient gradients */}
          <div className="absolute -top-16 -left-16 w-48 h-48 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-20 -right-20 w-56 h-56 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Top Brand */}
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-teal-400 flex items-center justify-center shadow-lg shadow-teal-500/20">
                <i className="fa-solid fa-heart-pulse text-white text-lg" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white tracking-tight">Nevrossa</h1>
                <p className="text-[11px] text-teal-400 font-semibold uppercase tracking-wider">
                  Clinical Suite AI v4.8
                </p>
              </div>
            </div>

            <div className="space-y-3 mt-6">
              <span className="badge bg-teal-500/15 text-teal-300 border border-teal-500/30 text-xs">
                GenAI Evaluation Deliverable
              </span>
              <h2 className="text-2xl font-serif text-white leading-snug">
                Medical intelligence, financially aware.
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                A unified medical guidance platform synthesizing real-time physiological telemetry with deterministic actuarial billing intelligence.
              </p>
            </div>

            {/* Feature Points */}
            <div className="space-y-3.5 mt-8">
              <div className="flex items-start gap-3 text-xs text-slate-300">
                <div className="w-5 h-5 rounded-full bg-teal-500/20 text-teal-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <i className="fa-solid fa-check text-[10px]" />
                </div>
                <span>
                  <strong>Lead II ECG &amp; Autonomic Telemetry:</strong> Real-time HRV, CNS fatigue scoring, and zone training protocols.
                </span>
              </div>

              <div className="flex items-start gap-3 text-xs text-slate-300">
                <div className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <i className="fa-solid fa-check text-[10px]" />
                </div>
                <span>
                  <strong>Deterministic Cost Engine:</strong> Exact CPT code calculation, CMS regional multiplier, and out-of-pocket liabilities.
                </span>
              </div>

              <div className="flex items-start gap-3 text-xs text-slate-300">
                <div className="w-5 h-5 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <i className="fa-solid fa-check text-[10px]" />
                </div>
                <span>
                  <strong>Gen-AI Model Comparison:</strong> Evaluated on 6 red-flag safety cases with strict JSON schema enforcement.
                </span>
              </div>
            </div>
          </div>

          {/* Bottom HIPAA Security Shield */}
          <div className="pt-6 border-t border-slate-800/80 mt-8 relative z-10 flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5 font-mono text-teal-400/90">
              <i className="fa-solid fa-lock text-[10px]" />
              HIPAA 45 CFR § 164.312
            </span>
            <span className="text-slate-500">AES-256 Encrypted</span>
          </div>
        </div>

        {/* Right Column: Dynamic Form Area */}
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center bg-[#070e1a]/40">
          {/* Form Switcher Tabs */}
          <div className="flex justify-center mb-8">
            <div className="inline-flex bg-slate-950 p-1 rounded-2xl border border-slate-800 shadow-inner">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`px-6 py-2 rounded-xl text-xs font-bold transition-all ${
                  authMode === 'login'
                    ? 'bg-gradient-to-r from-blue-600 to-teal-500 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <i className="fa-solid fa-arrow-right-to-bracket mr-1.5 text-[11px]" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('signup')}
                className={`px-6 py-2 rounded-xl text-xs font-bold transition-all ${
                  authMode === 'signup'
                    ? 'bg-gradient-to-r from-blue-600 to-teal-500 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <i className="fa-solid fa-user-plus mr-1.5 text-[11px]" />
                Create Account
              </button>
            </div>
          </div>

          {/* Form Content */}
          <div className="max-w-md mx-auto w-full">
            {authMode === 'login' ? (
              <LoginForm
                onLoginSuccess={handleSuccess}
                onSwitchToSignup={() => setAuthMode('signup')}
                onShowToast={onShowToast}
              />
            ) : (
              <SignupForm
                onSignupSuccess={handleSuccess}
                onSwitchToLogin={() => setAuthMode('login')}
                onShowToast={onShowToast}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
