import React, { useState, useEffect } from 'react';

export default function SoapEncounterModal({
  isOpen,
  onClose,
  encounterToView,
  onSaveEncounter,
  onShowToast,
}) {
  const [title, setTitle] = useState('Clinical Evaluation · Sports Health');
  const [provider, setProvider] = useState('Dr. Sarah Chen, MD');
  const [subj, setSubj] = useState(
    'Patient presents complaining of right knee pain during descent.'
  );
  const [obj, setObj] = useState(
    'RHR 54, BP 118/76. Ober test positive. Trendelenburg negative.'
  );
  const [icd, setIcd] = useState('M76.31');
  const [cpt, setCpt] = useState('99214');
  const [plan, setPlan] = useState(
    'IT-band friction syndrome. Prescribe Zone 2 restriction and physical therapy.'
  );

  useEffect(() => {
    if (!encounterToView) {
      setTitle('Clinical Evaluation · Sports Health');
      setProvider('Dr. Sarah Chen, MD');
      setSubj('Patient presents complaining of right knee pain during descent.');
      setObj('RHR 54, BP 118/76. Ober test positive. Trendelenburg negative.');
      setIcd('M76.31');
      setCpt('99214');
      setPlan('IT-band friction syndrome. Prescribe Zone 2 restriction and physical therapy.');
    }
  }, [encounterToView]);

  if (!isOpen) return null;

  const handleAiAutoFill = () => {
    setIcd('M76.31 (IT Band Syndrome, Right)');
    setCpt('99214 (Level 4 Established Visit)');
    onShowToast('ICD-10 and CPT codes determined by AI', 'success');
  };

  const handleSave = (e) => {
    e.preventDefault();
    onSaveEncounter({
      title,
      provider,
      cpt,
      icd,
      soap: {
        subjective: subj,
        objective: obj,
        assessment: 'Clinical analysis complete.',
        plan,
      },
    });
    onClose();
  };

  // View existing mode
  if (encounterToView) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div
          className="modal-content"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-5 border-b border-slate-100 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-base text-slate-900">
                {encounterToView.title}
              </h3>
              <p className="text-xs text-slate-500">
                {encounterToView.provider} · {encounterToView.date}
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 p-1"
            >
              <i className="fa-solid fa-xmark" />
            </button>
          </div>

          <div className="p-5 space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 rounded-xl font-mono">
              <div>
                <span className="text-slate-400">CPT:</span>{' '}
                <strong>{encounterToView.cpt}</strong>
              </div>
              <div>
                <span className="text-slate-400">ICD:</span>{' '}
                <strong>{encounterToView.icd}</strong>
              </div>
              <div>
                <span className="text-slate-400">Patient Copay:</span>{' '}
                <strong className="text-emerald-700">
                  ${encounterToView.patientPay || 37}
                </strong>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl">
              <p className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1">
                Subjective
              </p>
              <p className="text-slate-700 leading-relaxed">
                {encounterToView.soap?.subjective}
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl">
              <p className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1">
                Objective
              </p>
              <p className="text-slate-700 leading-relaxed">
                {encounterToView.soap?.objective}
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl">
              <p className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1">
                Assessment
              </p>
              <p className="text-slate-700 leading-relaxed">
                {encounterToView.soap?.assessment}
              </p>
            </div>

            <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl">
              <p className="font-bold text-blue-900 uppercase text-[10px] tracking-wider mb-1">
                Plan & Orders
              </p>
              <p className="text-blue-950 leading-relaxed">
                {encounterToView.soap?.plan}
              </p>
            </div>

            <div className="flex justify-between items-center pt-2">
              <span className="text-[11px] text-slate-400 font-mono">
                Cryptographic Signature: #SHA256-48c9e7b1
              </span>
              <button
                onClick={() =>
                  onShowToast('Encounter PDF generated and downloaded', 'success')
                }
                className="btn btn-primary text-xs"
              >
                <i className="fa-solid fa-download mr-1.5" />
                Download FHIR PDF
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Create new mode
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 flex justify-between items-center">
          <h3 className="font-bold text-base text-slate-900 flex items-center">
            <i className="fa-solid fa-file-waveform text-blue-600 mr-2" />
            Create New Clinical SOAP Encounter
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 text-xs">
          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center justify-between">
            <span className="text-blue-900 font-medium">
              <i className="fa-solid fa-robot mr-1.5 text-blue-600" />
              Nevrossa Neural Coding: Type your clinical findings and click AI Auto-Fill to populate ICD-10 and CPT codes.
            </span>
            <button
              type="button"
              onClick={handleAiAutoFill}
              className="btn btn-primary text-xs !py-1"
            >
              AI Auto-Fill
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700">Visit Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full mt-1 p-2 border border-slate-200 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="font-bold text-slate-700">Attending Provider</label>
              <input
                type="text"
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full mt-1 p-2 border border-slate-200 rounded-lg"
                required
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-700">
              Subjective (Chief Complaint & History)
            </label>
            <textarea
              rows={2}
              value={subj}
              onChange={(e) => setSubj(e.target.value)}
              className="w-full mt-1 p-2 border border-slate-200 rounded-lg"
              required
            />
          </div>

          <div>
            <label className="font-bold text-slate-700">
              Objective (Vitals, Tests, Biomechanics)
            </label>
            <textarea
              rows={2}
              value={obj}
              onChange={(e) => setObj(e.target.value)}
              className="w-full mt-1 p-2 border border-slate-200 rounded-lg"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700">ICD-10 Code(s)</label>
              <input
                type="text"
                value={icd}
                onChange={(e) => setIcd(e.target.value)}
                className="w-full mt-1 p-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700">CPT Procedure Code</label>
              <input
                type="text"
                value={cpt}
                onChange={(e) => setCpt(e.target.value)}
                className="w-full mt-1 p-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-700">Assessment & Plan (Rx)</label>
            <textarea
              rows={2}
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
              className="w-full mt-1 p-2 border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              <i className="fa-solid fa-signature mr-1.5" />
              Sign & Save Record
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
