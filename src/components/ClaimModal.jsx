import React, { useState } from 'react';
import { useEscapeKey } from '../lib/useEscapeKey.js';

export default function ClaimModal({ isOpen, onClose, onSubmitClaim, onShowToast }) {
  const [provider, setProvider] = useState('Cleveland Clinic Sports Medicine');
  const [cpt, setCpt] = useState('99214');
  const [billed, setBilled] = useState('185.00');
  const [icd, setIcd] = useState('M76.31 (Right IT Band)');

  useEscapeKey(onClose, isOpen);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmitClaim({
      title: `Claim · CPT ${cpt}`,
      cpt,
      billed: parseFloat(billed) || 185,
      icd,
      provider,
    });
    onClose();
  };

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
              onChange={(e) => setProvider(e.target.value)}
              className="w-full mt-1 p-2 border border-slate-200 rounded-lg"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700">CPT Procedure</label>
              <input
                type="text"
                value={cpt}
                onChange={(e) => setCpt(e.target.value)}
                className="w-full mt-1 p-2 border border-slate-200 rounded-lg font-mono"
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
                className="w-full mt-1 p-2 border border-slate-200 rounded-lg font-mono"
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
              onChange={(e) => setIcd(e.target.value)}
              className="w-full mt-1 p-2 border border-slate-200 rounded-lg"
              required
            />
          </div>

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
