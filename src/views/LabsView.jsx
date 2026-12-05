import React, { useEffect, useRef, useState } from 'react';
import DataState from '../components/DataState.jsx';
import { classifyLabValue } from '../lib/labFlags.js';
import { readChatLanguage } from '../lib/chatLanguage.js';

/** Languages the AI lab explainer can reply in (matches the server). */
const EXPLAIN_LANGUAGES = ['en', 'ur', 'pa', 'de'];

/** Server-side cap; the page sends at most this many visible results. */
const MAX_RESULTS = 40;

export default function LabsView({
  labs = [],
  loading = false,
  error = null,
  onRetry,
  onOpenUploadLab,
  onQuickAsk,
}) {
  const [search, setSearch] = useState('');

  const [explanation, setExplanation] = useState(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState(null);
  const explainRequestRef = useRef(null);

  // Abort an in-flight explanation when the page unmounts.
  useEffect(() => () => explainRequestRef.current?.abort(), []);

  const filteredLabs = labs.filter((l) =>
    String(l.analyte || '')
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  /** Language follows the chat reply-language dropdown; auto/Hindi fall back to English. */
  const explanationLanguage = () => {
    const stored = readChatLanguage();
    return EXPLAIN_LANGUAGES.includes(stored) ? stored : 'en';
  };

  const handleExplain = async () => {
    if (explainLoading || filteredLabs.length === 0) return;

    explainRequestRef.current?.abort();
    const controller = new AbortController();
    explainRequestRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30_000);

    setExplainLoading(true);
    setExplainError(null);

    try {
      const res = await fetch('/api/ai/labs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          language: explanationLanguage(),
          results: filteredLabs.slice(0, MAX_RESULTS).map((l) => ({
            name: l.analyte,
            value: l.val,
            unit: l.unit,
            range: l.range,
            flag: classifyLabValue(l.val, l.range),
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Your session has expired. Sign in again to explain these results.');
        }
        if (res.status === 403) {
          throw new Error('Your role does not have access to the AI lab explainer.');
        }
        if (res.status === 429) {
          throw new Error(
            data.error || 'You have reached the AI explanation limit. Please wait a few minutes.'
          );
        }
        throw new Error(
          data.error || 'The AI explanation could not be generated. Please try again.'
        );
      }

      setExplanation(data);
    } catch (err) {
      if (err.name === 'AbortError') {
        setExplainError(
          timedOut
            ? 'The AI explanation took too long and was stopped. Please try again.'
            : 'The AI explanation request was cancelled.'
        );
      } else {
        setExplainError(err.message || 'The AI explanation could not be generated.');
      }
    } finally {
      clearTimeout(timeoutId);
      setExplainLoading(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="card-title">Laboratory Medicine &amp; Blood Chemistry</p>
          <h1 className="page-heading">Biomarker Analytics</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExplain}
            disabled={explainLoading || filteredLabs.length === 0}
            className="btn btn-secondary text-xs disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <i
              className={`fa-solid ${explainLoading ? 'fa-circle-notch fa-spin' : 'fa-stethoscope'} mr-1`}
              aria-hidden="true"
            />
            {explainLoading ? 'Explaining results…' : 'Explain my results'}
          </button>
          <button type="button" onClick={onOpenUploadLab} className="btn btn-primary text-xs">
            <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true" />
            Upload Lab PDF
          </button>
        </div>
      </div>

      <div className="card">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 font-bold flex items-center justify-center flex-shrink-0">
              <i className="fa-solid fa-vial text-lg" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">
                Comprehensive Athlete Metabolic Panel
              </h2>
              <p className="text-xs text-slate-500">
                Specimen Drawn: Oct 15, 2026 · Quest Diagnostics · Attending: Dr. S. Chen
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <label htmlFor="lab-filter" className="sr-only">
              Filter biomarkers
            </label>
            <input
              id="lab-filter"
              type="search"
              placeholder="Filter biomarker..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input labs-filter"
            />
            <button
              type="button"
              onClick={() =>
                onQuickAsk(
                  'Explain my latest blood test results and Vitamin D level in simple terms'
                )
              }
              className="btn btn-secondary text-xs flex-shrink-0"
            >
              <i className="fa-solid fa-robot" aria-hidden="true" />
              AI Interpretation
            </button>
          </div>
        </div>

        <DataState
          loading={loading}
          error={error}
          onRetry={onRetry}
          empty={!loading && !error && filteredLabs.length === 0}
          loadingMessage="Loading lab panel…"
          emptyMessage={
            search ? `No biomarkers match "${search}".` : 'No lab results have been recorded yet.'
          }
        >
          <div className="overflow-x-auto mt-4">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                Lab biomarkers with results, reference ranges and clinical implications
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                  <th scope="col" className="py-3 px-3">Analyte</th>
                  <th scope="col" className="py-3 px-3">Result</th>
                  <th scope="col" className="py-3 px-3">Clinical Reference</th>
                  <th scope="col" className="py-3 px-3">Visual Status</th>
                  <th scope="col" className="py-3 px-3">Clinical Implication</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLabs.map((l, idx) => (
                  <tr
                    key={`${l.analyte}-${idx}`}
                    tabIndex={0}
                    aria-label={`Ask the assistant about ${l.analyte}`}
                    className="hover:bg-slate-50 focus:bg-slate-50 cursor-pointer transition"
                    onClick={() =>
                      onQuickAsk(
                        `Analyze my ${l.analyte} result of ${l.val} ${l.unit} (reference range: ${l.range})`
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onQuickAsk(
                          `Analyze my ${l.analyte} result of ${l.val} ${l.unit} (reference range: ${l.range})`
                        );
                      }
                    }}
                  >
                    <td className="py-3.5 px-3 font-bold text-slate-800">{l.analyte}</td>
                    <td className="py-3.5 px-3 font-mono font-bold">
                      {l.val}{' '}
                      <span className="text-[10px] text-slate-400 font-normal">{l.unit}</span>
                    </td>
                    <td className="py-3.5 px-3 text-slate-500 font-mono">{l.range}</td>
                    <td className="py-3.5 px-3">
                      <span className={`badge ${l.badge}`}>{l.status}</span>
                    </td>
                    <td className="py-3.5 px-3 text-slate-600">{l.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataState>
      </div>

      {explainError && (
        <div className="card mt-6 !border-red-200 !bg-red-50" role="alert">
          <p className="font-bold text-sm text-red-700">AI explanation failed</p>
          <p className="text-xs text-red-700 mt-1">{explainError}</p>
          <button
            type="button"
            onClick={handleExplain}
            disabled={explainLoading}
            className="btn btn-outline text-xs !py-1 !px-3 mt-3 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            Try again
          </button>
        </div>
      )}

      {explanation && (
        <div
          className={`card mt-6 ${explanation.urgent ? '!border-red-300 !bg-red-50' : ''}`}
          dir={explanation.language === 'ur' ? 'rtl' : 'ltr'}
        >
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div>
              <p className="card-title">
                {explanation.urgent ? 'Critical result detected' : 'AI lab explanation'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                AI explanation of sample data. Not medical advice.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExplain}
              disabled={explainLoading}
              className="btn btn-outline text-xs !py-1 !px-3 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <i className="fa-solid fa-rotate mr-1" aria-hidden="true" />
              {explainLoading ? 'Regenerating…' : 'Regenerate'}
            </button>
          </div>

          <p
            className={`text-sm leading-relaxed ${
              explanation.urgent ? 'text-red-800 font-semibold' : 'text-slate-700'
            }`}
          >
            {explanation.summary}
          </p>

          {Array.isArray(explanation.criticalValues) && explanation.criticalValues.length > 0 && (
            <ul className="mt-3 space-y-1 list-disc pl-5 text-xs text-red-800">
              {explanation.criticalValues.map((item) => (
                <li key={`${item.key}-${item.test}-${item.direction}`}>{item.message}</li>
              ))}
            </ul>
          )}

          {Array.isArray(explanation.explanations) && explanation.explanations.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <p className="font-semibold text-sm text-slate-800 mb-2">Out-of-range results</p>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                    <th scope="col" className="py-2 px-3">Test</th>
                    <th scope="col" className="py-2 px-3">What it can mean</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {explanation.explanations.map((row) => (
                    <tr key={row.test}>
                      <td className="py-2.5 px-3 font-bold text-slate-800 align-top">{row.test}</td>
                      <td className="py-2.5 px-3 text-slate-600">{row.explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {Array.isArray(explanation.questionsForDoctor) && explanation.questionsForDoctor.length > 0 && (
            <div className="mt-4">
              <p className="font-semibold text-sm text-slate-800">Questions for your doctor</p>
              <ul className="list-disc pl-5 mt-1 space-y-1 text-xs text-slate-600">
                {explanation.questionsForDoctor.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            </div>
          )}

          {explanation.urgent && (
            <div className="mt-4 grid gap-2 sm:grid-cols-2 text-xs">
              <p>
                <span className="font-semibold text-slate-800">What to watch: </span>
                <span className="text-slate-600">{explanation.whatToWatch}</span>
              </p>
              <p>
                <span className="font-semibold text-slate-800">Safety note: </span>
                <span className="text-slate-600">{explanation.safetyNote}</span>
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
