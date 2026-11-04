import React from 'react';

export default function PriorAuthModal({ isOpen, onClose, onShowToast }) {
  if (!isOpen) return null;

  const letterText = `TO: BlueCross Medical Review Department
RE: Prior Authorization Request — Diagnostic Knee MRI (CPT 73721)
PATIENT: Alex Morgan (#NV-2847193) · DOB: 1994-06-12
ORDERING PHYSICIAN: Dr. Sarah Chen, MD (Cleveland Clinic Sports Medicine)

CLINICAL JUSTIFICATION:
Patient exhibits persistent, recalcitrant right lateral joint-line pain failing 6 weeks of conservative treatment, physical therapy, and Zone 2 volume restriction. Physical exam reveals positive Ober test and focal tenderness over the lateral femoral epicondyle.

Differential diagnosis includes recalcitrant ITB friction syndrome vs. high-grade lateral meniscal tear. High-resolution diagnostic MRI without contrast is medically necessary to establish definitive treatment and determine surgical necessity.`;

  const handleCopy = () => {
    navigator.clipboard.writeText(letterText);
    onShowToast('Prior authorization draft copied to clipboard', 'info');
  };

  const handleTransmit = () => {
    onClose();
    onShowToast('Prior authorization electronically transmitted to clearinghouse', 'success');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content !max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 flex justify-between items-center">
          <h3 className="font-bold text-base text-slate-900 flex items-center">
            <i className="fa-solid fa-file-signature text-blue-600 mr-2" />
            AI Prior Authorization Generator
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <p className="text-slate-600">
            Synthesized for <strong>BlueCross BlueShield PPO</strong> based on persistent right knee ITB symptoms:
          </p>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[11px] text-slate-800 whitespace-pre-line leading-relaxed max-h-64 overflow-y-auto">
            {letterText}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <button
              onClick={handleCopy}
              className="btn btn-secondary text-xs"
            >
              <i className="fa-solid fa-copy mr-1.5" />
              Copy
            </button>
            <button
              onClick={handleTransmit}
              className="btn btn-primary text-xs"
            >
              <i className="fa-solid fa-paper-plane mr-1.5" />
              Transmit to Insurer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
