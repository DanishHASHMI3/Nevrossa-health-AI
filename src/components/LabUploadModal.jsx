import React from 'react';

export default function LabUploadModal({ isOpen, onClose, onShowToast }) {
  if (!isOpen) return null;

  const handleSimulateUpload = () => {
    onClose();
    onShowToast('Lab PDF uploaded & OCR parsed into biomarker ledger', 'success');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content !max-w-md p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
          <h3 className="font-bold text-base text-slate-900">
            Import External Lab / Clinical PDF
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="text-center p-6 border-2 border-dashed border-slate-300 rounded-xl hover:border-blue-500 cursor-pointer transition">
          <i className="fa-solid fa-file-pdf text-rose-500 text-3xl mb-2" />
          <p className="text-xs font-bold text-slate-800">
            Drag & Drop Quest / Labcorp PDF Here
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Automatic OCR & Biomarker Indexing
          </p>
        </div>

        <div className="mt-4 flex gap-2">
          <button onClick={onClose} className="btn btn-secondary text-xs flex-1">
            Cancel
          </button>
          <button
            onClick={handleSimulateUpload}
            className="btn btn-primary text-xs flex-1"
          >
            Simulate Upload & OCR
          </button>
        </div>
      </div>
    </div>
  );
}
