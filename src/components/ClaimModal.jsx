import React, { useEffect, useRef, useState } from 'react';
import { useEscapeKey } from '../lib/useEscapeKey.js';
import { claimRiskRuleLabel, riskLevelMeta } from '../lib/claimRisk.js';
import { isAiBusyMessage, tryAgainButtonClass } from '../lib/aiBusy.js';

const todayIso = () => new Date().toISOString().slice(0, 10);

const VISIT_TYPES = [
  'Office visit - new patient',
  'Office visit - follow-up',
  'Telehealth visit',
  'Urgent care visit',
  'Procedure or imaging',
];

export default function ClaimModal({ isOpen, onClose, onSubmitClaim, onShowToast }) {
  const [provider, setProvider] = useState('Cleveland Clinic Sports Medicine');
  const [cpt, setCpt] = useState('99214');
  const [billed, setBilled] = useState('185.00');
  const [icd, setIcd] = useState('M76.31');
  const [insurer, setInsurer] = useState('BlueCross BlueShield');
  const [visitType, setVisitType] = useState(VISIT_TYPES[1]);
  const [priorAuthOnFile, setPriorAuthOnFile] = useState(false);
  const [serviceDate, setServiceDate] = useState(todayIso);

  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState(null);
  const [riskResult, setRiskResult] = useState(null);
  const requestRef = useRef(null);

  useEscapeKey(onClose, isOpen);

  // Abort an in-flight risk check when the form closes.
  useEffect(() => () => requestRef.current?.abort(), []);

  if (!isOpen) return null;

  const resetRisk = () => {
    setRiskResult(null);
    setRiskError(null);
  };

  const handleCheckRisk = async () => {
    if (riskLoading) return;
    if (!cpt.trim() || !icd.trim()) {
      setRiskError('Enter a CPT code and an ICD-10 diagnosis code first.');
      return;
    }

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30_000);

    setRiskLoading(true);
    setRiskError(null);
    setRiskResult(null);

    try {
      const res = await fetch('/api/ai/claim-risk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          cpt: cpt.trim(),
          icd: icd.trim(),
          insurer: insurer.trim(),
          visitType,
          priorAuthOnFile,
          serviceDate,
        }),
      });

      if (res.status === 401) {
        throw new Error('Your session has expired. Please sign in again.');
      }
      if (res.status === 403) {
        throw new Error(
          'Only billing staff, doctors, and administrators can check claim risk.'
        );
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'The claim risk check could not run. Please try again.');
      }

      setRiskResult(data);
    } catch (err) {
      if (err?.name === 'AbortError') {
        if (timedOut) {
          setRiskError('The claim risk check took too long to respond. Please try again.');
        }
        return;
      }
      setRiskError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      clearTimeout(timeoutId);
      if (requestRef.current === controller) requestRef.current = null;
      setRiskLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmitClaim({
      title: `Claim · CPT ${cpt}`,
      cpt,
      billed: parseFloat(billed) || 185,
      icd,
      provider,
      insurer,
    });
    onClose();
  };

  const riskMeta = riskLevelMeta(riskResult?.riskLevel);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content !max-w-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="claim-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 flex justify-between items-center">
          <h3 id="claim-modal-title" className="font-bold text-base text-slate-900">
            Submit Electronic Insurance Claim (837P)
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="icon-btn"
            aria-label="Close claim form"
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
          <div>
            <label className="font-bold text-slate-700">Provider / Clinic</label>
            <input
              type="text"
              value={provider}
              onChange={(e) => {
                setProvider(e.target.value);
                resetRisk();
              }}
              className="input mt-1"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700">CPT Procedure</label>
              <input
                type="text"
                value={cpt}
                onChange={(e) => {
                  setCpt(e.target.value);
                  resetRisk();
                }}
                className="input mt-1 font-mono"
                required
              />
            </div>
            <div>
              <label className="font-bold text-slate-700">Billed Amount ($)</label>
              <input
                type="number"
                step="0.01"
                value={billed}
                onChange={(e) => setBilled(e.target.value)}
                className="input mt-1 font-mono"
                required
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-700">
              Diagnosis Justification (ICD-10)
            </label>
            <input
              type="text"
              value={icd}
              onChange={(e) => {
                setIcd(e.target.value);
                resetRisk();
              }}
              className="input mt-1 font-mono"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="claim-insurer" className="font-bold text-slate-700">
                Insurer
              </label>
              <input
                id="claim-insurer"
                type="text"
                value={insurer}
                onChange={(e) => {
                  setInsurer(e.target.value);
                  resetRisk();
                }}
                maxLength={200}
                className="input mt-1"
                required
              />
            </div>
            <div>
              <label htmlFor="claim-visit-type" className="font-bold text-slate-700">
                Visit type
              </label>
              <select
                id="claim-visit-type"
                value={visitType}
                onChange={(e) => {
                  setVisitType(e.target.value);
                  resetRisk();
                }}
                className="select mt-1"
              >
                {VISIT_TYPES.map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label htmlFor="claim-service-date" className="font-bold text-slate-700">
                Service date
              </label>
              <input
                id="claim-service-date"
                type="date"
                value={serviceDate}
                onChange={(e) => {
                  setServiceDate(e.target.value);
                  resetRisk();
                }}
                className="input mt-1 font-mono"
                required
              />
            </div>
            <label className="flex items-center gap-2 font-bold text-slate-700 pb-2">
              <input
                type="checkbox"
                checked={priorAuthOnFile}
                onChange={(e) => {
                  setPriorAuthOnFile(e.target.checked);
                  resetRisk();
                }}
                className="accent-blue-600"
              />
              Prior authorization on file
            </label>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={handleCheckRisk}
              disabled={riskLoading || !cpt.trim() || !icd.trim()}
              className="btn btn-secondary w-full text-xs"
            >
              {riskLoading ? (
                <>
                  <i className="fa-solid fa-circle-notch fa-spin mr-1.5" aria-hidden="true" />
                  Checking claim risk…
                </>
              ) : (
                <>
                  <i className="fa-solid fa-shield-halved mr-1.5" aria-hidden="true" />
                  Check risk
                </>
              )}
            </button>
          </div>

          {riskError && (
            <div
              role="alert"
              className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1"
            >
              <p>{riskError}</p>
              {isAiBusyMessage(riskError) && (
                <button type="button" onClick={handleCheckRisk} className={tryAgainButtonClass}>
                  <i className="fa-solid fa-rotate-right mr-1" aria-hidden="true" />
                  Try again
                </button>
              )}
            </div>
          )}

          {riskResult && (
            <div className="p-3 rounded-xl border border-slate-200 space-y-2" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`badge border ${riskMeta.badgeClass}`}>
                  {riskMeta.label}
                </span>
                <span className="text-[10px] text-slate-500">{riskMeta.description}</span>
              </div>

              {riskResult.issues?.length ? (
                <ul className="space-y-2">
                  {riskResult.issues.map((issue, index) => (
                    <li
                      key={`claim-risk-${issue.rule}-${index}`}
                      className="p-2 bg-slate-50 rounded-lg"
                    >
                      <p className="font-bold text-slate-800">
                        {claimRiskRuleLabel(issue.rule)}
                      </p>
                      <p className="text-slate-700 mt-0.5 leading-relaxed">
                        {issue.explanation}
                      </p>
                      <p className="text-emerald-800 mt-1 leading-relaxed">
                        <span className="font-bold">Suggested fix: </span>
                        {issue.suggestedFix}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-600">
                  No rule issues were found in this draft.
                </p>
              )}

              <p className="text-[10px] text-slate-500 border-t border-slate-200 pt-2">
                {riskResult.label || 'AI and rule-based check. Verify with the payer before submitting.'}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary text-xs">
              <i className="fa-solid fa-paper-plane mr-1.5" />
              Transmit 837P Claim
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
