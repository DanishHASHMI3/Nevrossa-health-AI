import React, { useState, useEffect, useRef } from 'react';
import { useEscapeKey } from '../lib/useEscapeKey.js';

const CONFIDENCE_BADGE = {
  high: 'bg-emerald-50 text-emerald-700',
  medium: 'bg-amber-50 text-amber-700',
  low: 'bg-rose-50 text-rose-700',
};

const confidenceBadge = (confidence) =>
  CONFIDENCE_BADGE[confidence] || 'bg-slate-100 text-slate-600';

export default function SoapEncounterModal({
  isOpen,
  onClose,
  encounterToView,
  onSaveEncounter,
  onShowToast,
}) {
  // ---- Shared form fields ----
  const [title, setTitle] = useState('Clinical Evaluation · Sports Health');
  const [provider, setProvider] = useState('Dr. Sarah Chen, MD');
  const [icd, setIcd] = useState('M76.31');
  const [cpt, setCpt] = useState('99214');

  // ---- AI SOAP note state (create mode) ----
  const [visitDetails, setVisitDetails] = useState('');
  const [soap, setSoap] = useState({
    subjective: '',
    objective: '',
    assessment: '',
    plan: '',
  });
  const [soapLabel, setSoapLabel] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [aiMeta, setAiMeta] = useState(null);

  // ---- AI coding suggestions state ----
  const [codingResult, setCodingResult] = useState(null);
  const [codingLoading, setCodingLoading] = useState(false);
  const [codingError, setCodingError] = useState(null);
  const [codingDecisions, setCodingDecisions] = useState({});

  // ---- Voice dictation state (same rules as the chatbot) ----
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState(null);
  const recognitionRef = useRef(null);

  const MIC_UNAVAILABLE = 'Microphone is not available. You can type your visit details instead.';

  // ---- Reset create-mode state when a new encounter is opened ----
  useEffect(() => {
    if (!encounterToView) {
      setTitle('Clinical Evaluation · Sports Health');
      setProvider('Dr. Sarah Chen, MD');
      setIcd('M76.31');
      setCpt('99214');
      setVisitDetails('');
      setSoap({ subjective: '', objective: '', assessment: '', plan: '' });
      setSoapLabel('');
      setGenerated(false);
      setAiError(null);
      setAiMeta(null);
      setCodingResult(null);
      setCodingLoading(false);
      setCodingError(null);
      setCodingDecisions({});
    }
  }, [encounterToView]);

  useEscapeKey(onClose, isOpen);

  if (!isOpen) return null;

  /** Voice dictation — microphone permission is requested only when the button is pressed,
   * exactly like the chatbot. If it fails for any reason, typing still works. */
  const toggleDictation = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceNotice(MIC_UNAVAILABLE);
      onShowToast?.(MIC_UNAVAILABLE, 'info');
      return;
    }

    try {
      const recognition = new Recognition();
      recognition.lang = navigator.language || 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceNotice(null);
      };

      recognition.onresult = (event) => {
        let interim = '';
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const transcript = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalTranscript += transcript;
          else interim += transcript;
        }
        if (finalTranscript.trim()) {
          // Stop first so a trailing result cannot append again.
          recognitionRef.current?.stop();
          setVisitDetails((prev) => (prev ? `${prev} ` : '') + finalTranscript.trim());
        } else if (interim) {
          setVisitDetails((prev) => (prev ? `${prev} ` : '') + interim);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        setVoiceNotice(MIC_UNAVAILABLE);
      };

      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setVoiceNotice(MIC_UNAVAILABLE);
      setIsListening(false);
    }
  };

  const handleGenerate = async () => {
    if (!visitDetails.trim() || generating) return;

    setGenerating(true);
    setAiError(null);
    setSoap({ subjective: '', objective: '', assessment: '', plan: '' });
    setGenerated(false);
    setCodingResult(null);
    setCodingError(null);
    setCodingDecisions({});

    try {
      const res = await fetch('/api/ai/soap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitDetails: visitDetails.trim() }),
      });

      if (res.status === 401) {
        throw new Error('Your session has expired. Please sign in again.');
      }
      if (res.status === 403) {
        throw new Error('Only doctors and administrators can generate SOAP notes.');
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'The SOAP note engine could not generate a note. Please try again.');
      }

      setSoap(data.note || {});
      setSoapLabel(data.label || '');
      setAiMeta(data.meta || null);
      setGenerated(true);
      onShowToast('SOAP note draft generated — review and edit before saving.', 'success');
    } catch (err) {
      setAiError(err?.message || 'Something went wrong. Please try again.');
      onShowToast(err?.message || 'Could not generate the SOAP note.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerate = async () => {
    if (!visitDetails.trim()) return;
    setAiError(null);
    await handleGenerate();
  };

  const buildCodingNote = () =>
    [
      `Subjective: ${soap.subjective || 'not provided'}`,
      `Objective: ${soap.objective || 'not provided'}`,
      `Assessment: ${soap.assessment || 'not provided'}`,
      `Plan: ${soap.plan || 'not provided'}`,
    ].join('\n\n');

  const handleSuggestCodes = async () => {
    if (!generated || codingLoading) return;

    setCodingLoading(true);
    setCodingError(null);

    try {
      const res = await fetch('/api/ai/coding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: buildCodingNote() }),
      });

      if (res.status === 401) {
        throw new Error('Your session has expired. Please sign in again.');
      }
      if (res.status === 403) {
        throw new Error(
          'Only doctors, billing staff, and administrators can request coding suggestions.'
        );
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error || 'The coding assistant could not suggest codes. Please try again.'
        );
      }

      setCodingResult(data);
      setCodingDecisions({});
      onShowToast(
        'Coding suggestions generated — a certified coder must review before billing.',
        'success'
      );
    } catch (err) {
      setCodingError(err?.message || 'Something went wrong. Please try again.');
      onShowToast(err?.message || 'Could not generate coding suggestions.', 'error');
    } finally {
      setCodingLoading(false);
    }
  };

  const codingKey = (type, index) => `${type}:${index}`;

  const decideCode = (key, decision) => {
    setCodingDecisions((prev) => ({ ...prev, [key]: decision }));
  };

  const acceptedCodes = [];
  if (codingResult) {
    for (const type of ['icd10', 'cpt']) {
      (codingResult[type] || []).forEach((item, index) => {
        if (codingDecisions[codingKey(type, index)] === 'accepted') {
          acceptedCodes.push({ ...item, type });
        }
      });
    }
  }

  const handleCopyAccepted = () => {
    if (acceptedCodes.length === 0) return;

    const icdLines = acceptedCodes
      .filter((item) => item.type === 'icd10')
      .map((item) => `${item.code} — ${item.description}`);
    const cptLines = acceptedCodes
      .filter((item) => item.type === 'cpt')
      .map((item) => `${item.code} — ${item.description}`);

    const text = [
      'ICD-10-CM:',
      ...(icdLines.length ? icdLines : ['none accepted']),
      'CPT:',
      ...(cptLines.length ? cptLines : ['none accepted']),
      '',
      'AI suggestion. A certified coder must review before billing.',
    ].join('\n');

    navigator.clipboard?.writeText(text).then(
      () => onShowToast('Accepted codes copied to clipboard.', 'success'),
      () => onShowToast('Could not copy to clipboard.', 'error')
    );
  };

  const handleCopy = () => {
    if (!generated) return;
    const text = [
      `Subjective:
${soap.subjective}`,
      `Objective:
${soap.objective}`,
      `Assessment:
${soap.assessment}`,
      `Plan:
${soap.plan}`,
    ].join('\r\n\r\n');
    navigator.clipboard?.writeText(text).then(
      () => onShowToast('SOAP note copied to clipboard.', 'success'),
      () => onShowToast('Could not copy to clipboard.', 'error'),
    );
  };

  const handleSave = (e) => {
    e.preventDefault();
    onSaveEncounter({
      title,
      provider,
      cpt,
      icd,
      soap,
      soapStatus: 'reviewed',
      status: 'Signed & Completed',
    });
    onClose();
  };

  // ---- View existing encounter ----
  if (encounterToView) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div
          className="modal-content"
          role="dialog"
          aria-modal="true"
          aria-labelledby="soap-view-title"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-5 border-b border-slate-100 flex justify-between items-center">
            <div>
              <h3 id="soap-view-title" className="font-bold text-base text-slate-900">
                {encounterToView.title}
              </h3>
              <p className="text-xs text-slate-500">
                {encounterToView.provider} · {encounterToView.date}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="icon-btn"
              aria-label="Close encounter"
            >
              <i className="fa-solid fa-xmark" aria-hidden="true" />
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

            {encounterToView.soapStatus === 'draft' && (
              <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg">
                <p className="text-[11px] font-semibold text-amber-800">
                  <i className="fa-solid fa-circle-info mr-1" />
                  AI draft — not yet reviewed by a clinician.
                </p>
              </div>
            )}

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
              <button type="button"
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

  // ---- Create new encounter ----
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="soap-create-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 flex justify-between items-center">
          <h3 id="soap-create-title" className="font-bold text-base text-slate-900 flex items-center">
            <i className="fa-solid fa-file-waveform text-blue-600 mr-2" aria-hidden="true" />
            Create New Clinical SOAP Encounter
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="icon-btn"
            aria-label="Close encounter form"
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <form className="p-5 space-y-4 text-xs" onSubmit={handleSave}>
          {/* Visit details input — the source for the AI SOAP note */}
          <div>
            <label className="font-bold text-slate-700 flex items-center gap-2">
              Visit Details
              <span className="text-slate-400 font-normal">(chief complaint, history, vitals, exam findings)</span>
            </label>
            <div className="mt-1 flex gap-2">
              <textarea
                rows={4}
                value={visitDetails}
                onChange={(e) => setVisitDetails(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleGenerate();
                  }
                }}
                maxLength={4000}
                className="flex-1 w-full mt-1 p-2 border border-slate-200 rounded-lg resize-y"
                placeholder="Type the visit details here, or use voice dictation…"
                aria-label="Visit details for SOAP note"
              />
              <button
                type="button"
                onClick={toggleDictation}
                className={`voice-btn flex items-center justify-center w-11 h-11 rounded-lg border ${
                  isListening ? 'listening border-rose-400 bg-rose-50' : 'border-slate-200 bg-white'
                }`}
                title={isListening ? 'Stop dictation' : 'Dictate visit details'}
                aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
              >
                <i className={`fa-solid ${isListening ? 'fa-microphone-slash' : 'fa-microphone'}`} />
              </button>
            </div>
            {voiceNotice && (
              <p className="mt-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                {voiceNotice}
              </p>
            )}
            <div className="flex justify-between mt-1">
              <p className="text-[10px] text-slate-400">Press Enter to generate · max 4,000 characters</p>
              <p className="text-[10px] text-slate-400">
                {visitDetails.length}/4000
              </p>
            </div>
          </div>

          {/* AI-generated SOAP note section */}
          {generated && soapLabel && (
            <div className="p-4 border border-blue-200 rounded-xl bg-blue-50/60 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-blue-900 text-xs flex items-center gap-1.5">
                    <i className="fa-solid fa-robot text-blue-600" />
                    AI-Generated SOAP Note
                  </p>
                  <p className="text-[11px] text-amber-800 mt-1 font-medium flex items-center gap-1">
                    <i className="fa-solid fa-triangle-exclamation" />
                    {soapLabel}
                  </p>
                </div>
                {aiMeta && (
                  <span className="text-[10px] text-slate-500 font-mono whitespace-nowrap">
                    {aiMeta.latencyMs}ms · {aiMeta.modelId}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2">
                <div>
                  <label className="font-bold text-slate-700 uppercase text-[10px] tracking-wider block mb-0.5">
                    Subjective (S)
                  </label>
                  <textarea
                    rows={2}
                    value={soap.subjective}
                    onChange={(e) => setSoap((s) => ({ ...s, subjective: e.target.value }))}
                    className="w-full p-2 border border-slate-200 rounded-lg resize-y"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 uppercase text-[10px] tracking-wider block mb-0.5">
                    Objective (O)
                  </label>
                  <textarea
                    rows={2}
                    value={soap.objective}
                    onChange={(e) => setSoap((s) => ({ ...s, objective: e.target.value }))}
                    className="w-full p-2 border border-slate-200 rounded-lg resize-y"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 uppercase text-[10px] tracking-wider block mb-0.5">
                    Assessment (A)
                  </label>
                  <textarea
                    rows={2}
                    value={soap.assessment}
                    onChange={(e) => setSoap((s) => ({ ...s, assessment: e.target.value }))}
                    className="w-full p-2 border border-slate-200 rounded-lg resize-y"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 uppercase text-[10px] tracking-wider block mb-0.5">
                    Plan (P)
                  </label>
                  <textarea
                    rows={2}
                    value={soap.plan}
                    onChange={(e) => setSoap((s) => ({ ...s, plan: e.target.value }))}
                    className="w-full p-2 border border-slate-200 rounded-lg resize-y"
                  />
                </div>
              </div>

              {aiError && (
                <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1">
                  {aiError}
                </p>
              )}

              {/* AI medical coding suggestions — drafts only, never billed */}
              <div className="pt-3 border-t border-blue-200 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-700 text-xs flex items-center gap-1.5">
                      <i className="fa-solid fa-code text-blue-600" aria-hidden="true" />
                      Medical Coding Suggestions
                    </p>
                    <p className="text-[10px] text-slate-500">
                      AI suggestion. A certified coder must review before billing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSuggestCodes}
                    disabled={codingLoading}
                    className="btn btn-secondary text-xs"
                  >
                    {codingLoading ? (
                      <>
                        <i className="fa-solid fa-circle-notch fa-spin mr-1.5" />
                        Suggesting codes…
                      </>
                    ) : (
                      <>
                        <i className="fa-solid fa-wand-magic-sparkles mr-1.5" />
                        Suggest codes
                      </>
                    )}
                  </button>
                </div>

                {codingError && (
                  <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1">
                    {codingError}
                  </p>
                )}

                {codingResult && (
                  <div className="space-y-3">
                    {codingResult.icd10?.length === 0 && codingResult.cpt?.length === 0 ? (
                      <p className="p-3 text-[11px] text-slate-500 bg-white border border-slate-200 rounded-xl">
                        No codes were suggested from this note. Add more documentation and try again.
                      </p>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                        <table className="w-full text-left text-xs">
                          <caption className="sr-only">
                            AI-suggested ICD-10-CM and CPT codes with confidence and supporting text
                          </caption>
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                              <th scope="col" className="py-2 px-3">Type</th>
                              <th scope="col" className="py-2 px-3">Code</th>
                              <th scope="col" className="py-2 px-3">Description</th>
                              <th scope="col" className="py-2 px-3">Confidence</th>
                              <th scope="col" className="py-2 px-3">Supporting reason</th>
                              <th scope="col" className="py-2 px-3">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {['icd10', 'cpt'].flatMap((type) =>
                              (codingResult[type] || []).map((item, index) => {
                                const key = codingKey(type, index);
                                const decision = codingDecisions[key];
                                return (
                                  <tr
                                    key={key}
                                    className={decision === 'rejected' ? 'opacity-50' : ''}
                                  >
                                    <td className="py-2.5 px-3 font-mono text-[10px] uppercase text-slate-500">
                                      {type === 'icd10' ? 'ICD-10' : 'CPT'}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                                      {item.code}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-600">
                                      {item.description}
                                      {!item.verified && (
                                        <span className="block mt-0.5 text-[10px] font-semibold text-amber-700">
                                          {item.verificationNote ||
                                            'unverified, check an official code set'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <span className={`badge ${confidenceBadge(item.confidence)}`}>
                                        {item.confidence}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-500">{item.reason}</td>
                                    <td className="py-2.5 px-3">
                                      <div className="flex gap-1">
                                        <button
                                          type="button"
                                          onClick={() => decideCode(key, 'accepted')}
                                          className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition ${
                                            decision === 'accepted'
                                              ? 'bg-emerald-600 text-white border-emerald-600'
                                              : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                                          }`}
                                        >
                                          Accept
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => decideCode(key, 'rejected')}
                                          className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition ${
                                            decision === 'rejected'
                                              ? 'bg-rose-600 text-white border-rose-600'
                                              : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                                          }`}
                                        >
                                          Reject
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {codingResult.documentationGaps?.length > 0 && (
                      <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg">
                        <p className="text-[11px] font-semibold text-amber-800 mb-1">
                          Documentation needed for higher-specificity codes
                        </p>
                        <ul className="list-disc pl-4 text-[11px] text-amber-900 space-y-0.5">
                          {codingResult.documentationGaps.map((gap, index) => (
                            <li key={`gap-${index}`}>{gap}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-slate-700 text-[11px]">
                          Accepted codes ({acceptedCodes.length})
                        </p>
                        <button
                          type="button"
                          onClick={handleCopyAccepted}
                          disabled={acceptedCodes.length === 0}
                          className="btn btn-secondary text-[10px]"
                        >
                          <i className="fa-solid fa-copy mr-1" />
                          Copy
                        </button>
                      </div>

                      {acceptedCodes.length === 0 ? (
                        <p className="text-[11px] text-slate-500 mt-1">No codes accepted yet.</p>
                      ) : (
                        <ul className="mt-1 space-y-0.5">
                          {acceptedCodes.map((item, index) => (
                            <li
                              key={`${item.type}-${item.code}-${index}`}
                              className="text-[11px] font-mono text-slate-700"
                            >
                              <span className="font-bold">{item.code}</span> · {item.description}
                            </li>
                          ))}
                        </ul>
                      )}

                      <p className="mt-1 text-[10px] text-slate-400">
                        AI suggestion. A certified coder must review before billing. Accepted codes
                        are not billed or submitted anywhere.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Generate button — shown when no note exists yet */}
          {!generated && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={!visitDetails.trim() || generating}
                className="btn btn-primary"
              >
                {generating ? (
                  <>
                    <i className="fa-solid fa-circle-notch fa-spin mr-1.5" />
                    Generating SOAP note…
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-wand-magic-sparkles mr-1.5" />
                    Generate SOAP Note
                  </>
                )}
              </button>
            </div>
          )}

          {/* Actions — shown once a note has been generated */}
          {generated && (
            <div className="flex flex-wrap justify-between gap-2 pt-3 border-t">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleRegenerate}
                  disabled={!visitDetails.trim() || generating}
                  className="btn btn-secondary text-xs"
                >
                  <i className="fa-solid fa-rotate mr-1.5" />
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="btn btn-secondary text-xs"
                >
                  <i className="fa-solid fa-copy mr-1.5" />
                  Copy
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <i className="fa-solid fa-signature mr-1.5" />
                  Save & Reviewed
                </button>
              </div>
            </div>
          )}

          {/* Fallback: classic create form when no AI note generated yet (keeps
              the modal usable withoutGemini). */}
          {!generated && (
            <>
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

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!title.trim() || !provider.trim()}
                  className="btn btn-primary"
                >
                  <i className="fa-solid fa-signature mr-1.5" />
                  Sign & Save Record
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
