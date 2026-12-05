import React, { useRef, useState } from 'react';
import { useEscapeKey } from '../lib/useEscapeKey.js';

export default function LabUploadModal({ isOpen, onClose, onShowToast }) {
  const [fileName, setFileName] = useState('');
  const inputRef = useRef(null);

  useEscapeKey(onClose, isOpen);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setFileName(file ? file.name : '');
  };

  const handleSimulateUpload = () => {
    if (!fileName) return;
    onClose();
    setFileName('');
    onShowToast?.(
      `"${fileName}" accepted. Text extraction is simulated in this trial — sample data only.`,
      'info'
    );
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content !max-w-md p-5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lab-upload-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start gap-3 pb-3 border-b border-slate-100 mb-4">
          <h2 id="lab-upload-title" className="font-bold text-base text-slate-900">
            Import External Lab / Clinical PDF
          </h2>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="Close">
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <label
          htmlFor="lab-file"
          className="block text-center p-6 border-2 border-dashed border-slate-300 rounded-xl hover:border-blue-500 focus-within:border-blue-500 cursor-pointer transition"
        >
          <i className="fa-solid fa-file-pdf text-rose-500 text-3xl mb-2" aria-hidden="true" />
          <span className="block text-xs font-bold text-slate-800">
            Choose a Quest / Labcorp PDF
          </span>
          <span className="block text-[11px] text-slate-500 mt-1">
            {fileName || 'PDF only · the trial does not store or transmit the file'}
          </span>
          <input
            ref={inputRef}
            id="lab-file"
            type="file"
            accept="application/pdf"
            className="sr-only"
            onChange={handleFileChange}
          />
        </label>

        <p className="text-[11px] text-slate-500 mt-2">
          <i className="fa-solid fa-circle-info mr-1" aria-hidden="true" />
          OCR parsing is not implemented in this trial. Uploading only records the file name in
          this session.
        </p>

        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="btn btn-secondary text-xs flex-1">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSimulateUpload}
            disabled={!fileName}
            className="btn btn-primary text-xs flex-1"
          >
            Simulate Upload
          </button>
        </div>
      </div>
    </div>
  );
}
