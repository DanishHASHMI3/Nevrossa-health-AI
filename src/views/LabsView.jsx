import React, { useState } from 'react';
import DataState from '../components/DataState.jsx';

export default function LabsView({
  labs = [],
  loading = false,
  error = null,
  onRetry,
  onOpenUploadLab,
  onQuickAsk,
}) {
  const [search, setSearch] = useState('');

  const filteredLabs = labs.filter((l) =>
    String(l.analyte || '')
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="card-title">Laboratory Medicine &amp; Blood Chemistry</p>
          <h1 className="page-heading">Biomarker Analytics</h1>
        </div>
        <button type="button" onClick={onOpenUploadLab} className="btn btn-primary text-xs">
          <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true" />
          Upload Lab PDF
        </button>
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
              className="text-xs px-3 py-2 border border-slate-200 rounded-lg w-full sm:w-48 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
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
    </div>
  );
}
