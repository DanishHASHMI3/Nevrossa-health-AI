import React from 'react';
import { useEscapeKey } from '../lib/useEscapeKey.js';

export default function TelehealthModal({ isOpen, onClose, onShowToast }) {
  useEscapeKey(onClose, isOpen);

  if (!isOpen) return null;

  const handleEndCall = () => {
    onClose();
    onShowToast('Telehealth session concluded & SOAP note generated', 'success');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content !max-w-3xl overflow-hidden bg-slate-950 text-white"
        role="dialog"
        aria-modal="true"
        aria-labelledby="telehealth-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
            <h3 id="telehealth-modal-title" className="font-bold text-sm text-white">
              Trial Video Call · sample data only
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1"
            aria-label="Close video call"
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 bg-slate-950">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
            {/* Remote Video Stream */}
            <div className="relative bg-slate-900 rounded-xl h-60 flex items-center justify-center border border-slate-800 overflow-hidden">
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-blue-600 text-white font-bold text-xl flex items-center justify-center mx-auto mb-2 shadow-lg">
                  SC
                </div>
                <p className="text-white text-xs font-bold">Dr. Sarah Chen, MD</p>
                <p className="text-[10px] text-emerald-400">
                  Trial video session · do not enter real patient information
                </p>
              </div>
              <div className="absolute bottom-2 left-2 bg-black/60 px-2 py-0.5 rounded text-[10px] text-white font-mono">
                Cleveland Clinic · 1080p 60fps
              </div>
            </div>

            {/* Local Video Stream */}
            <div className="relative bg-slate-900 rounded-xl h-60 flex items-center justify-center border border-slate-800 overflow-hidden">
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-teal-500 text-white font-bold text-xl flex items-center justify-center mx-auto mb-2 shadow-lg">
                  AM
                </div>
                <p className="text-white text-xs font-bold">You (Alex Morgan)</p>
                <p className="text-[10px] text-slate-400">Live Telemetry Overlaid</p>
              </div>
              <div className="absolute bottom-2 left-2 bg-emerald-600/80 px-2.5 py-0.5 rounded text-[10px] text-white font-mono">
                BPM: 54 · SpO₂: 98%
              </div>
            </div>
          </div>

          {/* Call Controls */}
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onShowToast('Microphone toggled', 'info')}
              className="w-10 h-10 rounded-full bg-slate-800 text-white flex items-center justify-center hover:bg-slate-700 transition"
              title="Toggle microphone"
              aria-label="Toggle microphone"
            >
              <i className="fa-solid fa-microphone" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onShowToast('Camera toggled', 'info')}
              className="w-10 h-10 rounded-full bg-slate-800 text-white flex items-center justify-center hover:bg-slate-700 transition"
              title="Toggle camera"
              aria-label="Toggle camera"
            >
              <i className="fa-solid fa-video" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                onShowToast('Diagnostic telemetry shared with provider', 'info')
              }
              className="w-10 h-10 rounded-full bg-slate-800 text-white flex items-center justify-center hover:bg-slate-700 transition"
              title="Share telemetry"
              aria-label="Share telemetry"
            >
              <i className="fa-solid fa-desktop" aria-hidden="true" />
            </button>
            <button type="button"
              onClick={handleEndCall}
              className="btn btn-danger text-xs !py-2.5 !px-5 font-bold"
            >
              <i className="fa-solid fa-phone-slash mr-1.5" />
              End Consultation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
