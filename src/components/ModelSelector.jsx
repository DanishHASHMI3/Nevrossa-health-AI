import React from 'react';

export default function ModelSelector({ models = [], selectedModelId, onSelectModel }) {
  const defaultModels = [
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', tier: 'Fast · Low Latency', promptVersion: 'v2' },
    { id: 'gemini-3-pro', label: 'Gemini 3 Pro', tier: 'Quality · High Depth', promptVersion: 'v2' },
  ];

  const modelList = models.length > 0 ? models : defaultModels;

  return (
    <div className="model-selector-card">
      <div className="model-header">
        <span className="model-title">Evaluation Model & Prompt</span>
        <span className="model-badge-v2">Prompt V2 Enforced</span>
      </div>

      <div className="model-options-grid">
        {modelList.map((m) => {
          const isSelected = selectedModelId === m.id;
          return (
            <button
              key={m.id}
              type="button"
              className={`model-option-btn ${isSelected ? 'selected' : ''}`}
              onClick={() => onSelectModel(m.id)}
            >
              <span className="model-option-name">{m.label}</span>
              <span className="model-option-desc">{m.tier || (m.id.includes('pro') ? 'Quality' : 'Fast')}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
