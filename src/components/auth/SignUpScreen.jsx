import React, { useState } from 'react';

const SIGNUP_ROLES = [
  { id: 'Doctor', label: 'Doctor', description: 'Clinical records & triage', icon: 'fa-user-doctor' },
  {
    id: 'Billing Staff',
    label: 'Billing',
    description: 'Claims & prior auth',
    icon: 'fa-file-invoice-dollar',
  },
  { id: 'Patient', label: 'Patient', description: 'Vitals & cost estimates', icon: 'fa-hospital-user' },
];

export default function SignUpScreen({ onSignup, onShowLogin }) {
  const [role, setRole] = useState('Doctor');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;

    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and confirmation do not match.');
      return;
    }
    if (!acknowledged) {
      setError('Please acknowledge the demo data notice.');
      return;
    }

    setError('');
    setIsLoading(true);
    const result = await onSignup({ name: name.trim(), email: email.trim(), password, role });
    setIsLoading(false);

    if (!result?.ok) {
      setError(result?.error || 'Could not create the account. Please try again.');
    }
  };

  // On phones the on-screen keyboard covers the lower half of the viewport:
  // pull the focused field into view once the keyboard has animated in.
  const handleFieldFocus = (e) => {
    const field = e.target;
    if (!field || typeof field.scrollIntoView !== 'function') return;
    if (typeof window === 'undefined' || window.innerWidth > 640) return;
    window.setTimeout(() => field.scrollIntoView({ block: 'center', behavior: 'smooth' }), 260);
  };

  return (
    <div className="auth-shell selection:bg-teal-500 selection:text-white">
      {/* Ambient background glows */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] max-w-full h-[350px] bg-gradient-to-b from-blue-600/15 via-teal-500/10 to-transparent blur-3xl pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute -bottom-24 -right-24 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      {/* Top minimal header bar */}
      <header className="auth-header">
        <div className="auth-brand">
          <div className="auth-brand__mark" aria-hidden="true">
            <i className="fa-solid fa-heart-pulse text-white" />
          </div>
          <div className="min-w-0">
            <span className="auth-brand__name">Nevrossa</span>
            <span className="auth-brand__tag">Clinical Suite AI</span>
          </div>
        </div>

        <span className="auth-badge">
          <span className="auth-badge__dot" aria-hidden="true" />
          <span className="auth-badge__full">Demo · sample data only</span>
          <span className="auth-badge__short">Demo</span>
        </span>
      </header>

      {/* Main Centered Sign-up Card */}
      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-head">
            <div className="auth-logo" aria-hidden="true">
              <i className="fa-solid fa-user-plus" />
            </div>
            <h1 className="auth-title">Create account</h1>
            <p className="auth-subtitle">Practice Management &amp; Revenue Cycle Management</p>
          </div>

          {/* Role selector */}
          <fieldset className="auth-fieldset">
            <legend className="auth-legend">Select Role</legend>
            <div className="auth-roles">
              {SIGNUP_ROLES.map((r) => {
                const isSelected = role === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRole(r.id)}
                    aria-pressed={isSelected}
                    className="auth-role"
                  >
                    <i className={`fa-solid ${r.icon} auth-role__icon`} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="auth-role__label">{r.label}</span>
                      <span className="auth-role__desc">{r.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <form onSubmit={handleSubmit} className="auth-form" noValidate onFocus={handleFieldFocus}>
            <div>
              <label htmlFor="signup-name" className="auth-label">
                Full name
              </label>
              <div className="auth-input-wrap">
                <i className="fa-regular fa-user auth-input-icon" aria-hidden="true" />
                <input
                  id="signup-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. Alex Morgan"
                  autoComplete="name"
                  className="auth-input"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-email" className="auth-label">
                Email
              </label>
              <div className="auth-input-wrap">
                <i className="fa-regular fa-envelope auth-input-icon" aria-hidden="true" />
                <input
                  id="signup-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@institution.health"
                  autoComplete="username"
                  className="auth-input"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-password" className="auth-label">
                Password
              </label>
              <div className="auth-input-wrap">
                <i className="fa-solid fa-lock auth-input-icon" aria-hidden="true" />
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  className="auth-input auth-input--password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="auth-input__toggle"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  <i
                    className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'} text-xs`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="signup-confirm" className="auth-label">
                Confirm password
              </label>
              <div className="auth-input-wrap">
                <i className="fa-solid fa-lock auth-input-icon" aria-hidden="true" />
                <input
                  id="signup-confirm"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  className="auth-input"
                />
              </div>
            </div>

            <div className="auth-form__row">
              <label htmlFor="signup-ack" className="auth-check">
                <input
                  id="signup-ack"
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                />
                <span>I understand this demo holds sample data only.</span>
              </label>
            </div>

            {error && (
              <div role="alert" className="auth-error">
                <i
                  className="fa-solid fa-circle-exclamation mt-0.5 text-rose-400"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={isLoading} className="auth-submit">
              {isLoading ? (
                <>
                  <i className="fa-solid fa-circle-notch fa-spin text-sm" aria-hidden="true" />
                  <span>Creating account…</span>
                </>
              ) : (
                <>
                  <i className="fa-solid fa-user-plus" aria-hidden="true" />
                  <span>Create {role} account</span>
                </>
              )}
            </button>
          </form>

          <div className="auth-switch">
            <span>Already registered?</span>
            <button type="button" onClick={onShowLogin} className="auth-switch__btn">
              Sign in
            </button>
          </div>

          <div className="auth-card-footer">
            <span className="auth-card-footer__note">
              <i className="fa-solid fa-circle-info text-[10px]" aria-hidden="true" />
              Sample data only
            </span>
            <span>v4.8</span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="auth-footer">
        <p>
          <i className="fa-solid fa-circle-info text-xs" aria-hidden="true" />
          <span>
            <strong>Nevrossa Health AI Suite — Demo:</strong> sample data only. Do not enter real
            patient information. Not a substitute for licensed medical judgment.
          </span>
        </p>
      </footer>
    </div>
  );
}
