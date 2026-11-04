import React, { useState } from 'react';

export default function LabsView({
  labs = [],
  onOpenUploadLab,
  onQuickAsk,
}) {
  const [search, setSearch] = useState('');

  const filteredLabs = labs.filter((l) =>
    l.analyte.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="card-title">Laboratory Medicine & Blood Chemistry</p>
          <h1 className="text-2xl font-black text-slate-900">Biomarker Analytics</h1>
        </div>
        <button onClick={onOpenUploadLab} className="btn btn-primary text-xs">
          <i className="fa-solid fa-cloud-arrow-up mr-1.5" />
          Upload Lab PDF
        </button>
      </div>

      <div className="card">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 font-bold flex items-center justify-center flex-shrink-0">
              <i className="fa-solid fa-vial text-lg" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">
                Comprehensive Athlete Metabolic Panel
              </h3>
              <p className="text-xs text-slate-500">
                Specimen Drawn: Oct 15, 2026 · Quest Diagnostics · Attending: Dr. S. Chen
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              placeholder="Filter biomarker..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="text-xs px-3 py-2 border border-slate-200 rounded-lg w-full sm:w-48"
            />
            <button
              onClick={() =>
                onQuickAsk('Explain my latest blood test results and Vitamin D level in simple terms')
              }
              className="btn btn-secondary text-xs flex-shrink-0"
            >
              <i className="fa-solid fa-robot mr-1.5" />
              AI Interpretation
            </button>
          </div>
        </div>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                <th className="py-3 px-3">Analyte</th>
                <th className="py-3 px-3">Result</th>
                <th className="py-3 px-3">Clinical Reference</th>
                <th className="py-3 px-3">Visual Status</th>
                <th className="py-3 px-3">Clinical Implication</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLabs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    No biomarkers match "{search}"
                  </td>
                </tr>
              ) : (
                filteredLabs.map((l, idx) => (
                  <tr
                    key={idx}
                    className="hover:bg-slate-50 cursor-pointer transition"
                    onClick={() =>
                      onQuickAsk(
                        `Analyze my ${l.analyte} result of ${l.val} ${l.unit} (reference range: ${l.range})`
                      )
                    }
                  >
                    <td className="py-3.5 px-3 font-bold text-slate-800">
                      {l.analyte}
                    </td>
                    <td className="py-3.5 px-3 font-mono font-bold">
                      {l.val}{' '}
                      <span className="text-[10px] text-slate-400 font-normal">
                        {l.unit}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-slate-500 font-mono">
                      {l.range}
                    </td>
                    <td className="py-3.5 px-3">
                      <span className={`badge ${l.badge}`}>{l.status}</span>
                    </td>
                    <td className="py-3.5 px-3 text-slate-600">{l.action}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
