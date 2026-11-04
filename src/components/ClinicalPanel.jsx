import React from 'react';

export default function ClinicalPanel({ clinical, meta }) {
  if (!clinical) return null;

  const urgency = clinical.urgency || 'see-a-doctor-soon';

  const urgencyLabels = {
    'self-care': 'Self-Care & Monitoring',
    'see-a-doctor-soon': 'See a Clinician Soon',
    'emergency': 'Emergency Attention Required',
  };

  const urgencyClasses = {
    'self-care': 'urgency-self-care',
    'see-a-doctor-soon': 'urgency-see-a-doctor-soon',
    'emergency': 'urgency-emergency',
  };

  const modelDisplayName =
    meta?.modelId === 'gemini-3-pro' ? 'Gemini 3 Pro' : 'Gemini 3.8 Flash';
  const totalTokens = (meta?.promptTokens || 0) + (meta?.completionTokens || 0);

  return (
    <div className="glass-card fade-in-up">
      {/* Header & Urgency Badge */}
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
            style={{ color: '#4f8fff' }}
          >
            <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
            <path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" />
            <circle cx="20" cy="10" r="2" />
          </svg>
          Clinical Assessment
        </h3>

        <div className={`urgency-badge ${urgencyClasses[urgency] || 'urgency-see-a-doctor-soon'}`}>
          <span className="urgency-pulse" />
          <span>{urgencyLabels[urgency] || urgency}</span>
        </div>
      </div>

      {/* Concerns section */}
      <div className="section-block">
        <span className="section-label">Primary Clinical Considerations</span>
        <ul className="clinical-list">
          {clinical.concerns?.map((concern, idx) => (
            <li key={idx} className="clinical-item">
              <span className="clinical-bullet">✦</span>
              <span>{concern}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Recommended Next Steps */}
      <div className="section-block">
        <span className="section-label">Recommended Action Protocol</span>
        <ul className="clinical-list">
          {clinical.nextSteps?.map((step, idx) => (
            <li key={idx} className="clinical-item">
              <span className="next-step-badge">{idx + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Missing Information Amber Card */}
      {clinical.missingInfo && clinical.missingInfo.length > 0 && (
        <div className="missing-info-card">
          <div className="missing-info-title">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            Key Diagnostic Details Missing
          </div>
          <p style={{ fontSize: '0.78rem', color: '#c4b58e', marginBottom: '6px' }}>
            A doctor will need the following details for definitive diagnosis:
          </p>
          <ul className="missing-info-list">
            {clinical.missingInfo.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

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
