import React, { useState } from 'react';

export default function LoginScreen({ onLogin, onDemoLogin, onShowToast }) {
  const [selectedRole, setSelectedRole] = useState('Doctor'); // 'Doctor' | 'Billing Staff' | 'Patient'
  const [email, setEmail] = useState('sarah.chen@nevrossa.health');
  const [password, setPassword] = useState('clinical-secure-2026');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');

  // Role metadata presets
  const ROLES = [
    {
      id: 'Doctor',
      label: 'Doctor',
      badge: 'Clinician',
      sublabel: 'Attending Physician',
      icon: 'fa-user-doctor',
      defaultEmail: 'sarah.chen@nevrossa.health',
      userName: 'Dr. Sarah Chen, MD',
      color: 'teal',
    },
    {
      id: 'Billing Staff',
      label: 'Billing Staff',
      badge: 'RCM Admin',
      sublabel: 'Revenue Cycle Officer',
      icon: 'fa-file-invoice-dollar',
      defaultEmail: 'billing.rcm@nevrossa.health',
      userName: 'Marcus Vance',
      color: 'blue',
    },
    {
      id: 'Patient',
      label: 'Patient',
      badge: 'Insured',
      sublabel: 'Member Portal',
      icon: 'fa-hospital-user',
      defaultEmail: 'alex.morgan@healthai.test',
      userName: 'Alex Morgan',
      color: 'emerald',
    },
  ];

  const handleRoleSelect = (roleId) => {
    setSelectedRole(roleId);
    const preset = ROLES.find((r) => r.id === roleId);
    if (preset) {
      setEmail(preset.defaultEmail);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email.trim()) {
      onShowToast?.('Please enter your clinical email or provider ID.', 'error');
      return;
    }
    if (!password) {
      onShowToast?.('Please enter your account password.', 'error');
      return;
    }

    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      const roleObj = ROLES.find((r) => r.id === selectedRole) || ROLES[0];
      const user = {
        name: roleObj.userName,
        email: email.trim(),
        role: selectedRole,
        roleBadge: roleObj.badge,
        authProvider: 'email',
        avatarInitials: roleObj.userName
          .split(' ')
          .map((n) => n[0])
          .slice(0, 2)
          .join(''),
      };
      onLogin(user);
    }, 450);
  };

  const handleGoogleSignIn = () => {
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      const roleObj = ROLES.find((r) => r.id === selectedRole) || ROLES[0];
      const user = {
        name: roleObj.userName,
        email: email || roleObj.defaultEmail,
        role: selectedRole,
        roleBadge: roleObj.badge,
        authProvider: 'google',
        avatarInitials: roleObj.userName
          .split(' ')
          .map((n) => n[0])
          .slice(0, 2)
          .join(''),
      };
      onShowToast?.(`Signed in with Google as ${selectedRole}`, 'success');
      onLogin(user);
    }, 400);
  };

  const handleResetSubmit = (e) => {
    e.preventDefault();
    if (!resetEmail.trim()) {
      onShowToast?.('Please enter your email to receive recovery instructions.', 'error');
      return;
    }
    onShowToast?.(`Encrypted reset link sent to ${resetEmail}`, 'info');
    setShowForgotPassword(false);
    setResetEmail('');
  };

  return (
    <div className="min-h-screen min-h-[100dvh] w-full bg-[#0A0E1A] text-slate-100 flex flex-col justify-between relative overflow-x-hidden selection:bg-teal-500 selection:text-white">
      {/* Ambient background glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-gradient-to-b from-blue-600/15 via-teal-500/10 to-transparent blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top minimal header bar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-5 flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-teal-400 flex items-center justify-center shadow-lg shadow-teal-500/20 flex-shrink-0">
            <i className="fa-solid fa-heart-pulse text-white text-base" />
          </div>
          <div>
            <span className="font-bold text-white text-base tracking-tight leading-tight block">
              Nevrossa
            </span>
            <span className="text-[10px] text-teal-400 font-semibold uppercase tracking-wider block">
              Clinical Suite AI
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-800 text-[11px] text-slate-400 font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            HIPAA 45 CFR § 164.312
          </span>
          <button
            onClick={onDemoLogin}
            type="button"
            className="text-xs font-semibold text-teal-300 hover:text-white bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 px-3 py-1.5 rounded-lg transition-all focus:outline-none focus:ring-2 focus:ring-teal-400"
          >
            Demo Access &rarr;
          </button>
        </div>
      </header>

      {/* Main Centered Login Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10 relative z-10">
        <div className="w-full max-w-md sm:max-w-lg bg-[#0F172A]/90 backdrop-blur-xl border border-slate-800/90 rounded-3xl p-6 sm:p-9 shadow-2xl shadow-black/60 relative">
          {/* Brand Header */}
          <div className="text-center mb-6">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-blue-500 to-teal-400 flex items-center justify-center shadow-xl shadow-teal-500/25 mb-3.5">
              <i className="fa-solid fa-heart-pulse text-white text-2xl" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight font-serif">
              Nevrossa
            </h1>
            <p className="text-sm text-teal-400 font-medium mt-1">
              Medical intelligence, financially aware.
            </p>
            <p className="text-xs text-slate-400 mt-0.5">
              Practice Management &amp; Revenue Cycle Management
            </p>
          </div>

          {/* Quick Demo Mode Banner / Button */}
          <div className="mb-6 p-3 rounded-2xl bg-gradient-to-r from-teal-500/15 via-blue-500/10 to-teal-500/10 border border-teal-500/30">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <div className="text-center sm:text-left">
                <p className="text-xs font-bold text-white flex items-center justify-center sm:justify-start gap-1.5">
                  <i className="fa-solid fa-bolt text-teal-400 text-xs" />
                  <span>Faculty &amp; Evaluator Instant Access</span>
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Skip login to explore live telemetry, ECG, and billing claims.
                </p>
              </div>
              <button
                type="button"
                onClick={onDemoLogin}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-teal-500 to-blue-600 hover:from-teal-400 hover:to-blue-500 text-white font-bold text-xs tracking-wide shadow-md shadow-teal-500/25 transition-all flex items-center justify-center gap-1.5 flex-shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400 focus:ring-offset-2 focus:ring-offset-slate-900 active:scale-95"
              >
                <i className="fa-solid fa-play text-[11px]" />
                <span>Try Demo Mode</span>
              </button>
            </div>
          </div>

          {/* Role Selector */}
          <div className="mb-5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              Select Your Clinical Role
            </label>
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              {ROLES.map((r) => {
                const isSelected = selectedRole === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleRoleSelect(r.id)}
                    className={`min-h-[52px] p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400 ${
                      isSelected
                        ? 'border-teal-400 bg-teal-500/15 text-white ring-1 ring-teal-400 shadow-md shadow-teal-500/10'
                        : 'border-slate-800 bg-slate-900/60 hover:bg-slate-805 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <i className={`fa-solid ${r.icon} text-xs ${isSelected ? 'text-teal-400' : 'text-slate-400'}`} />
                      {isSelected && (
                        <i className="fa-solid fa-circle-check text-[10px] text-teal-400" />
                      )}
                    </div>
                    <div>
                      <p className={`text-xs font-bold leading-tight ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                        {r.label}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate mt-0.5">
                        {r.badge}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Continue with Google Button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-3 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400 focus:ring-offset-2 focus:ring-offset-slate-900 active:scale-[0.98]"
          >
            {/* Google SVG Logo */}
            <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Continue with Google as {selectedRole}</span>
          </button>

          {/* Divider */}
          <div className="flex items-center my-4">
            <div className="flex-1 border-t border-slate-800" />
            <span className="px-3 text-[11px] text-slate-500 uppercase tracking-wider font-mono">
              or clinical credentials
            </span>
            <div className="flex-1 border-t border-slate-800" />
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="clinical-email"
                className="block text-xs font-semibold text-slate-300 mb-1"
              >
                Clinical Email / Provider ID
              </label>
              <div className="relative">
                <i className="fa-regular fa-envelope absolute left-3.5 top-3.5 text-slate-500 text-xs" />
                <input
                  id="clinical-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@institution.health"
                  required
                  className="w-full min-h-[44px] pl-10 pr-3 py-2 bg-slate-950/70 border border-slate-700/80 rounded-xl text-white placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/30 transition-all font-sans"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="clinical-password"
                  className="block text-xs font-semibold text-slate-300"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(true)}
                  className="text-xs text-teal-400 hover:text-teal-300 transition-colors cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <i className="fa-solid fa-lock absolute left-3.5 top-3.5 text-slate-500 text-xs" />
                <input
                  id="clinical-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  className="w-full min-h-[44px] pl-10 pr-10 py-2 bg-slate-950/70 border border-slate-700/80 rounded-xl text-white placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/30 transition-all font-sans"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-slate-500 hover:text-slate-300 p-1 text-xs cursor-pointer focus:outline-none"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded bg-slate-950 border-slate-700 text-teal-500 focus:ring-teal-400 focus:ring-offset-slate-900"
                />
                <span>Remember on this terminal</span>
              </label>
              <span className="text-[11px] text-slate-400 font-mono">2FA Active</span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-blue-600 via-teal-600 to-teal-500 hover:from-blue-500 hover:to-teal-400 text-white font-bold text-xs sm:text-sm shadow-lg shadow-teal-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400 focus:ring-offset-2 focus:ring-offset-slate-900 active:scale-[0.98] disabled:opacity-70 mt-2"
            >
              {isLoading ? (
                <>
                  <i className="fa-solid fa-circle-notch fa-spin text-sm" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <i className="fa-solid fa-shield-halved text-xs" />
                  <span>Sign In as {selectedRole}</span>
                </>
              )}
            </button>
          </form>

          {/* Card Footer Security note */}
          <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span className="flex items-center gap-1.5 text-teal-400">
              <i className="fa-solid fa-lock text-[10px]" />
              AES-256 Encrypted
            </span>
            <span>v4.8 Enterprise</span>
          </div>
        </div>
      </main>

      {/* Clean Footer with only disclaimer text */}
      <footer className="w-full border-t border-slate-800/80 bg-slate-950/60 py-4 px-4 sm:px-8 text-center text-xs text-slate-400 relative z-10">
        <p className="max-w-3xl mx-auto flex items-center justify-center gap-2">
          <i className="fa-solid fa-shield-halved text-teal-500 text-xs flex-shrink-0" />
          <span>
            <strong>Nevrossa Health AI Suite:</strong> Healthcare Practice Management &amp; Revenue Cycle Management (RCM) platform. Real-time telemetry, SOAP EHR synthesis, and deterministic billing. Not a substitute for licensed medical judgment.
          </span>
        </p>
      </footer>

      {/* Forgot Password Modal */}
      {showForgotPassword && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0F172A] border border-slate-800 rounded-2xl max-w-sm w-full p-6 shadow-2xl relative">
            <h3 className="text-base font-bold text-white mb-1.5 flex items-center gap-2">
              <i className="fa-solid fa-key text-teal-400 text-sm" />
              <span>Reset Account Access</span>
            </h3>
            <p className="text-xs text-slate-400 mb-4 leading-relaxed">
              Enter your clinical email address. An encrypted one-time verification token will be dispatched.
            </p>
            <form onSubmit={handleResetSubmit} className="space-y-3">
              <input
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="name@institution.health"
                required
                className="w-full min-h-[44px] px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-xs sm:text-sm focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/30 font-sans"
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(false)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-900 font-bold text-xs"
                >
                  Send Reset Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
