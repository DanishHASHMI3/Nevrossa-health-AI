import React, { useEffect, useRef, useState } from 'react';
import {
  SPEAK_VISIT_LANGUAGES,
  SPEAK_VISIT_STEPS,
  createSpeakVisitFlow,
  runSpeakVisitFlow,
  runSpeakVisitStep,
  setStepResult,
  setStepRunning,
  speakLanguageMeta,
  startDictation,
} from '../lib/speakVisit.js';

const MAX_TRANSCRIPT = 4000;

const STATUS_META = {
  idle: { icon: 'fa-circle', className: 'text-slate-300', text: 'Not run yet' },
  running: { icon: 'fa-circle-notch fa-spin', className: 'text-blue-600', text: 'Running…' },
  done: { icon: 'fa-circle-check', className: 'text-emerald-600', text: 'Done' },
  error: { icon: 'fa-circle-exclamation', className: 'text-rose-600', text: 'Failed' },
  blocked: { icon: 'fa-circle-minus', className: 'text-amber-600', text: 'Needs the SOAP note' },
};

/**
 * "Speak the visit": language-aware dictation, an editable transcript, and a
 * three-step AI flow (SOAP note → code suggestions → patient summary) with one
 * retry per failed step. Results are handed to the parent as they arrive; this
 * panel never saves or shares anything.
 */
export default function SpeakVisitPanel({
  transcript,
  onTranscriptChange,
  onSoapResult,
  onCodingResult,
  onSummaryResult,
  onShowToast,
}) {
  const [language, setLanguage] = useState('en');
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [notice, setNotice] = useState(null);
  const [flow, setFlow] = useState(createSpeakVisitFlow);
  const [running, setRunning] = useState(false);

  const recognitionStopRef = useRef(null);
  const abortRef = useRef(null);
  const soapNoteRef = useRef(null);

  useEffect(
    () => () => {
      recognitionStopRef.current?.();
      abortRef.current?.abort();
    },
    []
  );

  const appendText = (text) => {
    const addition = String(text || '').trim();
    if (!addition) return;
    const next = transcript ? `${transcript} ${addition}` : addition;
    onTranscriptChange?.(next.slice(0, MAX_TRANSCRIPT));
  };

  const stopDictation = () => {
    recognitionStopRef.current?.();
    recognitionStopRef.current = null;
    setListening(false);
    setInterim('');
  };

  const toggleDictation = () => {
    if (listening) {
      stopDictation();
      return;
    }

    setNotice(null);
    const session = startDictation({
      win: typeof window !== 'undefined' ? window : undefined,
      language,
      onStart: () => {
        setListening(true);
        setNotice(null);
      },
      onTranscript: ({ finalText, interimText }) => {
        if (finalText.trim()) {
          // Stop first so a trailing result cannot append twice.
          stopDictation();
          appendText(finalText);
          return;
        }
        setInterim(interimText.trim());
      },
      onError: (message) => {
        setNotice(message);
        setInterim('');
      },
      onEnd: () => {
        setListening(false);
        setInterim('');
      },
    });

    if (!session.ok) {
      setNotice(session.message);
      setListening(false);
      return;
    }
    recognitionStopRef.current = session.stop;
  };

  const applyResult = (id, result) => {
    setFlow((current) => {
      const withStatus = setStepResult(setStepRunning(current, id), id, result);
      if (id !== 'soap' || result.status !== 'done') return withStatus;
      // The SOAP note now exists, so steps that were waiting can be retried.
      const steps = { ...withStatus.steps };
      for (const step of SPEAK_VISIT_STEPS) {
        if (steps[step.id].status === 'blocked') {
          steps[step.id] = { status: 'idle', error: null, data: null };
        }
      }
      return { ...withStatus, steps };
    });

    if (result.status !== 'done') return;

    if (id === 'soap') {
      soapNoteRef.current = result.data?.note || null;
      onSoapResult?.(result.data);
      onShowToast?.('SOAP note draft generated — review and edit before saving.', 'success');
    } else if (id === 'coding') {
      onCodingResult?.(result.data);
      onShowToast?.(
        'Coding suggestions generated — a certified coder must review before billing.',
        'success'
      );
    } else if (id === 'summary') {
      onSummaryResult?.(result.data, language);
      onShowToast?.('Patient summary draft created — review and edit before sharing.', 'info');
    }
  };

  const runAll = async () => {
    if (!transcript.trim() || running) return;

    stopDictation();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    soapNoteRef.current = null;
    setFlow(createSpeakVisitFlow());
    setNotice(null);
    setRunning(true);

    try {
      const results = await runSpeakVisitFlow({
        transcript,
        language,
        signal: controller.signal,
        onStepStart: (id) => setFlow((current) => setStepRunning(current, id)),
        onStep: applyResult,
      });
      const failed = SPEAK_VISIT_STEPS.filter(
        (step) => results[step.id] && results[step.id].status !== 'done'
      );
      if (failed.length) {
        onShowToast?.(
          `The full flow finished with ${failed.length} step${failed.length === 1 ? '' : 's'} to retry.`,
          'error'
        );
      }
    } finally {
      setRunning(false);
    }
  };

  const retryStep = async (id) => {
    if (running) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setFlow((current) => setStepRunning(current, id));

    const result = await runSpeakVisitStep(id, {
      transcript,
      language,
      soapNote: soapNoteRef.current,
      signal: controller.signal,
    });

    applyResult(id, result);
    setRunning(false);
  };

  const meta = speakLanguageMeta(language);
  const canRun = transcript.trim().length > 0 && !running;

  return (
    <section
      className="p-4 border border-blue-200 rounded-xl bg-blue-50/40 space-y-3"
      aria-labelledby="speak-visit-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p
            id="speak-visit-heading"
            className="font-bold text-blue-900 text-xs flex items-center gap-1.5"
          >
            <i className="fa-solid fa-microphone-lines text-blue-600" aria-hidden="true" />
            Speak the visit
          </p>
          <p className="text-[11px] text-slate-600 mt-1">
            Dictate in {meta.label}, edit the transcript, then run the SOAP note, code suggestions
            and patient summary in one flow. The medical record is always written in English.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="speak-visit-language" className="sr-only">
            Dictation language
          </label>
          <select
            id="speak-visit-language"
            value={language}
            onChange={(event) => {
              stopDictation();
              setLanguage(event.target.value);
            }}
            className="input !w-auto !py-1 text-xs"
            disabled={listening}
          >
            {SPEAK_VISIT_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label} · {lang.native}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={toggleDictation}
            className={`btn text-xs ${
              listening ? 'btn-primary !bg-rose-600 !border-rose-600' : 'btn-secondary'
            }`}
            aria-pressed={listening}
          >
            <i
              className={`fa-solid ${listening ? 'fa-stop' : 'fa-microphone'} mr-1.5`}
              aria-hidden="true"
            />
            {listening ? 'Stop dictation' : 'Start dictation'}
          </button>
        </div>
      </div>

      {notice && (
        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
          {notice}
        </p>
      )}

      <div>
        <label
          htmlFor="speak-visit-transcript"
          className="font-bold text-slate-700 text-xs block mb-0.5"
        >
          Transcript
          <span className="text-slate-400 font-normal"> (editable — fix any dictation errors)</span>
        </label>
        <textarea
          id="speak-visit-transcript"
          rows={4}
          value={transcript}
          onChange={(event) => onTranscriptChange?.(event.target.value.slice(0, MAX_TRANSCRIPT))}
          maxLength={MAX_TRANSCRIPT}
          className="textarea bg-white"
          placeholder="Start dictation, or type the visit here…"
        />
        {interim && (
          <p className="mt-1 text-[11px] text-slate-500 italic" aria-live="polite">
            Hearing: {interim}
          </p>
        )}
        <div className="flex justify-between mt-1">
          <p className="text-[10px] text-slate-400">
            Nothing is sent to the AI until you press Run full flow.
          </p>
          <p className="text-[10px] text-slate-400">
            {transcript.length}/{MAX_TRANSCRIPT}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] text-slate-500">
          AI draft. Every step must be reviewed by a clinician. Nothing is saved or shared
          automatically.
        </p>
        <button
          type="button"
          onClick={runAll}
          disabled={!canRun}
          className="btn btn-primary text-xs disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {running ? (
            <>
              <i className="fa-solid fa-circle-notch fa-spin mr-1.5" aria-hidden="true" />
              Running full flow…
            </>
          ) : (
            <>
              <i className="fa-solid fa-forward-step mr-1.5" aria-hidden="true" />
              Run full flow
            </>
          )}
        </button>
      </div>

      <ol className="space-y-1.5" aria-label="Full flow progress">
        {SPEAK_VISIT_STEPS.map((step) => {
          const state = flow.steps[step.id];
          const status = STATUS_META[state.status] || STATUS_META.idle;
          const canRetry = (state.status === 'error' || state.status === 'blocked') && !running;
          return (
            <li
              key={step.id}
              className="p-2 rounded-lg bg-white border border-slate-200 text-[11px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex items-center gap-2">
                  <i
                    className={`fa-solid ${status.icon} ${status.className}`}
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-slate-700">{step.label}</span>
                  <span className="text-slate-400">{status.text}</span>
                </div>
                {canRetry && (
                  <button
                    type="button"
                    onClick={() => retryStep(step.id)}
                    className="btn btn-outline text-[10px] !py-0.5 !px-2"
                  >
                    <i className="fa-solid fa-rotate-right mr-1" aria-hidden="true" />
                    Retry this step
                  </button>
                )}
              </div>

              {state.error && (
                <p className="mt-1 text-[10px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-1.5 py-0.5">
                  {state.error}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
