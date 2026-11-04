import React, { useState, useRef } from 'react';
import ModelSelector from './ModelSelector.jsx';

const SAMPLE_PROMPTS = [
  {
    label: 'Mild Tension Headache (Self-Care)',
    text: 'I have had a mild, dull headache for the past 4 hours across my forehead after staring at computer screens. No nausea, no fever, no vision changes.',
    tier: 'standard-ppo',
    region: 'urban',
  },
  {
    label: 'Sprained Ankle (Urgent Care)',
    text: 'I rolled my right ankle playing basketball 2 hours ago. It is moderately swollen and painful to put full weight on, but there are no open wounds and my toes are warm and pink.',
    tier: 'basic-hmo',
    region: 'suburban',
  },
  {
    label: 'Crushing Chest Pain (Emergency)',
    text: 'I have intense crushing chest pressure radiating into my left shoulder and jaw for 20 minutes. I feel short of breath, clammy, and dizzy.',
    tier: 'standard-ppo',
    region: 'urban',
  },
];

export default function SymptomForm({
  onSubmit,
  isLoading,
  models,
  selectedModelId,
  setSelectedModelId,
}) {
  const [text, setText] = useState('');
  const [imageBase64, setImageBase64] = useState(null);
  const [imageMeta, setImageMeta] = useState(null);
  const [insuranceTier, setInsuranceTier] = useState('standard-ppo');
  const [region, setRegion] = useState('urban');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const handleTextChange = (e) => {
    const val = e.target.value;
    if (val.length <= 2000) {
      setText(val);
    }
  };

  const processFile = (file) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      alert('Please upload a JPEG or PNG image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      alert('Image exceeds maximum allowed size of 4MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      setImageBase64(uploadEvent.target.result);
      setImageMeta({
        name: file.name,
        sizeKb: Math.round(file.size / 1024),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleRemoveImage = (e) => {
    e.stopPropagation();
    setImageBase64(null);
    setImageMeta(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSelectSample = (sample) => {
    setText(sample.text);
    setInsuranceTier(sample.tier);
    setRegion(sample.region);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim() || isLoading) return;

    onSubmit({
      text: text.trim(),
      imageBase64,
      insuranceTier,
      region,
      modelId: selectedModelId,
    });
  };

  return (
    <div className="glass-card">
      <div className="form-title-row">
        <h2 className="form-title">Clinical & Billing Intake</h2>
      </div>
      <p className="form-subtitle">
        Describe patient symptoms with clinical specificity for real-time safety triage and deterministic fee estimation.
      </p>

      {/* Quick sample scenarios */}
      <div className="quick-samples">
        <span className="quick-samples-label">Evaluation Benchmarks (1-Click Fill)</span>
        <div className="quick-samples-pills">
          {SAMPLE_PROMPTS.map((sample, idx) => (
            <button
              key={idx}
              type="button"
              className="quick-sample-chip"
              onClick={() => handleSelectSample(sample)}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        {/* Symptoms Textarea */}
        <div className="form-group">
          <div className="form-label-row">
            <label htmlFor="symptoms-input" className="form-label">
              Patient Symptoms & Clinical Context
            </label>
            <span
              className={`char-counter ${
                text.length > 1800 ? 'near-limit' : ''
              }`}
            >
              {text.length} / 2000
            </span>
          </div>
          <textarea
            id="symptoms-input"
            className="form-textarea"
            placeholder="e.g. Describe onset, quality, duration, radiation, severity (1-10), aggravating factors, and patient age..."
            value={text}
            onChange={handleTextChange}
            required
            rows={5}
          />
        </div>

        {/* Multimodal Image Drop Zone */}
        <div className="form-group">
          <div className="form-label-row">
            <span className="form-label">
              Diagnostic Image / Rash / Injury Photo (Optional)
            </span>
            <span className="char-counter">JPEG / PNG ≤ 4MB</span>
          </div>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/jpeg,image/png"
            style={{ display: 'none' }}
          />

          {!imageBase64 ? (
            <div
              className={`dropzone-container ${isDragging ? 'is-dragging' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="dropzone-content">
                <svg
                  className="dropzone-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <path d="m21 15-5-5L5 21" />
                </svg>
                <span>Click or drag & drop diagnostic photo here</span>
              </div>
            </div>
          ) : (
            <div className="image-preview-wrapper">
              <div className="preview-thumb-row">
                <img
                  src={imageBase64}
                  alt="Diagnostic preview"
                  className="preview-img"
                />
                <div className="preview-meta">
                  <div className="preview-filename">{imageMeta?.name || 'Uploaded photo'}</div>
                  <div className="preview-filesize">{imageMeta?.sizeKb} KB · Ready for Multimodal Evaluation</div>
                </div>
              </div>
              <button
                type="button"
                className="btn-remove-image"
                onClick={handleRemoveImage}
                title="Remove image"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          )}
        </div>

        {/* Insurance Tier & Geographic Region */}
        <div className="form-select-row">
          <div className="select-wrapper">
            <label className="form-label" style={{ marginBottom: '6px' }}>
              Insurance Coverage Tier
            </label>
            <div style={{ position: 'relative' }}>
              <select
                className="form-select"
                value={insuranceTier}
                onChange={(e) => setInsuranceTier(e.target.value)}
              >
                <option value="none">None (Self-Pay 0%)</option>
                <option value="basic-hmo">Basic HMO (60% Covered)</option>
                <option value="standard-ppo">Standard PPO (80% Covered)</option>
                <option value="premium-ppo">Premium PPO (90% Covered)</option>
                <option value="government">Government / Medicaid (70%)</option>
              </select>
              <span className="select-arrow">▼</span>
            </div>
          </div>

          <div className="select-wrapper">
            <label className="form-label" style={{ marginBottom: '6px' }}>
              Geographic Region
            </label>
            <div style={{ position: 'relative' }}>
              <select
                className="form-select"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              >
                <option value="urban">Urban (Metropolitan ×1.0)</option>
                <option value="suburban">Suburban (Regional ×0.9)</option>
                <option value="rural">Rural (Access Adj. ×1.15)</option>
              </select>
              <span className="select-arrow">▼</span>
            </div>
          </div>
        </div>

        {/* Model Selector */}
        <ModelSelector
          models={models}
          selectedModelId={selectedModelId}
          onSelectModel={setSelectedModelId}
        />

        {/* Primary CTA */}
        <button
          type="submit"
          className="btn-primary"
          disabled={isLoading || !text.trim()}
        >
          {isLoading ? (
            <>
              <div className="btn-spinner" />
              <span>Analyzing Clinical & Billing Data...</span>
            </>
          ) : (
            <>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
              <span>Get Guidance & Cost Estimate</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
