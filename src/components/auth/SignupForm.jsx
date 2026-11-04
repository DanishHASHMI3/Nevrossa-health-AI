import React, { useState } from 'react';

export default function SignupForm({ onSignupSuccess, onSwitchToLogin, onShowToast }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Patient');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreedToHipaa, setAgreedToHipaa] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  // Simple password strength calculation
  const getPasswordStrength = (pass) => {
    if (!pass) return { score: 0, label: 'None', color: 'bg-slate-700' };
    let score = 0;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 1) return { score: 25, label: 'Weak', color: 'bg-red-500' };
    if (score === 2) return { score: 50, label: 'Moderate', color: 'bg-amber-500' };
    if (score === 3) return { score: 75, label: 'Strong', color: 'bg-teal-400' };
    return { score: 100, label: 'Clinical Grade', color: 'bg-emerald-400' };
  };

  const strength = getPasswordStrength(password);
  const passwordsMatch = password && confirmPassword && password === confirmPassword;
  const passwordsMismatch = confirmPassword && password !== confirmPassword;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) {
      onShowToast?.('Please enter your legal name or clinician title', 'error');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      onShowToast?.('Please enter a valid email address', 'error');
      return;
    }
    if (password.length < 8) {
      onShowToast?.('Password must contain at least 8 characters for HIPAA compliance', 'error');
      return;
    }
    if (password !== confirmPassword) {
      onShowToast?.('Password and confirmation do not match', 'error');
      return;
    }
    if (!agreedToHipaa) {
      onShowToast?.('Please accept the HIPAA BAA & Terms of Clinical Service', 'error');
      return;
    }

    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      onShowToast?.(`Account initialized for ${name} (${role})! Logging in...`, 'success');
      onSignupSuccess?.({
        name: name.trim(),
        email: email.trim(),
        role,
      });
    }, 800);
  };

  return (
    <div className="w-full">
      {/* Header Badge */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>Clinical Onboarding</span>
            <span className="badge bg-teal-500/10 text-teal-300 border border-teal-500/30 text-[10px]">
              HIPAA Ready
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Initialize your encrypted biometric &amp; clinical dossier.
          </p>
        </div>
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500/20 to-blue-500/20 border border-teal-500/30 flex items-center justify-center text-teal-400">
          <i className="fa-solid fa-user-plus text-base" />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* Full Name & Professional Role Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
              Full Legal Name
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <i className="fa-regular fa-user text-xs" />
              </div>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. Alex Morgan, MD"
                className="w-full pl-9 pr-3 py-2 bg-slate-950/70 border border-slate-700/80 rounded-xl text-white placeholder-slate-500 text-xs focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-500/30 transition-all font-sans"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
              Professional Role
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <i className="fa-solid fa-stethoscope text-xs" />
              </div>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-slate-950/70 border border-slate-700/80 rounded-xl text-white text-xs focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-500/30 transition-all appearance-none cursor-pointer"
              >
                <option value="Clinician">Clinician (MD / DO / PA)</option>
                <option value="Patient">Patient / Athlete</option>
                <option value="Administrator">Clinical Administrator</option>
                <option value="Sports Scientist">Biomechanics / Sports Scientist</option>
                <option value="Safety Evaluator">Gen-AI Safety Evaluator</option>
              </select>
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400 text-xs">
                <i className="fa-solid fa-chevron-down text-[10px]" />
              </div>
            </div>
          </div>
        </div>

        {/* Email Input */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
            Clinical Email Address
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <i className="fa-regular fa-envelope text-xs" />
            </div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="clinician@hospital.org or patient@domain.com"
              className="w-full pl-10 pr-4 py-2 bg-slate-950/70 border border-slate-700/80 rounded-xl text-white placeholder-slate-500 text-xs focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-500/30 transition-all font-sans"
              required
            />
          </div>
        </div>

        {/* Password & Confirm Password Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Password
              </label>
              {password && (
                <span className="text-[10px] font-mono text-slate-400">
                  {strength.label}
                </span>
              )}
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <i className="fa-solid fa-lock text-xs" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars, 1 digit"
                className="w-full pl-9 pr-9 py-2 bg-slate-950/70 border border-slate-700/80 rounded-xl text-white placeholder-slate-500 text-xs focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-500/30 transition-all font-sans"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-200"
              >
                <i className={`fa-regular ${showPassword ? 'fa-eye-slash' : 'fa-eye'} text-xs`} />
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Confirm Password
              </label>
              {passwordsMatch && (
                <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                  <i className="fa-solid fa-check text-[9px]" /> Matched
                </span>
              )}
              {passwordsMismatch && (
                <span className="text-[10px] font-bold text-red-400 flex items-center gap-1">
                  <i className="fa-solid fa-xmark text-[9px]" /> Mismatch
                </span>
              )}
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <i className="fa-solid fa-shield text-xs" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className={`w-full pl-9 pr-3 py-2 bg-slate-950/70 border rounded-xl text-white placeholder-slate-500 text-xs focus:outline-none transition-all font-sans ${
                  passwordsMismatch
                    ? 'border-red-500/80 focus:border-red-400 focus:ring-2 focus:ring-red-500/30'
                    : 'border-slate-700/80 focus:border-teal-400 focus:ring-2 focus:ring-teal-500/30'
                }`}
                required
              />
            </div>
          </div>
        </div>

        {/* Strength Meter Bar */}
        {password && (
          <div className="space-y-1 pt-0.5">
            <div className="w-full bg-slate-800 rounded-full h-1 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${strength.color}`}
                style={{ width: `${strength.score}%` }}
              />
            </div>
          </div>
        )}

        {/* HIPAA Agreement Checkbox */}
        <div className="pt-1">
          <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={agreedToHipaa}
              onChange={(e) => setAgreedToHipaa(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-950 text-teal-500 focus:ring-teal-400 focus:ring-offset-slate-900 cursor-pointer accent-[#00A3A3]"
            />
            <span className="leading-tight text-[11.5px] text-slate-400">
              I certify adherence to{' '}
              <strong className="text-slate-200">HIPAA 45 CFR § 164.312</strong> security safeguards, BAA governance, and acknowledge that Nevrossa Health AI is an academic clinical intelligence platform.
            </span>
          </label>
        </div>

        {/* Action Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-teal-500 via-teal-400 to-blue-600 hover:from-teal-400 hover:to-blue-500 text-white font-bold text-sm tracking-wide shadow-lg shadow-teal-500/20 hover:shadow-teal-500/30 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <>
              <i className="fa-solid fa-circle-notch fa-spin text-sm" />
              <span>Provisioning Encrypted Workspace...</span>
            </>
          ) : (
            <>
              <i className="fa-solid fa-user-check text-sm" />
              <span>Initialize Account</span>
            </>
          )}
        </button>

        {/* Switch to Sign In */}
        <div className="pt-2.5 border-t border-slate-800 text-center text-xs text-slate-400">
          <span>Already registered in the clinical registry? </span>
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="font-bold text-teal-400 hover:text-teal-300 transition hover:underline"
          >
            Access Portal (Sign In)
          </button>
        </div>
      </form>
    </div>
  );
}
