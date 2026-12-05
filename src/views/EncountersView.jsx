import React from 'react';
import DataState from '../components/DataState.jsx';

export default function EncountersView({
  encounters = [],
  loading = false,
  error = null,
  onRetry,
  onOpenNewEncounter,
  onViewEncounter,
}) {
  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="card-title">Electronic Health Record (EHR)</p>
          <h1 className="page-heading">Clinical Encounters &amp; SOAP Notes</h1>
        </div>
        <button type="button" onClick={onOpenNewEncounter} className="btn btn-primary text-xs">
          <i className="fa-solid fa-plus" aria-hidden="true" />
          New Encounter Note
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="card p-4">
          <p className="card-title">Completed Encounters YTD</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{encounters.length} Visits</p>
          <p className="text-xs text-slate-500 mt-1">Sample records · sample data only</p>
        </div>
        <div className="card p-4">
          <p className="card-title">Attending Physician</p>
          <p className="text-base font-bold text-slate-900 mt-1">Dr. Sarah Chen, MD</p>
          <p className="text-xs text-slate-500">Cleveland Clinic Sports Medicine</p>
        </div>
        <div className="card p-4">
          <p className="card-title">Next Scheduled Appointment</p>
          <p className="text-base font-bold text-blue-600 mt-1">Nov 3, 2026 · 2:30 PM</p>
          <p className="text-xs text-slate-500">Telehealth Follow-up (CPT 99213)</p>
        </div>
      </div>

      <div className="card">
        <h2 className="font-bold text-slate-900 mb-4">Patient Encounter History</h2>
        <DataState
          loading={loading}
          error={error}
          onRetry={onRetry}
          empty={!loading && !error && encounters.length === 0}
          loadingMessage="Loading encounters…"
          emptyMessage="No encounters yet — create the first SOAP note."
        >
          <div className="space-y-3">
            {encounters.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onViewEncounter(e)}
                className="w-full text-left p-4 border border-slate-200 rounded-xl hover:border-blue-400 focus:border-blue-500 transition"
              >
                <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-base flex-shrink-0">
                      <i className="fa-solid fa-stethoscope" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-sm text-slate-900">{e.title}</h3>
                        <span className="badge bg-emerald-50 text-emerald-700">{e.status}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {e.provider} · Date: {e.date}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5 font-mono text-[11px] text-slate-500">
                        <span className="bg-slate-100 px-2 py-0.5 rounded">CPT: {e.cpt}</span>
                        <span className="bg-slate-100 px-2 py-0.5 rounded">{e.icd}</span>
                      </div>
                    </div>
                  </div>

                  <div className="sm:text-right text-xs">
                    <p className="text-slate-500">Total Billed: ${e.billed}</p>
                    <p className="font-bold text-emerald-700">Insurance Paid: ${e.insurance}</p>
                    <p className="font-bold text-slate-900 mt-1">Copay Paid: ${e.patientPay}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </DataState>
      </div>
    </div>
  );
}
