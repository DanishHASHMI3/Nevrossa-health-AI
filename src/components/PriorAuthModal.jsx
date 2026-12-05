import React from 'react';
import { useEscapeKey } from '../lib/useEscapeKey.js';

export default function PriorAuthModal({ isOpen, onClose, onShowToast }) {
  useEscapeKey(onClose, isOpen);

  if (!isOpen) return null;

  const letterText = `TO: BlueCross Medical Review Department
RE: Prior Authorization Request — Diagnostic Knee MRI (CPT 73721)
PATIENT: Alex Morgan (#NV-2847193) · DOB: 1994-06-12
ORDERING PHYSICIAN: Dr. Sarah Chen, MD (Cleveland Clinic Sports Medicine)

CLINICAL JUSTIFICATION:
Patient exhibits persistent, recalcitrant right lateral joint-line pain failing 6 weeks of conservative treatment, physical therapy, and Zone 2 volume restriction. Physical exam reveals positive Ober test and focal tenderness over the lateral femoral epicondyle.

Differential diagnosis includes recalcitrant ITB friction syndrome vs. high-grade lateral meniscal tear. High-resolution diagnostic MRI without contrast is medically necessary to establish definitive treatment and determine surgical necessity.`;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(letterText);
        onShowToast?.('Prior authorization draft copied to clipboard.', 'success');
        return;
      }
      throw new Error('Clipboard unavailable');
    } catch {
      onShowToast?.('Could not access the clipboard. Select the text and copy it manually.', 'error');
    }
  };

  const handleTransmit = () => {
    onClose();
    onShowToast?.('Sample data only: no transmission was sent to an insurer.', 'info');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content !max-w-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prior-auth-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 flex justify-between items-start gap-3">
          <h2 id="prior-auth-title" className="font-bold text-base text-slate-900 flex items-center gap-2">
            <i className="fa-solid fa-file-signature text-blue-600" aria-hidden="true" />
            Prior Authorization Draft (Sample)
          </h2>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="Close">
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <p className="text-slate-600">
            Pre-filled sample letter for <strong>BlueCross BlueShield PPO</strong> based on the
            sample knee injury case.
          </p>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[11px] text-slate-800 whitespace-pre-line leading-relaxed max-h-64 overflow-y-auto">
            {letterText}
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t">
            <button type="button" onClick={handleCopy} className="btn btn-secondary text-xs">
              <i className="fa-solid fa-copy" aria-hidden="true" />
              Copy
            </button>
            <button type="button" onClick={handleTransmit} className="btn btn-primary text-xs">
              <i className="fa-solid fa-paper-plane" aria-hidden="true" />
              Close Draft
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
