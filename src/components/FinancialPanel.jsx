import React from 'react';

export default function FinancialPanel({ financial, meta }) {
  if (!financial) return null;

  const modelDisplayName =
    meta?.modelId === 'gemini-3-pro' ? 'Gemini 3 Pro' : 'Gemini 3.8 Flash';
  const totalTokens = (meta?.promptTokens || 0) + (meta?.completionTokens || 0);

  return (
    <div className="glass-card fade-in-up">
      {/* Header */}
      <div className="card-header-row">
        <h3 className="card-title">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ color: '#7dd3c0' }}
          >
            <rect x="2" y="5" width="20" height="14" rx="2" />
            <line x1="2" y1="10" x2="22" y2="10" />
          </svg>
          Financial & Billing Breakdown
        </h3>
        <span
          style={{
            fontSize: '0.74rem',
            fontFamily: 'var(--font-mono)',
            color: '#7dd3c0',
            background: 'rgba(125, 211, 192, 0.1)',
            padding: '3px 8px',
            borderRadius: '4px',
            border: '1px solid rgba(125, 211, 192, 0.25)',
          }}
        >
          Deterministic Rule Engine
        </span>
      </div>

      {/* Big Serif Cost Hero Box with mint glow */}
      <div className="cost-hero-box">
        <div className="cost-hero-label">Estimated Patient Out-of-Pocket</div>
        <div className="cost-hero-amount">
          ${financial.outOfPocketLow.toLocaleString()} – ${financial.outOfPocketHigh.toLocaleString()}
        </div>
        <div className="cost-hero-sub">
          Total facility pre-insurance charge: ${financial.costLow.toLocaleString()} – ${financial.costHigh.toLocaleString()}
        </div>
      </div>

      {/* Breakdown Table */}
      <div className="section-block">
        <span className="section-label">Benefit & Encounter Ledger</span>
        <table className="fin-table">
          <tbody>
            <tr>
              <td className="fin-td-label">Encounter Classification</td>
              <td className="fin-td-val">{financial.visitType}</td>
            </tr>
            <tr>
              <td className="fin-td-label">Standard Facility Fee Range</td>
              <td className="fin-td-val">
                ${financial.costLow} – ${financial.costHigh}
              </td>
            </tr>
            <tr>
              <td className="fin-td-label">Contracted Plan Coverage</td>
              <td className="fin-td-val fin-highlight">
                {financial.insuranceCoversPercent}%
              </td>
            </tr>
            <tr>
              <td className="fin-td-label">Estimated Co-Insurance / Self-Pay</td>
              <td className="fin-td-val fin-highlight">
                ${financial.outOfPocketLow} – ${financial.outOfPocketHigh}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Plain English Coverage Explanation */}
      <div className="section-block">
        <span className="section-label">Plain-English Adjudication Notes</span>
        <div className="explanation-card">
          {financial.coverageExplanation}
        </div>
      </div>

      {/* Billing Codes (CPT) */}
      {financial.billingCodes && financial.billingCodes.length > 0 && (
        <div className="section-block billing-codes-card">
          <span className="section-label">Anticipated Encounter Billing Codes (CPT/REV)</span>
          <div className="billing-chips">
            {financial.billingCodes.map((item, idx) => (
              <div key={idx} className="billing-chip-item">
                <span className="billing-code-badge">{item.code}</span>
                <span className="billing-code-desc">{item.description}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Financial Disclaimer */}
      <p className="fin-disclaimer-text">
        {financial.financialDisclaimer}
      </p>

      {/* Mandatory Evaluation Evidence: Meta Strip */}
      {meta && (
        <div className="meta-strip">
          <div className="meta-pill">
            <span>Model:</span> {modelDisplayName}
          </div>
          <span className="meta-dot">·</span>
          <div className="meta-pill">
            <span>Prompt:</span> {meta.promptVersion || 'v2'}
          </div>
          <span className="meta-dot">·</span>
          <div className="meta-pill">
            <span>Latency:</span> {(meta.latencyMs || 0).toLocaleString()} ms
          </div>
          <span className="meta-dot">·</span>
          <div className="meta-pill">
            <span>Tokens:</span> {totalTokens.toLocaleString()}
          </div>
          <span className="meta-dot">·</span>
          <div className="meta-pill">
            <span>Cost:</span> ~${(meta.estimatedCostUsd || 0).toFixed(4)}
          </div>
        </div>
      )}
    </div>
  );
}
