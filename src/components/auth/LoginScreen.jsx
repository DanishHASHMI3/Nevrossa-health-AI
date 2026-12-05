import React, { useState } from 'react';
import AuthLayout from './AuthLayout.jsx';

export default function LoginScreen({ onLogin, onShowSignup, onShowReset, onShowPrivacy, onShowTerms }) {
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
    const result = await onLogin({ email: email.trim(), password, remember: rememberMe });
    setIsLoading(false);

    if (!result?.ok) {
      setError(result?.error || 'Sign-in failed. Please try again.');
    }
  };

  return (
    <AuthLayout onShowPrivacy={onShowPrivacy} onShowTerms={onShowTerms}>
      <div className="auth-card auth-card--login">
        <div className="auth-head">
          <div className="auth-logo" aria-hidden="true">
            <i className="fa-solid fa-heart-pulse" />
          </div>
          <h1 className="auth-title">Welcome back</h1>
          <p className="auth-subtitle">Sign in to your Nevrossa workspace</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          <div>
            <label htmlFor="login-email" className="auth-label">
              Email
            </label>
            <div className="auth-input-wrap">
              <i className="fa-regular fa-envelope auth-input-icon" aria-hidden="true" />
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@practice.com"
                autoComplete="username"
                aria-invalid={Boolean(error) && !email.trim()}
                className="auth-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="auth-label">
              Password
            </label>
            <div className="auth-input-wrap">
              <i className="fa-solid fa-lock auth-input-icon" aria-hidden="true" />
              <input
                id="login-password"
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
              <span>Remember me</span>
            </label>
            <button type="button" onClick={onShowReset} className="auth-link">
              Forgot password?
            </button>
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
                <span>Signing in…</span>
              </>
            ) : (
              <>
                <i className="fa-solid fa-shield-halved" aria-hidden="true" />
                <span>Sign In</span>
              </>
            )}
          </button>
        </form>

        <div className="auth-switch">
          <span>New to Nevrossa?</span>
          <button type="button" onClick={onShowSignup} className="auth-switch__btn">
            Start your free trial
          </button>
        </div>
      </div>
    </AuthLayout>
  );
}
