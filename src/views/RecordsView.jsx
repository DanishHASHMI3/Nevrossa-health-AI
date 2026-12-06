import React, { useEffect, useState } from 'react';
import { downloadTextFile } from '../lib/download.js';
import AskRecordPanel from '../components/AskRecordPanel.jsx';

const RECORDS = [
  {
    id: 'rec-1',
    title: 'Comprehensive Metabolic Panel & Lipid Profile',
    subtitle: 'Quest Diagnostics · 3 pages · Signed by Dr. Chen',
    badge: 'Sample FHIR',
    icon: 'fa-file-medical',
    color: 'bg-purple-50 text-purple-600',
  },
  {
    id: 'rec-2',
    title: 'Clinical Visit SOAP Note: Patellar Triage (CPT 99214)',
    subtitle: 'Cleveland Clinic Sports Health · Oct 15, 2026',
    badge: 'Signed',
    icon: 'fa-file-waveform',
    color: 'bg-blue-50 text-blue-600',
  },
  {
    id: 'rec-3',
    title: 'Cardiopulmonary Exercise Stress Test (CPET Full Protocol)',
    subtitle: 'VO₂ Max: 52.4 mL/kg/min · Max HR: 188 bpm · Aug 12, 2026',
    badge: 'Archived',
    icon: 'fa-heart-pulse',
    color: 'bg-rose-50 text-rose-600',
  },
];

export default function RecordsView({
  onOpenUploadLab,
  onShowToast,
  canAskRecord = false,
  canPickPatient = false,
}) {
  const [selectedRecord, setSelectedRecord] = useState(null);

  // Escape closes the record viewer.
  useEffect(() => {
    if (!selectedRecord) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedRecord(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectedRecord]);

  const handleDownload = (record) => {
    const body = [
      'NEVROSSA HEALTH AI — SAMPLE RECORD',
      'Sample data only. This is not a valid clinical document.',
      '',
      `Title: ${record.title}`,
      `Source: ${record.subtitle}`,
      `Status: ${record.badge}`,
      `Generated: ${new Date().toISOString()}`,
    ].join('\n');

    downloadTextFile(`nevrossa-sample-${record.id}.txt`, body);
    onShowToast?.('Sample record downloaded as a text file.', 'info');
    setSelectedRecord(null);
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="card-title">Record Repository · Sample Data Only</p>
          <h1 className="page-heading">Medical Records &amp; Diagnostic PDFs</h1>
        </div>
        <button type="button" onClick={onOpenUploadLab} className="btn btn-primary text-xs">
          <i className="fa-solid fa-file-arrow-up" aria-hidden="true" />
          Import External Record
        </button>
      </div>

      {canAskRecord && <AskRecordPanel canPickPatient={canPickPatient} />}

      <div className="card">
        {RECORDS.length === 0 ? (
          <div className="state-card">
            <i className="fa-solid fa-inbox text-slate-400" aria-hidden="true" />
            <p>No records yet.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {RECORDS.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setSelectedRecord(r)}
                  className="w-full flex flex-col sm:flex-row sm:items-center justify-between p-3.5 hover:bg-slate-50 focus:bg-slate-50 rounded-xl border border-slate-200 text-left transition gap-3"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-lg ${r.color} flex items-center justify-center font-bold text-lg flex-shrink-0`}
                    >
                      <i className={`fa-solid ${r.icon}`} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-bold text-sm text-slate-900">{r.title}</span>
                      <span className="block text-xs text-slate-500">{r.subtitle}</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2 self-end sm:self-auto flex-shrink-0">
                    <span className="badge bg-emerald-50 text-emerald-700">{r.badge}</span>
                    <span className="badge badge-soon">
                      <i className="fa-solid fa-eye mr-1" aria-hidden="true" />
                      View
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Record Modal */}
      {selectedRecord && (
        <div className="modal-overlay" onClick={() => setSelectedRecord(null)}>
          <div
            className="modal-content !max-w-md p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start gap-3 pb-3 border-b border-slate-100 mb-3">
              <h2 id="record-modal-title" className="font-bold text-base text-slate-900">
                {selectedRecord.title}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="icon-btn flex-shrink-0"
                aria-label="Close record"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3 bg-emerald-50 text-emerald-900 rounded-lg font-mono">
                Sample document · not a valid clinical record · sample data only
              </div>
              <p>
                This sample document contains diagnostic markers, SOAP assessments, and
                cardiopulmonary data. Sample data only — do not enter real patient information.
              </p>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="btn btn-secondary text-xs"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(selectedRecord)}
                  className="btn btn-primary text-xs"
                >
                  <i className="fa-solid fa-download" aria-hidden="true" />
                  Download Sample Record
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
