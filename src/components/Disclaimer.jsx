import React from 'react';

export default function Disclaimer() {
  return (
    <footer className="footer-wrapper">
      <div className="footer-disclaimer-box">
        <svg
          className="disclaimer-icon"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>

        <div>
          <p className="disclaimer-text">
            <strong>CLINICAL & FINANCIAL DISCLAIMER:</strong> Nevrossa is not a substitute for professional medical advice, diagnosis, or treatment. Cost estimates are illustrative only — actual costs vary by provider, region, and plan. If you are in an emergency, call your local emergency number (such as 911) immediately.
          </p>
        </div>
      </div>

      <div className="footer-credits-row">
        <span>Nevrossa Health AI · University Generative AI Evaluation Capstone Deliverable</span>
        <span>Evaluation Framework: Prompt Versioning (V1/V2) · Red-Flag Safety Suite · Cost/Latency Tracking</span>
      </div>
    </footer>
  );
}
