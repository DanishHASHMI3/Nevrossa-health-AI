import React, { useState } from 'react';

export default function SymptomsView({
  models = [],
  selectedModelId,
  setSelectedModelId,
  onBookTelehealth,
  onQuickAsk,
  onShowToast,
}) {
  const [symptomText, setSymptomText] = useState('');
  const [insuranceTier, setInsuranceTier] = useState('standard-ppo');
  const [region, setRegion] = useState('urban');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const sampleScenarios = [
    {
      label: 'Lateral Knee Pain (ITB)',
      text: 'Sharp lateral right knee pain occurring at 35 minutes into downhill trail running. No direct joint trauma or swelling, but tender over the lateral femoral condyle.',
      tier: 'standard-ppo',
      region: 'urban',
    },
    {
      label: 'Shin Splints (MTSS)',
      text: 'Tibial crest ache along the lower medial edge after 10K tempo workout on hard pavement. Tender to palpation along the distal third of tibia.',
      tier: 'basic-hmo',
      region: 'suburban',
    },
    {
      label: 'Chest Tightness (Emergency)',
      text: 'Crushing chest pressure radiating into my left arm and jaw for 20 minutes with shortness of breath and cold clammy sweats.',
      tier: 'standard-ppo',
      region: 'urban',
    },
  ];

  const handleRunAnalysis = async (textToUse, overrides = {}) => {
    const text = (textToUse || symptomText).trim();
    if (!text) {
      onShowToast('Please describe your symptoms', 'error');
      return;
    }

    // Quick-benchmark chips set tier/region and submit in the same tick, so read
    // the overrides instead of the not-yet-updated state values.
    const tierToSend = overrides.insuranceTier ?? insuranceTier;
    const regionToSend = overrides.region ?? region;

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          insuranceTier: tierToSend,
          region: regionToSend,
          modelId: selectedModelId || 'gemini-3.5-flash-lite',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      setResult(data);
    } catch (err) {
      setError(err.message || 'Triage consultation failed');
    } finally {
      setIsLoading(false);
    }
  };

  const setAndRun = (scenario) => {
    setSymptomText(scenario.text);
    setInsuranceTier(scenario.tier);
    setRegion(scenario.region);
    handleRunAnalysis(scenario.text, {
      insuranceTier: scenario.tier,
      region: scenario.region,
    });
  };

  const modelOptions = models.length
    ? models
    : [
        { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Fast)' },
        { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite (Stable)' },
      ];

  const urgencyLabels = {
    'self-care': 'Self-Care & Monitoring',
    'see-a-doctor-soon': 'See a Clinician Soon',
    emergency: 'Emergency Attention Required',
  };

  const urgencyClasses = {
    'self-care': 'urgency-self-care',
    'see-a-doctor-soon': 'urgency-see-a-doctor-soon',
    emergency: 'urgency-emergency',
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="card-title">Clinical Decision Support Engine</p>
          <h1 className="page-heading">
            AI Symptom Triage & Differential
          </h1>
          <p className="page-subtitle">
            Evaluates chief complaints against clinical algorithms, ICD-10 diagnostic trees, and red-flag protocols with deterministic cost calculation.
          </p>
        </div>
      </div>

      {/* Main Form Box */}
      <div className="card p-6 bg-gradient-to-br from-blue-50/70 via-teal-50/40 to-white border-blue-200">
        <div className="max-w-3xl mx-auto space-y-4">
          <label
            htmlFor="chief-complaint"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
          >
            Describe Your Chief Complaint
          </label>

          <div className="relative">
            <textarea
              id="chief-complaint"
              rows={3}
              placeholder="e.g. Sharp lateral knee pain on downhill strides, mild swelling, onset 2 weeks ago..."
              value={symptomText}
              onChange={(e) => setSymptomText(e.target.value)}
              className="w-full px-4 py-3 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>

          {/* Quick Benchmark Pills */}
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="text-slate-500 font-semibold">Quick benchmarks:</span>
            {sampleScenarios.map((sc, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setAndRun(sc)}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded-full hover:border-blue-500 text-slate-700 hover:text-blue-600 transition"
              >
                {sc.label}
              </button>
            ))}
          </div>

          {/* Options Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div>
              <label htmlFor="insurance-tier" className="text-[11px] font-bold text-slate-600 block mb-1">
                Insurance Tier
              </label>
              <select
                id="insurance-tier"
                value={insuranceTier}
                onChange={(e) => setInsuranceTier(e.target.value)}
                className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="none">None (Self-Pay 0%)</option>
                <option value="basic-hmo">Basic HMO (60% Covered)</option>
                <option value="standard-ppo">Standard PPO (80% Covered)</option>
                <option value="premium-ppo">Premium PPO (90% Covered)</option>
                <option value="government">Government / Medicaid (70%)</option>
              </select>
            </div>

            <div>
              <label htmlFor="region-multiplier" className="text-[11px] font-bold text-slate-600 block mb-1">
                Region Multiplier
              </label>
              <select
                id="region-multiplier"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="urban">Urban (Metro ×1.0)</option>
                <option value="suburban">Suburban (Regional ×0.9)</option>
                <option value="rural">Rural (Access Adj. ×1.15)</option>
              </select>
            </div>

            <div>
              <label htmlFor="evaluation-model" className="text-[11px] font-bold text-slate-600 block mb-1">
                Evaluation Model
              </label>
              <select
                id="evaluation-model"
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
                className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white"
              >
                {modelOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="button"
              onClick={() => handleRunAnalysis()}
              disabled={isLoading || !symptomText.trim()}
              className="btn btn-primary text-xs !py-2.5 !px-6"
            >
              {isLoading ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin mr-1.5" />
                  Analyzing Differential...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-stethoscope mr-1.5" />
                  Analyze Symptoms & Calculate Copay
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex flex-col sm:flex-row sm:items-center gap-2"
        >
          <i className="fa-solid fa-circle-exclamation text-base" aria-hidden="true" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => handleRunAnalysis()}
            className="btn btn-secondary text-xs self-start sm:self-auto"
          >
            <i className="fa-solid fa-rotate-right" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {/* Idle state */}
      {!result && !isLoading && !error && (
        <div className="state-card">
          <i className="fa-solid fa-stethoscope text-slate-400" aria-hidden="true" />
          <p>
            No analysis yet. Describe a complaint above or pick a quick benchmark to see the
            differential and estimated out-of-pocket cost.
          </p>
        </div>
      )}

      {/* Results Container */}
      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Clinical Panel */}
          <div className="card border-l-4 border-l-blue-600">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <i className="fa-solid fa-notes-medical text-blue-600" aria-hidden="true" />
                Clinical Differential
              </h2>
              <span
                className={`urgency-badge ${
                  urgencyClasses[result.clinical?.urgency] || 'urgency-see-a-doctor-soon'
                }`}
              >
                {urgencyLabels[result.clinical?.urgency] || result.clinical?.urgency}
              </span>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <p className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1.5">
                  Primary Clinical Concerns
                </p>
                <ul className="space-y-1 text-slate-700">
                  {result.clinical?.concerns?.map((c, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="text-blue-500 font-bold">•</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1.5">
                  Recommended Protocol
                </p>
                <ul className="space-y-1.5 text-slate-700">
                  {result.clinical?.nextSteps?.map((s, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[10px] flex-shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {result.clinical?.missingInfo?.length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <p className="font-bold text-amber-900 mb-1">
                    Missing Diagnostic Information:
                  </p>
                  <ul className="list-disc list-inside text-amber-800">
                    {result.clinical.missingInfo.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2 mt-5 pt-3 border-t">
              <button type="button"
                onClick={onBookTelehealth}
                className="btn btn-primary text-xs"
              >
                <i className="fa-solid fa-video mr-1.5" />
                Book Virtual Consult with Dr. Chen
              </button>
              <button type="button"
                onClick={() =>
                  onQuickAsk(
                    `Give me deep differential tests for ${result.clinical?.concerns?.[0] || 'knee pain'}`
                  )
                }
                className="btn btn-secondary text-xs"
              >
                <i className="fa-solid fa-robot mr-1.5" />
                Deep AI Q&A
              </button>
            </div>

            {/* Meta strip */}
            {result.meta && (
              <div className="meta-strip">
                <span>Model: {result.meta.modelId}</span>
                <span>Prompt: {result.meta.promptVersion}</span>
                <span>Latency: {result.meta.latencyMs} ms</span>
                <span>
                  Cost: ~${(result.meta.estimatedCostUsd || 0).toFixed(5)}
                </span>
              </div>
            )}
          </div>

          {/* Financial Adjudication Panel */}
          <div className="card border-l-4 border-l-teal-600">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <i className="fa-solid fa-receipt text-teal-600" aria-hidden="true" />
                Insurance Adjudication &amp; Copay
              </h2>
              <span className="badge bg-teal-50 text-teal-700 font-mono">
                Deterministic Rule Engine
              </span>
            </div>

            <div className="p-4 bg-teal-50/60 rounded-xl border border-teal-200 text-center mb-4">
              <p className="text-[10px] text-teal-800 font-bold uppercase tracking-wider">
                Estimated Patient Out-of-Pocket
              </p>
              <p className="text-3xl font-extrabold text-teal-900 mt-1">
                ${result.financial?.outOfPocketLow} – ${result.financial?.outOfPocketHigh}
              </p>
              <p className="text-[11px] text-teal-700 mt-1">
                Total Encounter Charge: ${result.financial?.costLow} – ${result.financial?.costHigh}
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between border-b pb-1.5 text-slate-600">
                <span>Encounter Type</span>
                <strong className="text-slate-900 font-mono">
                  {result.financial?.visitType}
                </strong>
              </div>
              <div className="flex justify-between border-b pb-1.5 text-slate-600">
                <span>Plan Contracted Coverage</span>
                <strong className="text-teal-700 font-mono">
                  {result.financial?.insuranceCoversPercent}%
                </strong>
              </div>

              <div>
                <p className="font-bold text-slate-800 mb-1">Coverage Explanation:</p>
                <p className="text-slate-600 leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  {result.financial?.coverageExplanation}
                </p>
              </div>

              {result.financial?.billingCodes?.length > 0 && (
                <div>
                  <p className="font-bold text-slate-800 mb-1.5">
                    Anticipated Billing Codes:
                  </p>
                  <div className="space-y-1">
                    {result.financial.billingCodes.map((bc, i) => (
                      <div
                        key={i}
                        className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between items-center"
                      >
                        <span className="font-mono font-bold text-blue-700">
                          {bc.code}
                        </span>
                        <span className="text-slate-500 text-[11px]">
                          {bc.description}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Meta strip */}
            {result.meta && (
              <div className="meta-strip">
                <span>Deterministic Pricing: Verified</span>
                <span>Rule: costEngine.js</span>
                <span>Tokens: {(result.meta.promptTokens || 0) + (result.meta.completionTokens || 0)}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
