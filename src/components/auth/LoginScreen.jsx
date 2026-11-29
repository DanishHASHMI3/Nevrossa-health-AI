import React, { useState } from 'react';

const DEMO_ROLES = [
  {
    id: 'Doctor',
    label: 'Doctor',
    description: 'Clinical records & triage',
    icon: 'fa-user-doctor',
  },
  {
    id: 'Billing Staff',
    label: 'Billing',
    description: 'Claims & prior auth',
    icon: 'fa-file-invoice-dollar',
  },
  {
    id: 'Patient',
    label: 'Patient',
    description: 'Vitals & cost estimates',
    icon: 'fa-hospital-user',
  },
];

export default function LoginScreen({ onLogin, onDemoLogin, onShowToast, onShowSignup }) {
  const [role, setRole] = useState('Doctor');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;

    if (!email.trim()) {
      setError('Please enter your email.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setError('');
    setIsLoading(true);
    const result = await onLogin({ email: email.trim(), password, remember: rememberMe, role });
    setIsLoading(false);

    if (!result?.ok) {
      setError(result?.error || 'Sign-in failed. Please try again.');
    }
  };

  const handleDemoClick = async () => {
    if (isLoading) return;
    setError('');
    setIsLoading(true);
    const result = await onDemoLogin({ role });
    setIsLoading(false);

    if (!result?.ok) {
      const message = result?.error || 'Demo mode is unavailable.';
      setError(message);
      onShowToast?.(message, 'error');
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

      {/* Main Centered Login Card */}
      <main className="auth-main">
        <div className="auth-card">
          {/* Brand Header */}
          <div className="auth-head">
            <div className="auth-logo" aria-hidden="true">
              <i className="fa-solid fa-heart-pulse" />
            </div>
            <h1 className="auth-title">Sign in</h1>
            <p className="auth-subtitle">
              Practice Management &amp; Revenue Cycle Management
            </p>
          </div>

          {/* Demo notice */}
          <div className="auth-notice">
            <div>
              <p className="auth-notice__title">
                <i className="fa-solid fa-circle-info text-amber-400" aria-hidden="true" />
                <span>Demo · sample data only</span>
              </p>
              <p className="auth-notice__text">Do not enter real patient information.</p>
            </div>
            <button
              type="button"
              onClick={handleDemoClick}
              disabled={isLoading}
              className="auth-notice__btn"
            >
              <i className="fa-solid fa-play text-[10px]" aria-hidden="true" />
              <span>Try Demo Mode</span>
            </button>
          </div>

          {/* Role selector */}
          <fieldset className="auth-fieldset">
            <legend className="auth-legend">Select Role</legend>
            <div className="auth-roles">
              {DEMO_ROLES.map((r) => {
                const isSelected = role === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRole(r.id)}
                    aria-pressed={isSelected}
                    className="auth-role"
                  >
                    <i
                      className={`fa-solid ${r.icon} auth-role__icon`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="auth-role__label">{r.label}</span>
                      <span className="auth-role__desc">{r.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="auth-roles__hint">
              Roles are demo personas; access is granted by your server account.
            </p>
          </fieldset>

          {/* Form */}
          <form onSubmit={handleSubmit} className="auth-form" noValidate onFocus={handleFieldFocus}>
            <div>
              <label htmlFor="clinical-email" className="auth-label">
                Email
              </label>
              <div className="auth-input-wrap">
                <i
                  className="fa-regular fa-envelope auth-input-icon"
                  aria-hidden="true"
                />
                <input
                  id="clinical-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@institution.health"
                  autoComplete="username"
                  aria-invalid={Boolean(error) && !email.trim()}
                  className="auth-input"
                />
              </div>
            </div>

            <div>
              <label htmlFor="clinical-password" className="auth-label">
                Password
              </label>
              <div className="auth-input-wrap">
                <i
                  className="fa-solid fa-lock auth-input-icon"
                  aria-hidden="true"
                />
                <input
                  id="clinical-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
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

            <div className="auth-form__row">
              <label htmlFor="remember-me" className="auth-check">
                <input
                  id="remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember on this device</span>
              </label>
              <span className="auth-env">Demo environment</span>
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
                  <span>Verifying credentials…</span>
                </>
              ) : (
                <>
                  <i className="fa-solid fa-shield-halved" aria-hidden="true" />
                  <span>Sign In as {role}</span>
                </>
              )}
            </button>
          </form>

          <p className="auth-hint">
            Demo account: <code>clinician@nevrossa.demo</code> / <code>nevrossa-demo-2026</code>
            {' '}— or use Try Demo Mode.
          </p>

          <p className="auth-hint">
            Admin demo: <code>admin@nevrossa.demo</code> / <code>nevrossa-demo-2026</code> — opens
            the admin panel from the sidebar.
          </p>

          <div className="auth-switch">
            <span>New to Nevrossa?</span>
            <button type="button" onClick={onShowSignup} className="auth-switch__btn">
              Create an account
            </button>
          </div>

          {/* Card Footer */}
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
