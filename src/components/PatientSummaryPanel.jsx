import React, { useEffect, useRef, useState } from 'react';
import { readChatLanguage } from '../lib/chatLanguage.js';
import {
  PATIENT_SUMMARY_LANGUAGES,
  buildPrintableSummaryHtml,
  buildSummaryText,
  canShareSummary,
  summaryLanguageMeta,
} from '../lib/patientSummary.js';
import { isAiBusyMessage, tryAgainButtonClass } from '../lib/aiBusy.js';

const MAX_SUMMARY_TEXT = 4000;
/** Backstop around the server's 25 s model timeout. */
const CLIENT_TIMEOUT_MS = 30_000;

function speechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function findVoice(voices, speechCode) {
  if (!speechCode || !voices.length) return null;
  const prefix = speechCode.split('-')[0].toLowerCase();
  return (
    voices.find((voice) => voice.lang?.toLowerCase() === speechCode.toLowerCase()) ||
    voices.find((voice) => voice.lang?.toLowerCase().startsWith(prefix)) ||
    null
  );
}

/**
 * Patient visit summary card, rendered below a SOAP note.
 *
 * The AI output is an editable draft. Copy, Print and Listen are disabled until
 * the doctor presses "Mark as reviewed", and any edit or language change resets
 * that state so a reviewed draft always matches what will be shared.
 */
export default function PatientSummaryPanel({
  note = '',
  onShowToast,
  presetDraft = null,
  presetLanguage = null,
}) {
  const initialLanguage = () => {
    const stored = readChatLanguage();
    return PATIENT_SUMMARY_LANGUAGES.some((lang) => lang.code === stored) ? stored : 'en';
  };

  const [language, setLanguage] = useState(initialLanguage);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [reviewed, setReviewed] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voices, setVoices] = useState([]);

  const requestRef = useRef(null);
  const utteranceRef = useRef(null);

  const meta = summaryLanguageMeta(language);
  const canShare = canShareSummary(reviewed, draft?.summary);
  const hasNote = typeof note === 'string' && note.trim().length > 0;

  // Voices load asynchronously in Chrome.
  useEffect(() => {
    if (!speechSupported()) return undefined;
    const update = () => {
      const list = window.speechSynthesis.getVoices?.() || [];
      if (list.length) setVoices(list);
    };
    update();
    window.speechSynthesis.onvoiceschanged = update;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // Cancel any speech and in-flight request on unmount.
  useEffect(
    () => () => {
      requestRef.current?.abort();
      if (speechSupported()) window.speechSynthesis.cancel();
    },
    []
  );

  // The "Speak the visit" full flow creates the draft for us; show it unreviewed
  // and only when a new result arrives (identity change), never on re-render.
  useEffect(() => {
    if (!presetDraft) return;
    setDraft({
      summary: typeof presetDraft.summary === 'string' ? presetDraft.summary : '',
      whenToSeekUrgentHelp:
        typeof presetDraft.whenToSeekUrgentHelp === 'string'
          ? presetDraft.whenToSeekUrgentHelp
          : '',
    });
    if (presetLanguage && PATIENT_SUMMARY_LANGUAGES.some((lang) => lang.code === presetLanguage)) {
      setLanguage(presetLanguage);
    }
    setReviewed(false);
    setError(null);
    setVoiceNotice(null);
    setLoading(false);
    if (speechSupported()) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [presetDraft, presetLanguage]);

  const resetResult = () => {
    setDraft(null);
    setReviewed(false);
    setError(null);
    setVoiceNotice(null);
    if (speechSupported()) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const handleLanguageChange = (event) => {
    setLanguage(event.target.value);
    resetResult();
  };

  const handleCreate = async () => {
    if (!hasNote || loading) return;

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, CLIENT_TIMEOUT_MS);

    setLoading(true);
    setError(null);
    setVoiceNotice(null);

    try {
      const res = await fetch('/api/ai/patient-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ note: note.trim(), language }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Your session has expired. Sign in again to create a patient summary.');
        }
        if (res.status === 403) {
          throw new Error('Only doctors and administrators can create a patient summary.');
        }
        if (res.status === 429) {
          throw new Error(
            data.error || 'You have reached the patient summary limit. Please wait a few minutes.'
          );
        }
        throw new Error(data.error || 'The patient summary could not be created. Please try again.');
      }

      setDraft({
        summary: typeof data.summary === 'string' ? data.summary : '',
        whenToSeekUrgentHelp:
          typeof data.whenToSeekUrgentHelp === 'string' ? data.whenToSeekUrgentHelp : '',
      });
      // Every new draft starts unreviewed.
      setReviewed(false);
      onShowToast?.('Patient summary draft created — review and edit before sharing.', 'info');
    } catch (err) {
      if (err.name === 'AbortError') {
        setError(
          timedOut
            ? 'The patient summary took too long and was stopped. Please try again.'
            : 'The patient summary request was cancelled.'
        );
      } else {
        setError(err.message || 'The patient summary could not be created.');
      }
      setDraft(null);
      setReviewed(false);
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const updateField = (field, value) => {
    setDraft((prev) => (prev ? { ...prev, [field]: value } : prev));
    // The reviewed stamp must describe the final text, so an edit re-opens review.
    if (reviewed) {
      setReviewed(false);
      setVoiceNotice(null);
      if (speechSupported()) window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  const handleMarkReviewed = () => {
    if (!draft?.summary.trim()) return;
    setReviewed(true);
    setVoiceNotice(null);
    onShowToast?.('Patient summary marked as reviewed by a clinician.', 'success');
  };

  const handleCopy = () => {
    if (!canShare) return;
    const text = buildSummaryText(draft);
    navigator.clipboard?.writeText(text).then(
      () => onShowToast?.('Patient summary copied to clipboard.', 'success'),
      () => onShowToast?.('Could not copy the patient summary.', 'error')
    );
  };

  const handlePrint = () => {
    if (!canShare) return;

    const html = buildPrintableSummaryHtml({ ...draft, language });
    const printWindow = window.open('', '_blank', 'noopener,noreferrer,width=800,height=900');
    if (!printWindow) {
      onShowToast?.('Allow pop-ups to print the patient summary.', 'error');
      return;
    }
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  const stopSpeaking = () => {
    if (speechSupported()) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const handleListen = () => {
    if (!canShare) return;
    if (!speechSupported()) {
      setVoiceNotice('Listen is not available in this browser. The summary stays available as text.');
      return;
    }
    if (isSpeaking) {
      stopSpeaking();
      return;
    }

    const text = buildSummaryText(draft);
    if (!text) return;

    const voice = findVoice(window.speechSynthesis.getVoices?.() || voices, meta.speech);
    if (!voice) {
      setVoiceNotice(
        `No ${meta.label} voice is installed on this device. The summary stays available as text.`
      );
      return;
    }

    setVoiceNotice(null);
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = meta.speech;
    utterance.voice = voice;
    utterance.rate = 1;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    utteranceRef.current = utterance;
    setIsSpeaking(true);
    // Chrome sometimes ignores speak() right after cancel() in the same tick.
    window.setTimeout(() => window.speechSynthesis.speak(utterance), 50);
  };

  return (
    <section
      className="p-4 border border-emerald-200 rounded-xl bg-emerald-50/50 space-y-3"
      aria-labelledby="patient-summary-heading"
      dir={meta.dir}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p id="patient-summary-heading" className="font-bold text-emerald-900 text-xs flex items-center gap-1.5">
            <i className="fa-solid fa-comment-medical text-emerald-700" aria-hidden="true" />
            Patient visit summary
          </p>
          <p className="text-[11px] text-slate-600 mt-1">
            {`AI draft for the patient. The doctor must review before sharing.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="summary-language" className="sr-only">
            Summary language
          </label>
          <select
            id="summary-language"
            value={language}
            onChange={handleLanguageChange}
            className="input !w-auto !py-1 text-xs"
            disabled={loading}
          >
            {PATIENT_SUMMARY_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label} · {lang.native}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCreate}
            disabled={!hasNote || loading}
            className="btn btn-primary text-xs disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <i className="fa-solid fa-circle-notch fa-spin mr-1.5" aria-hidden="true" />
                Creating summary…
              </>
            ) : (
              <>
                <i className="fa-solid fa-wand-magic-sparkles mr-1.5" aria-hidden="true" />
                Create patient summary
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1" role="alert">
          <p>{error}</p>
          {isAiBusyMessage(error) && (
            <button type="button" onClick={handleCreate} className={tryAgainButtonClass}>
              <i className="fa-solid fa-rotate-right mr-1" aria-hidden="true" />
              Try again
            </button>
          )}
        </div>
      )}

      {draft && (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="patient-summary-text"
              className="font-bold text-slate-700 uppercase text-[10px] tracking-wider block mb-0.5"
            >
              Summary shown to the patient
            </label>
            <textarea
              id="patient-summary-text"
              rows={7}
              maxLength={MAX_SUMMARY_TEXT}
              value={draft.summary}
              onChange={(event) => updateField('summary', event.target.value)}
              className="textarea bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="patient-summary-urgent"
              className="font-bold text-slate-700 uppercase text-[10px] tracking-wider block mb-0.5"
            >
              When to seek urgent help
            </label>
            <textarea
              id="patient-summary-urgent"
              rows={2}
              maxLength={MAX_SUMMARY_TEXT}
              value={draft.whenToSeekUrgentHelp}
              onChange={(event) => updateField('whenToSeekUrgentHelp', event.target.value)}
              className="textarea bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`badge ${
                  reviewed
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {reviewed ? 'Reviewed by clinician' : 'Not reviewed yet'}
              </span>
              <button
                type="button"
                onClick={handleMarkReviewed}
                disabled={reviewed || !draft.summary.trim()}
                className="btn btn-secondary text-xs disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <i className="fa-solid fa-check-double mr-1.5" aria-hidden="true" />
                Mark as reviewed
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!canShare}
                title={canShare ? 'Copy summary' : 'Mark the summary reviewed before sharing'}
                className="btn btn-outline text-xs !py-1 !px-3 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i className="fa-solid fa-copy mr-1" aria-hidden="true" />
                Copy
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={!canShare}
                title={canShare ? 'Print summary' : 'Mark the summary reviewed before sharing'}
                className="btn btn-outline text-xs !py-1 !px-3 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i className="fa-solid fa-print mr-1" aria-hidden="true" />
                Print
              </button>
              <button
                type="button"
                onClick={handleListen}
                disabled={!canShare}
                title={canShare ? 'Read summary aloud' : 'Mark the summary reviewed before sharing'}
                className="btn btn-outline text-xs !py-1 !px-3 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i
                  className={`fa-solid ${isSpeaking ? 'fa-stop' : 'fa-volume-high'} mr-1`}
                  aria-hidden="true"
                />
                {isSpeaking ? 'Stop' : 'Listen'}
              </button>
            </div>
          </div>

          {voiceNotice && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
              {voiceNotice}
            </p>
          )}

          <p className="text-[10px] text-slate-500">
            Editing the text or changing the language clears the review mark. Copy, Print and Listen
            stay disabled until a clinician marks the summary reviewed.
          </p>
        </div>
      )}

      {!draft && !error && (
        <p className="text-[11px] text-slate-500">
          Creates a plain-language draft from this note. Nothing is shared with the patient from this
          screen.
        </p>
      )}
    </section>
  );
}
