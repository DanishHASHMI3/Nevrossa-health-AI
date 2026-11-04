import React, { useState } from 'react';

export default function RecordsView({ onOpenUploadLab, onShowToast }) {
  const [selectedRecord, setSelectedRecord] = useState(null);

  const records = [
    {
      id: 'rec-1',
      title: 'Comprehensive Metabolic Panel & Lipid Profile',
      subtitle: 'Quest Diagnostics · 3 pages · Signed by Dr. Chen',
      badge: 'Verified FHIR',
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

  return (
    <div className="p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="card-title">HIPAA Safe-Harbor Encrypted Repository</p>
          <h1 className="text-2xl font-black text-slate-900">
            Medical Records & Diagnostic PDFs
          </h1>
        </div>
        <button onClick={onOpenUploadLab} className="btn btn-primary text-xs">
          <i className="fa-solid fa-file-arrow-up mr-1.5" />
          Import External Record
        </button>
      </div>

      <div className="card">
        <div className="space-y-3">
          {records.map((r) => (
            <div
              key={r.id}
              onClick={() => setSelectedRecord(r)}
              className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 hover:bg-slate-50 rounded-xl border border-slate-200 cursor-pointer transition gap-3"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-lg ${r.color} flex items-center justify-center font-bold text-lg flex-shrink-0`}
                >
                  <i className={`fa-solid ${r.icon}`} />
                </div>
                <div>
                  <p className="font-bold text-sm text-slate-900">{r.title}</p>
                  <p className="text-xs text-slate-500">{r.subtitle}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <span className="badge bg-emerald-50 text-emerald-700">
                  {r.badge}
                </span>
                <button className="btn btn-secondary text-xs !py-1 !px-2.5">
                  <i className="fa-solid fa-eye" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Record Modal */}
      {selectedRecord && (
        <div className="modal-overlay" onClick={() => setSelectedRecord(null)}>
          <div
            className="modal-content !max-w-md p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-3">
              <h3 className="font-bold text-base text-slate-900">
                {selectedRecord.title}
              </h3>
              <button
                onClick={() => setSelectedRecord(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3 bg-emerald-50 text-emerald-900 rounded-lg font-mono">
                HIPAA Encrypted FHIR Document · Verified Signature: Dr. Sarah Chen, MD
              </div>
              <p>
                This clinical document contains diagnostic markers, signed clinical SOAP assessments, or cardiopulmonary stress data certified under HIPAA 45 CFR § 164.312.
              </p>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  onClick={() => {
                    onShowToast('Document downloaded in FHIR PDF format', 'info');
                    setSelectedRecord(null);
                  }}
                  className="btn btn-secondary text-xs"
                >
                  <i className="fa-solid fa-download mr-1" />
                  Download PDF
                </button>
                <button
                  onClick={() => setSelectedRecord(null)}
                  className="btn btn-primary text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
