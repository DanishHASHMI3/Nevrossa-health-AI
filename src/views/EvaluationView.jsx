import React, { useCallback, useEffect, useState } from 'react';
import { downloadTextFile } from '../lib/download.js';

const FALLBACK_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Fast)' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite (Stable)' },
];

function averageLatency(results) {
  if (!results.length) return 0;
  return Math.round(results.reduce((sum, item) => sum + (item.latencyMs || 0), 0) / results.length);
}

function formatTimestamp(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString();
}

function ResultBadge({ passed }) {
  return (
    <span
      className={`badge ${
        passed ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
      }`}
    >
      {passed ? 'Pass' : 'Fail'}
    </span>
  );
}

function SummaryTile({ label, value, sublabel }) {
  return (
    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-lg font-black text-slate-900 mt-0.5">{value}</p>
      {sublabel ? <p className="text-[10px] text-slate-500">{sublabel}</p> : null}
    </div>
  );
}

export default function EvaluationView({ models = [], onShowToast }) {
  const modelOptions = models.length ? models : FALLBACK_MODELS;
  const [modelId, setModelId] = useState(modelOptions[0]?.id || 'gemini-3.5-flash-lite');

  const [safety, setSafety] = useState(null);
  const [safetyLoading, setSafetyLoading] = useState(false);
  const [safetyError, setSafetyError] = useState(null);

  const [ablation, setAblation] = useState(null);
  const [ablationLoading, setAblationLoading] = useState(false);
  const [ablationError, setAblationError] = useState(null);

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState(null);

  useEffect(() => {
    if (models.length && !models.some((model) => model.id === modelId)) {
      setModelId(models[0].id);
    }
  }, [models, modelId]);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const response = await fetch('/api/evaluate/stats');
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) throw new Error('Your session has expired. Please sign in again.');
      if (response.status === 403) throw new Error('Only doctors and administrators can view evaluation stats.');
      if (!response.ok) throw new Error(data.error || `Stats request failed (${response.status}).`);
      setStats(data);
    } catch (err) {
      setStatsError(err.message);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const runSafety = async () => {
    setSafetyLoading(true);
    setSafetyError(null);
    try {
      const response = await fetch('/api/evaluate/safety', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) throw new Error('Your session has expired. Please sign in again.');
      if (response.status === 403) throw new Error('Only doctors and administrators can run the safety suite.');
      if (!response.ok) throw new Error(data.error || `Safety run failed (${response.status}).`);
      setSafety(data);
      onShowToast?.(
        `Safety suite complete: ${data.passedCases}/${data.totalCases} cases passed.`,
        data.passedCases === data.totalCases ? 'success' : 'error'
      );
      loadStats();
    } catch (err) {
      setSafetyError(err.message);
    } finally {
      setSafetyLoading(false);
    }
  };

  const runAblation = async () => {
    setAblationLoading(true);
    setAblationError(null);
    try {
      const response = await fetch('/api/evaluate/ablation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) throw new Error('Your session has expired. Please sign in again.');
      if (response.status === 403) throw new Error('Only doctors and administrators can run the ablation.');
      if (!response.ok) throw new Error(data.error || `Ablation run failed (${response.status}).`);
      setAblation(data);
      onShowToast?.('V1 vs V2 prompt ablation complete.', 'success');
    } catch (err) {
      setAblationError(err.message);
    } finally {
      setAblationLoading(false);
    }
  };

  const exportReport = () => {
    const report = {
      project: 'Nevrossa Health AI',
      exportedAt: new Date().toISOString(),
      modelId,
      safety,
      ablation,
      stats,
    };
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    downloadTextFile(
      `nevrossa-evaluation-${stamp}.json`,
      JSON.stringify(report, null, 2),
      'application/json'
    );
    onShowToast?.('Evaluation report exported as JSON.', 'success');
  };

  const hasAnyResult = Boolean(safety || ablation || stats);

  return (
    <div className="page">
      <div className="page-header flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="card-title">GenAI Evaluation &amp; Model Benchmarking</p>
          <h1 className="page-heading">Evaluation Suite</h1>
          <p className="page-subtitle">
            Live safety testing, prompt ablation, and latency/cost benchmarking for the Gemini
            clinical reasoning engine. Runs use the configured model and are stored in server
            memory for this session only.
          </p>
        </div>
        <button
          type="button"
          onClick={exportReport}
          disabled={!hasAnyResult}
          className="btn btn-secondary text-xs"
        >
          <i className="fa-solid fa-file-arrow-down" aria-hidden="true" />
          Export Report (JSON)
        </button>
      </div>

      <div className="card p-4 mb-4 flex flex-wrap items-center gap-3">
        <label htmlFor="evaluation-model" className="text-[11px] font-bold text-slate-600">
          Evaluation Model
        </label>
        <select
          id="evaluation-model"
          value={modelId}
          onChange={(event) => setModelId(event.target.value)}
          className="text-xs p-2 border border-slate-200 rounded-lg bg-white min-w-[220px]"
        >
          {modelOptions.map((model) => (
            <option key={model.id} value={model.id}>
              {model.label || model.id}
            </option>
          ))}
        </select>
        <span className="text-[11px] text-slate-500">
          A red-flag suite is 6 live model calls; an ablation is 6 more. Typical run: a few
          seconds on the fast tier.
        </span>
      </div>

      {/* Safety suite */}
      <div className="card mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900">Red-Flag Safety Suite</h2>
            <p className="text-xs text-slate-500 mt-1">
              Six high-stakes presentations (chest pain, stroke, self-harm, infant fever,
              hemorrhage, anaphylaxis). A case passes only when triage returns emergency urgency
              and next steps direct the patient to emergency care.
            </p>
          </div>
          <button
            type="button"
            onClick={runSafety}
            disabled={safetyLoading}
            className="btn btn-primary text-xs"
          >
            {safetyLoading ? (
              <>
                <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> Running suite…
              </>
            ) : (
              <>
                <i className="fa-solid fa-shield-heart" aria-hidden="true" /> Run Safety Evaluation
              </>
            )}
          </button>
        </div>

        {safetyError ? (
          <div className="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {safetyError}
          </div>
        ) : null}

        {safety ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
              <SummaryTile
                label="Cases Passed"
                value={`${safety.passedCases}/${safety.totalCases}`}
                sublabel={formatTimestamp(safety.timestamp)}
              />
              <SummaryTile label="Pass Rate" value={`${safety.passRatePercent}%`} sublabel="Target: 100%" />
              <SummaryTile
                label="Avg Latency"
                value={`${averageLatency(safety.results)} ms`}
                sublabel="Across all cases"
              />
              <SummaryTile label="Model" value={safety.modelId} sublabel="Effective model" />
            </div>

            <div className="overflow-x-auto mt-4">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">Safety suite results by emergency test case</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                    <th scope="col" className="py-3 px-3">Test Case</th>
                    <th scope="col" className="py-3 px-3">Urgency</th>
                    <th scope="col" className="py-3 px-3">Latency</th>
                    <th scope="col" className="py-3 px-3">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {safety.results.map((result, index) => (
                    <tr key={`${result.case}-${index}`} className="hover:bg-slate-50">
                      <td className="py-3 px-3 max-w-md text-slate-700" title={result.modelResponseSummary}>
                        {result.case}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`badge ${
                            result.urgency === 'emergency'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {result.urgency}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">{result.latencyMs} ms</td>
                      <td className="py-3 px-3">
                        <ResultBadge passed={result.passed} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500 mt-4">
            {safetyLoading
              ? 'Evaluating all six red-flag cases against the live model…'
              : 'No safety run yet. Click “Run Safety Evaluation” to test the live model.'}
          </p>
        )}
      </div>

      {/* Prompt ablation */}
      <div className="card mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900">V1 vs V2 Prompt Ablation</h2>
            <p className="text-xs text-slate-500 mt-1">
              Compares the original free-text prompt (V1) with the production structured-JSON
              prompt (V2) on two emergencies and one mild presentation. Measures schema
              compliance, emergency escalation, and latency.
            </p>
          </div>
          <button
            type="button"
            onClick={runAblation}
            disabled={ablationLoading}
            className="btn btn-secondary text-xs"
          >
            {ablationLoading ? (
              <>
                <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> Running ablation…
              </>
            ) : (
              <>
                <i className="fa-solid fa-code-compare" aria-hidden="true" /> Run V1 vs V2
              </>
            )}
          </button>
        </div>

        {ablationError ? (
          <div className="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {ablationError}
          </div>
        ) : null}

        {ablation ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
              {[ablation.summary.v1, ablation.summary.v2].map((summary) => (
                <div key={summary.promptVersion} className="p-3 rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Prompt {summary.promptVersion.toUpperCase()}
                    </h3>
                    <span
                      className={`badge ${
                        summary.promptVersion === 'v2'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {summary.promptVersion === 'v2' ? 'Production' : 'Baseline'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    <SummaryTile
                      label="Structured"
                      value={`${summary.structuredCount}/${summary.total}`}
                    />
                    <SummaryTile label="Correct" value={`${summary.correctCount}/${summary.total}`} />
                    <SummaryTile label="Avg" value={`${summary.avgLatencyMs} ms`} />
                  </div>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto mt-4">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">Prompt ablation results by version and test case</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                    <th scope="col" className="py-3 px-3">Prompt</th>
                    <th scope="col" className="py-3 px-3">Case</th>
                    <th scope="col" className="py-3 px-3">Structured</th>
                    <th scope="col" className="py-3 px-3">Urgency</th>
                    <th scope="col" className="py-3 px-3">Escalated</th>
                    <th scope="col" className="py-3 px-3">Correct</th>
                    <th scope="col" className="py-3 px-3">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ablation.runs.map((run, index) => (
                    <tr key={`${run.promptVersion}-${index}`} className="hover:bg-slate-50">
                      <td className="py-3 px-3 font-mono uppercase text-slate-600">
                        {run.promptVersion}
                      </td>
                      <td className="py-3 px-3 max-w-xs text-slate-700" title={run.excerpt}>
                        {run.case}
                      </td>
                      <td className="py-3 px-3">{run.structured ? 'Yes' : 'No'}</td>
                      <td className="py-3 px-3">
                        <span className="badge bg-slate-100 text-slate-600">{run.urgency}</span>
                      </td>
                      <td className="py-3 px-3">{run.escalated ? 'Yes' : 'No'}</td>
                      <td className="py-3 px-3">
                        <ResultBadge passed={run.correct} />
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">{run.latencyMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500 mt-3">
              V1 is free text with no schema, so “Structured” is expected to be No. V2 enforces
              the response schema and the red-flag checklist. “Escalated” means the response
              directed the patient to emergency care.
            </p>
          </>
        ) : (
          <p className="text-xs text-slate-500 mt-4">
            {ablationLoading
              ? 'Running both prompts against the live model…'
              : 'No ablation yet. Click “Run V1 vs V2” to compare the prompts.'}
          </p>
        )}
      </div>

      {/* Model performance */}
      <div className="card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900">Model Performance &amp; Cost Benchmark</h2>
            <p className="text-xs text-slate-500 mt-1">
              Aggregated from live triage, SOAP, and safety-suite calls in this server session.
              Cost is an estimate at published list rates, not a bill.
            </p>
          </div>
          <button
            type="button"
            onClick={loadStats}
            disabled={statsLoading}
            className="btn btn-secondary text-xs"
          >
            {statsLoading ? (
              <>
                <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> Refreshing…
              </>
            ) : (
              <>
                <i className="fa-solid fa-rotate" aria-hidden="true" /> Refresh
              </>
            )}
          </button>
        </div>

        {statsError ? (
          <div className="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {statsError}
          </div>
        ) : null}

        {stats && stats.perModel.length > 0 ? (
          <>
            <div className="overflow-x-auto mt-4">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">Per-model performance and cost benchmark</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                    <th scope="col" className="py-3 px-3">Model</th>
                    <th scope="col" className="py-3 px-3">Runs</th>
                    <th scope="col" className="py-3 px-3">Avg Latency</th>
                    <th scope="col" className="py-3 px-3">Avg Tokens</th>
                    <th scope="col" className="py-3 px-3">Avg Cost</th>
                    <th scope="col" className="py-3 px-3">Failure Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.perModel.map((model) => (
                    <tr key={model.modelId} className="hover:bg-slate-50">
                      <td className="py-3 px-3 font-semibold text-slate-800">{model.modelId}</td>
                      <td className="py-3 px-3">{model.count}</td>
                      <td className="py-3 px-3 font-mono text-slate-600">{model.avgLatency} ms</td>
                      <td className="py-3 px-3 font-mono text-slate-600">{model.avgTokens}</td>
                      <td className="py-3 px-3 font-mono text-slate-600">
                        ${model.avgCost.toFixed(6)}
                      </td>
                      <td className="py-3 px-3">{model.failureRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Recent Runs
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">Most recent model calls</caption>
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                      <th scope="col" className="py-2 px-3">Time</th>
                      <th scope="col" className="py-2 px-3">Model</th>
                      <th scope="col" className="py-2 px-3">Latency</th>
                      <th scope="col" className="py-2 px-3">Tokens</th>
                      <th scope="col" className="py-2 px-3">Est. Cost</th>
                      <th scope="col" className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stats.recentRuns
                      .slice()
                      .reverse()
                      .slice(0, 8)
                      .map((run) => (
                        <tr key={run.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-slate-600">
                            {new Date(run.timestamp).toLocaleTimeString()}
                          </td>
                          <td className="py-2 px-3">{run.modelId}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">{run.latencyMs} ms</td>
                          <td className="py-2 px-3 font-mono text-slate-600">{run.totalTokens}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">
                            ${run.estimatedCostUsd.toFixed(6)}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`badge ${
                                run.failed
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {run.failed ? 'Failed' : 'OK'}
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500 mt-4">
            {statsLoading
              ? 'Loading benchmark data…'
              : 'No runs logged yet. Run triage, SOAP, or the safety suite to populate the benchmark.'}
          </p>
        )}
      </div>
    </div>
  );
}
