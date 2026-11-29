import React, { useState } from 'react';
import DataState from '../components/DataState.jsx';
import AppealHelpPanel from '../components/AppealHelpPanel.jsx';

const isDeniedClaim = (status) => String(status || '').toLowerCase().includes('denied');

export default function BillingView({
  patient,
  claims = [],
  loading = false,
  error = null,
  onRetry,
  onOpenNewClaim,
  onOpenPriorAuth,
  onShowToast,
}) {
  const [selectedProc, setSelectedProc] = useState('99214');
  const [selectedTier, setSelectedTier] = useState('in');
  const [appealClaim, setAppealClaim] = useState(null);

  const costTable = {
    '99214': { label: 'CPT 99214 · Established Office Visit (Level 4)', allowed: 185, copayIn: 37, copayOut: 75 },
    '99213': { label: 'CPT 99213 · Telehealth Clinical Visit (15 min)', allowed: 125, copayIn: 25, copayOut: 55 },
    '73721': { label: 'CPT 73721 · MRI Knee Joint without Contrast', allowed: 850, copayIn: 170, copayOut: 420 },
    '97110': { label: 'CPT 97110 · Physical Therapy Therapeutic Exercise', allowed: 140, copayIn: 28, copayOut: 60 },
    '80053': { label: 'CPT 80053 · Comprehensive Metabolic Panel', allowed: 95, copayIn: 0, copayOut: 40 },
  };

  const currentCalc = costTable[selectedProc] || costTable['99214'];
  const allowed = currentCalc.allowed;
  const patientResponsibility = selectedTier === 'in' ? currentCalc.copayIn : currentCalc.copayOut;
  const insurancePays = allowed - patientResponsibility;
  const coveragePercent = selectedTier === 'in' ? 80 : 50;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="card-title">Revenue Cycle & Claims Automation</p>
          <h1 className="page-heading">
            Insurance & Billing Center
          </h1>
        </div>
        <button type="button" onClick={onOpenNewClaim} className="btn btn-primary text-xs">
          <i className="fa-solid fa-plus mr-1.5" />
          Submit Electronic Claim (837P)
        </button>
      </div>

      {/* Coverage Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="card !bg-gradient-to-br from-blue-600 to-teal-500 text-white p-5 shadow-lg">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs uppercase font-mono tracking-wider opacity-80">
                Primary Medical Insurance
              </p>
              <h3 className="text-xl font-black mt-1">BlueCross BlueShield</h3>
              <p className="text-xs opacity-90 mt-0.5">PPO Comprehensive Choice</p>
            </div>
            <span className="badge bg-white/20 text-white border border-white/30 text-[10px]">
              VERIFIED ACTIVE
            </span>
          </div>
          <div className="mt-4 pt-4 border-t border-white/20 text-xs font-mono">
            <p>Member ID: NV2847193-01</p>
            <p>Group: #CORP-99210 · RxBIN: 004336</p>
          </div>
        </div>

        <div className="card">
          <p className="card-title">Individual Deductible (2026)</p>
          <div className="flex justify-between items-baseline mt-1">
            <span className="text-2xl font-black text-slate-900">
              ${patient?.deductibleMet || 450}.00
            </span>
            <span className="text-xs text-slate-500">
              of ${patient?.deductibleMax || 1500}.00 cap
            </span>
          </div>
          <div className="progress-bar mt-2">
            <div
              className="progress-fill bg-blue-600"
              style={{
                width: `${Math.round(
                  ((patient?.deductibleMet || 450) / (patient?.deductibleMax || 1500)) * 100
                )}%`,
              }}
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            ${(patient?.deductibleMax || 1500) - (patient?.deductibleMet || 450)} remaining before 100% coinsurance kicks in.
          </p>
        </div>

        <div className="card">
          <p className="card-title">Out-of-Pocket Maximum</p>
          <div className="flex justify-between items-baseline mt-1">
            <span className="text-2xl font-black text-slate-900">
              ${patient?.oopMet || 1240}.00
            </span>
            <span className="text-xs text-slate-500">
              of ${patient?.oopMax || 5000}.00 cap
            </span>
          </div>
          <div className="progress-bar mt-2">
            <div
              className="progress-fill bg-teal-600"
              style={{
                width: `${Math.round(
                  ((patient?.oopMet || 1240) / (patient?.oopMax || 5000)) * 100
                )}%`,
              }}
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Includes all in-network copays and coinsurance.
          </p>
        </div>
      </div>

      {/* Claims Ledger & Calculator Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card lg:col-span-2">
          <h2 className="font-bold text-slate-900 mb-4">Recent Insurance Claims</h2>
          <DataState
            loading={loading}
            error={error}
            onRetry={onRetry}
            empty={!loading && !error && claims.length === 0}
            loadingMessage="Loading claims…"
            emptyMessage="No claims yet — submit an 837P claim to get started."
          >
          <div className="space-y-3">
            {claims.map((c) => (
              <div
                key={c.id}
                className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-2"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">
                    {c.id} · {c.title}
                  </p>
                  <span className="text-slate-500">
                    {c.date} · Billed: ${c.billed}.00
                  </span>
                  {isDeniedClaim(c.status) && c.denialReason && (
                    <p className="text-[11px] text-rose-700 mt-1">
                      <i className="fa-solid fa-circle-exclamation mr-1" aria-hidden="true" />
                      {c.denialReason}
                    </p>
                  )}
                </div>
                <div className="sm:text-right shrink-0">
                  <span
                    className={`badge ${
                      c.status === 'Approved'
                        ? 'bg-emerald-50 text-emerald-700'
                        : isDeniedClaim(c.status)
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {c.status}
                  </span>
                  <p className="font-bold text-slate-800 mt-1">
                    Your Copay: ${c.copay}.00
                  </p>
                  {isDeniedClaim(c.status) && (
                    <button
                      type="button"
                      onClick={() => setAppealClaim(c)}
                      className="btn btn-secondary text-[10px] mt-2"
                    >
                      <i className="fa-solid fa-scale-balanced mr-1.5" aria-hidden="true" />
                      AI appeal help
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          </DataState>
        </div>

        {/* Out-of-Pocket Calculator */}
        <div className="card">
          <h3 className="font-bold text-slate-900 mb-2">
            Out-of-Pocket Cost Calculator
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Calculates your exact copay vs deductible responsibility according to your current PPO status.
          </p>

          <div className="space-y-3 text-xs">
            <div>
              <label htmlFor="billing-cpt" className="font-bold text-slate-700 block mb-1">
                Select Procedure / CPT
              </label>
              <select
                id="billing-cpt"
                value={selectedProc}
                onChange={(e) => setSelectedProc(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                {Object.entries(costTable).map(([code, item]) => (
                  <option key={code} value={code}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="billing-tier" className="font-bold text-slate-700 block mb-1">
                Facility Network Tier
              </label>
              <select
                id="billing-tier"
                value={selectedTier}
                onChange={(e) => setSelectedTier(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="in">In-Network (Cleveland Clinic Tier 1)</option>
                <option value="out">Out-of-Network Provider</option>
              </select>
            </div>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl mt-3 space-y-1.5">
              <div className="flex justify-between items-center text-slate-600">
                <span>Contracted Benchmark:</span>
                <span className="font-bold text-slate-900 font-mono">
                  ${allowed.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-600">
                <span>Insurance Pays ({coveragePercent}%):</span>
                <span className="font-bold text-emerald-700 font-mono">
                  ${insurancePays.toFixed(2)}
                </span>
              </div>
              <div className="border-t border-emerald-200 my-1 pt-1 flex justify-between items-center">
                <span className="font-bold text-slate-900">Your Responsibility:</span>
                <span className="text-lg font-black text-emerald-800 font-mono">
                  ${patientResponsibility.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPriorAuth}
            className="btn btn-secondary w-full text-xs mt-4"
          >
            <i className="fa-solid fa-file-signature" aria-hidden="true" />
            Draft Prior Authorization
          </button>
        </div>
      </div>

      <AppealHelpPanel
        claim={appealClaim}
        isOpen={Boolean(appealClaim)}
        onClose={() => setAppealClaim(null)}
        onShowToast={onShowToast}
      />
    </div>
  );
}
