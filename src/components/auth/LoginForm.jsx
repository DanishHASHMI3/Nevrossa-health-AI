import React, { useState } from 'react';

export default function LoginForm({ onLoginSuccess, onSwitchToSignup, onShowToast }) {
  const [identifier, setIdentifier] = useState('alex.morgan@healthai.test');
  const [password, setPassword] = useState('••••••••••••');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [forgotModal, setForgotModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!identifier.trim()) {
      onShowToast?.('Please enter your clinical email or provider ID', 'error');
      return;
    }
    if (!password) {
      onShowToast?.('Please enter your security password', 'error');
      return;
    }

    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      onShowToast?.(`Authenticated as ${identifier.split('@')[0] || 'Clinician'}. Welcome back!`, 'success');
      onLoginSuccess?.({
        name: identifier.includes('alex') ? 'Alex Morgan' : 'Dr. Sarah Chen, MD',
        email: identifier,
        role: identifier.includes('chen') ? 'Attending Physician' : 'Patient / Athlete',
      });
    }, 700);
  };

  const handleForgotPassword = (e) => {
    e.preventDefault();
    if (!resetEmail.trim()) {
      onShowToast?.('Please enter your email to receive recovery instructions', 'error');
      return;
    }
    onShowToast?.(`Encrypted reset token dispatched to ${resetEmail}`, 'info');
    setForgotModal(false);
    setResetEmail('');
  };

  return (
    <div className="w-full">
      {/* Header Badge */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>Provider &amp; Patient Portal</span>
            <span className="badge bg-teal-500/10 text-teal-300 border border-teal-500/30 text-[10px]">
              2FA Active
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Access encrypted telemetry, SOAP notes, and fee adjudication.
          </p>
        </div>
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500/20 to-teal-400/20 border border-teal-500/30 flex items-center justify-center text-teal-400">
          <i className="fa-solid fa-shield-halved text-base" />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Email / Username Input */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            Clinical Email or Provider ID
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <i className="fa-regular fa-envelope text-xs" />
            </div>
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="name@institution.org or #NV-XXXXXX"
              className="w-full pl-10 pr-4 py-2.5 bg-slate-950/70 border border-slate-700/80 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-500/30 transition-all font-sans"
              required
            />
          </div>
        </div>

        {/* Password Input */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Security Password
            </label>
            <button
              type="button"
              onClick={() => setForgotModal(true)}
              className="text-xs text-teal-400 hover:text-teal-300 font-medium transition hover:underline"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <i className="fa-solid fa-lock text-xs" />
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your confidential password"
              className="w-full pl-10 pr-10 py-2.5 bg-slate-950/70 border border-slate-700/80 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-500/30 transition-all font-sans"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-200"
              title={showPassword ? 'Hide password' : 'Show password'}
            >
              <i className={`fa-regular ${showPassword ? 'fa-eye-slash' : 'fa-eye'} text-xs`} />
            </button>
          </div>
        </div>

        {/* Remember Me & Biometric Status */}
        <div className="flex items-center justify-between text-xs pt-1">
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-teal-500 focus:ring-teal-400 focus:ring-offset-slate-900 cursor-pointer accent-[#00A3A3]"
            />
            <span>Remember session on this clinical workstation</span>
          </label>
          <span className="font-mono text-[10px] text-teal-400/80 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
            TLS 1.3
          </span>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 via-teal-500 to-teal-400 hover:from-blue-500 hover:to-teal-300 text-white font-bold text-sm tracking-wide shadow-lg shadow-teal-500/20 hover:shadow-teal-500/30 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <>
              <i className="fa-solid fa-circle-notch fa-spin text-sm" />
              <span>Verifying Cryptographic Credentials...</span>
            </>
          ) : (
            <>
              <i className="fa-solid fa-arrow-right-to-bracket text-sm" />
              <span>Access Clinical Portal</span>
            </>
          )}
        </button>

        {/* Quick Demo Credentials Assistant */}
        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 text-[11px] text-slate-400 flex items-center justify-between gap-2 mt-4">
          <div className="flex items-center gap-2">
            <i className="fa-solid fa-key text-teal-400 text-xs" />
            <span>Preset Credentials: <strong className="text-slate-200">Alex Morgan (PPO)</strong></span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIdentifier('alex.morgan@healthai.test');
              setPassword('Clin1cal#2026');
              onShowToast?.('Preset credentials loaded', 'info');
            }}
            className="text-[10px] font-bold text-teal-400 hover:text-teal-300 uppercase tracking-wider hover:underline"
          >
            Auto-Fill
          </button>
        </div>

        {/* Switch to Signup */}
        <div className="pt-3 border-t border-slate-800 text-center text-xs text-slate-400">
          <span>Need institutional access or patient enrollment? </span>
          <button
            type="button"
            onClick={onSwitchToSignup}
            className="font-bold text-teal-400 hover:text-teal-300 transition hover:underline"
          >
            Create an Account
          </button>
        </div>
      </form>

      {/* Forgot Password Sub-Modal */}
      {forgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#0A1628] border border-slate-700 rounded-2xl max-w-md w-full p-6 text-white shadow-2xl animate-fade">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                <i className="fa-solid fa-key text-teal-400" />
                <span>Password Recovery Protocol</span>
              </h3>
              <button
                onClick={() => setForgotModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <p className="text-xs text-slate-300 mb-4">
              Enter your verified clinical email address. A time-limited reset key (valid for 15 minutes) will be dispatched to your authorized inbox.
            </p>
            <form onSubmit={handleForgotPassword} className="space-y-3">
              <input
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="clinician@hospital.org"
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-xs focus:outline-none focus:border-teal-400"
                required
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setForgotModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white flex items-center gap-1.5"
                >
                  <i className="fa-solid fa-paper-plane text-[10px]" />
                  <span>Send Recovery Key</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
