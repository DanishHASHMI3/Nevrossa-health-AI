import React, { useState } from 'react';
import AuthLayout from './AuthLayout.jsx';

const SIGNUP_ROLES = [
  { id: 'Doctor', label: 'Doctor', description: 'Clinical records & triage', icon: 'fa-user-doctor' },
  {
    id: 'Billing Staff',
    label: 'Billing staff',
    description: 'Claims & prior auth',
    icon: 'fa-file-invoice-dollar',
  },
  {
    id: 'Practice Admin',
    label: 'Practice admin',
    description: 'Practice-wide oversight',
    icon: 'fa-user-tie',
  },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 10;

const STRENGTH_LABELS = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];

/** Score 0–4: length, mixed case, a digit and a symbol each add a point. */
function passwordScore(password) {
  if (!password) return 0;
  let score = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(score, 4);
}

export default function SignUpScreen({ onSignup, onShowLogin, onShowPrivacy, onShowTerms }) {
  const [role, setRole] = useState('Doctor');
  const [name, setName] = useState('');
  const [practiceName, setPracticeName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');

  const score = passwordScore(password);

  const validate = () => {
    const next = {};
    if (!name.trim()) next.name = 'Enter your full name.';
    if (!practiceName.trim()) next.practiceName = 'Enter your practice name.';
    if (!EMAIL_RE.test(email.trim())) next.email = 'Enter a valid work email address.';
    if (password.length < MIN_PASSWORD_LENGTH) {
      next.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    if (!confirmPassword) {
      next.confirmPassword = 'Confirm your password.';
    } else if (password !== confirmPassword) {
      next.confirmPassword = 'Passwords do not match.';
    }
    if (!termsAccepted) next.terms = 'Accept the Terms to continue.';
    return next;
  };

  const clearError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (formError) setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError('Please fix the highlighted fields.');
      return;
    }

    setFormError('');
    setIsLoading(true);
    const result = await onSignup({
      name: name.trim(),
      practiceName: practiceName.trim(),
      email: email.trim(),
      password,
      confirmPassword,
      role,
      termsAccepted,
    });
    setIsLoading(false);

    if (!result?.ok) {
      const message = result?.error || 'Could not create the account. Please try again.';
      setFormError(message);
      if (/email/i.test(message)) setErrors((prev) => ({ ...prev, email: message }));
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
    <AuthLayout onShowPrivacy={onShowPrivacy} onShowTerms={onShowTerms}>
      <div className="auth-card auth-card--signup">
        <div className="auth-head">
          <div className="auth-logo" aria-hidden="true">
            <i className="fa-solid fa-heart-pulse" />
          </div>
          <h1 className="auth-title">Start your free trial</h1>
          <p className="auth-subtitle">Set up your practice workspace in a minute</p>
        </div>

        <fieldset className="auth-fieldset">
          <legend className="auth-legend">Your role</legend>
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
          <div className="auth-grid">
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
                  onChange={(e) => {
                    setName(e.target.value);
                    clearError('name');
                  }}
                  placeholder="Dr. Alex Morgan"
                  autoComplete="name"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'signup-name-error' : undefined}
                  className={`auth-input ${errors.name ? 'auth-input--invalid' : ''}`}
                />
              </div>
              {errors.name && (
                <p id="signup-name-error" className="auth-field-error">
                  {errors.name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="signup-email" className="auth-label">
                Work email
              </label>
              <div className="auth-input-wrap">
                <i className="fa-regular fa-envelope auth-input-icon" aria-hidden="true" />
                <input
                  id="signup-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearError('email');
                  }}
                  placeholder="name@practice.com"
                  autoComplete="username"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'signup-email-error' : undefined}
                  className={`auth-input ${errors.email ? 'auth-input--invalid' : ''}`}
                />
              </div>
              {errors.email && (
                <p id="signup-email-error" className="auth-field-error">
                  {errors.email}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="signup-practice" className="auth-label">
              Practice name
            </label>
            <div className="auth-input-wrap">
              <i className="fa-solid fa-hospital auth-input-icon" aria-hidden="true" />
              <input
                id="signup-practice"
                type="text"
                value={practiceName}
                onChange={(e) => {
                  setPracticeName(e.target.value);
                  clearError('practiceName');
                }}
                placeholder="Northside Family Medicine"
                autoComplete="organization"
                aria-invalid={Boolean(errors.practiceName)}
                aria-describedby={errors.practiceName ? 'signup-practice-error' : undefined}
                className={`auth-input ${errors.practiceName ? 'auth-input--invalid' : ''}`}
              />
            </div>
            {errors.practiceName && (
              <p id="signup-practice-error" className="auth-field-error">
                {errors.practiceName}
              </p>
            )}
          </div>

          <div className="auth-grid">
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
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearError('password');
                    clearError('confirmPassword');
                  }}
                  placeholder={`${MIN_PASSWORD_LENGTH}+ characters`}
                  autoComplete="new-password"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby="signup-strength signup-password-error"
                  className={`auth-input auth-input--password ${
                    errors.password ? 'auth-input--invalid' : ''
                  }`}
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

              <div id="signup-strength" className="auth-strength" aria-live="polite">
                <span className={`auth-strength__bars auth-strength--${score}`} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </span>
                <span className="auth-strength__label">
                  {password ? STRENGTH_LABELS[score] : `Use ${MIN_PASSWORD_LENGTH}+ characters`}
                </span>
              </div>

              {errors.password && (
                <p id="signup-password-error" className="auth-field-error">
                  {errors.password}
                </p>
              )}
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
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearError('confirmPassword');
                  }}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={errors.confirmPassword ? 'signup-confirm-error' : undefined}
                  className={`auth-input ${errors.confirmPassword ? 'auth-input--invalid' : ''}`}
                />
              </div>
              {errors.confirmPassword && (
                <p id="signup-confirm-error" className="auth-field-error">
                  {errors.confirmPassword}
                </p>
              )}
            </div>
          </div>

          <div>
            <div className="auth-terms">
              <label htmlFor="signup-terms" className="auth-terms__check">
                <input
                  id="signup-terms"
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => {
                    setTermsAccepted(e.target.checked);
                    clearError('terms');
                  }}
                  aria-invalid={Boolean(errors.terms)}
                  aria-describedby={errors.terms ? 'signup-terms-error' : undefined}
                />
              </label>
              <p className="auth-terms__text">
                I accept the{' '}
                <button type="button" onClick={onShowTerms} className="auth-inline-link">
                  Terms
                </button>{' '}
                and understand this workspace holds sample data only.
              </p>
            </div>
            {errors.terms && (
              <p id="signup-terms-error" className="auth-field-error">
                {errors.terms}
              </p>
            )}
          </div>

          {formError && (
            <div role="alert" className="auth-error">
              <i
                className="fa-solid fa-circle-exclamation mt-0.5 text-rose-400"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          <button type="submit" disabled={isLoading} className="auth-submit">
            {isLoading ? (
              <>
                <i className="fa-solid fa-circle-notch fa-spin text-sm" aria-hidden="true" />
                <span>Creating workspace…</span>
              </>
            ) : (
              <>
                <i className="fa-solid fa-arrow-right-to-bracket" aria-hidden="true" />
                <span>Create trial workspace</span>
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
      </div>
    </AuthLayout>
  );
}
