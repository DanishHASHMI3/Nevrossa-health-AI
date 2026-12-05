import React from 'react';

/** Brand bar shared by every auth screen. */
export function AuthHeader() {
  return (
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
        <span className="auth-badge__full">Trial workspace</span>
        <span className="auth-badge__short">Trial</span>
      </span>
    </header>
  );
}

/** Sample-data notice plus the Privacy and Terms links. */
export function AuthFooter({ onShowPrivacy, onShowTerms }) {
  return (
    <footer className="auth-footer">
      <p className="auth-footer__note">
        <i className="fa-solid fa-circle-info" aria-hidden="true" />
        <span>Sample data only. Do not enter real patient information.</span>
      </p>
      <nav className="auth-footer__links" aria-label="Legal">
        <button type="button" onClick={onShowPrivacy}>
          Privacy
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={onShowTerms}>
          Terms
        </button>
      </nav>
    </footer>
  );
}

export default function AuthLayout({ children, onShowPrivacy, onShowTerms }) {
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

      <AuthHeader />

      <main className="auth-main">{children}</main>

      <AuthFooter onShowPrivacy={onShowPrivacy} onShowTerms={onShowTerms} />
    </div>
  );
}
