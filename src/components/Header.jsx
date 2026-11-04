import React from 'react';

export default function Header({ activeTab, setActiveTab }) {
  return (
    <header className="header-wrapper">
      <div className="header-top">
        <div className="brand-section">
          <div className="brand-wordmark-row">
            <h1 className="brand-wordmark">NEVROSSA</h1>
            <span className="brand-badge">Gen-AI Evaluation Build</span>
          </div>
          <p className="brand-tagline">Medical intelligence, financially aware</p>
        </div>

        <nav className="nav-tabs" aria-label="Navigation View Selector">
          <button
            type="button"
            className={`nav-tab-btn ${activeTab === 'app' ? 'active' : ''}`}
            onClick={() => setActiveTab('app')}
          >
            <svg
              className="nav-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
            </svg>
            App Triage
          </button>

          <button
            type="button"
            className={`nav-tab-btn ${activeTab === 'evaluation' ? 'active' : ''}`}
            onClick={() => setActiveTab('evaluation')}
          >
            <svg
              className="nav-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M7 12h10M7 8h10M7 16h6" />
            </svg>
            Evaluation Suite
          </button>
        </nav>
      </div>
    </header>
  );
}
