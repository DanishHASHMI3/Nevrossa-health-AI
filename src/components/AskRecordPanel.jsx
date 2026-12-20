import React, { useEffect, useState } from 'react';
import { isAiBusyMessage, tryAgainButtonClass } from '../lib/aiBusy.js';

const MAX_QUESTION = 500;

const EXAMPLES = [
  'What were my last lab results?',
  'When is my next appointment?',
  'Why was my MRI claim denied?',
];

const SOURCE_TYPE_LABELS = {
  lab: 'Lab result',
  vital: 'Vitals',
  encounter: 'Encounter',
  claim: 'Claim',
  appointment: 'Appointment',
};

export const sourceAnchorId = (source) => `ask-record-source-${source.type}-${source.id}`;

/**
 * "Ask my record" chat box for the Medical Records page.
 *
 * Questions are answered only from the records the server selects, and the
 * answer carries the records it used. The Sources chips scroll to those rows.
 * Nothing is saved, and the answer is a draft that a person should verify.
 */
export default function AskRecordPanel({ canPickPatient = false }) {
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState('');

  // Staff choose which patient's record to ask about; the server still enforces
  // the scope. A patient never sees this picker and is always scoped to self.
  useEffect(() => {
    if (!canPickPatient) return undefined;
    let cancelled = false;

    fetch('/api/patients')
      .then((res) => (res.ok ? res.json() : null))
      .then((list) => {
        if (cancelled || !Array.isArray(list) || list.length === 0) return;
        setPatients(list);
        setPatientId((current) => current || list[0].id);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [canPickPatient]);

  const ask = async (event) => {
    event?.preventDefault();
    const text = question.trim();
    if (!text || asking) return;

    setAsking(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/ask-record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: text,
          ...(patientId ? { patientId } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Your session has expired. Please sign in again.');
        }
        if (res.status === 403) {
          throw new Error(data.error || 'You can only ask about your own medical record.');
        }
        if (res.status === 429) {
          throw new Error(data.error || 'You have reached the limit. Please wait a few minutes.');
        }
        throw new Error(data.error || 'The record assistant could not answer. Please try again.');
      }

      setResult({
        answer: typeof data.answer === 'string' ? data.answer : '',
        sources: Array.isArray(data.sources) ? data.sources : [],
        label: typeof data.label === 'string' ? data.label : 'AI answers from sample records only.',
        question: text,
      });
    } catch (err) {
      setError(err?.message || 'The record assistant could not answer. Please try again.');
      setResult(null);
    } finally {
      setAsking(false);
    }
  };

  const jumpToSource = (source) => {
    const el = document.getElementById(sourceAnchorId(source));
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
  };

  return (
    <section
      className="card space-y-3"
      aria-labelledby="ask-record-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p id="ask-record-heading" className="card-title flex items-center gap-1.5">
            <i className="fa-solid fa-comments text-blue-600" aria-hidden="true" />
            Ask my record
          </p>
          <h2 className="font-bold text-base text-slate-900">
            Ask a question about the records on file
          </h2>
        </div>
        <span className="badge bg-blue-50 text-blue-700">
          {result?.label || 'AI answers from sample records only.'}
        </span>
      </div>

      {canPickPatient && (
        <div className="flex items-center gap-2">
          <label htmlFor="ask-record-patient" className="text-xs font-bold text-slate-700">
            Patient
          </label>
          <select
            id="ask-record-patient"
            value={patientId}
            onChange={(event) => {
              setPatientId(event.target.value);
              setResult(null);
              setError(null);
            }}
            className="input !w-auto !py-1 text-xs"
            disabled={asking || patients.length === 0}
          >
            {patients.length === 0 && <option value="">Loading patients…</option>}
            {patients.map((patient) => (
              <option key={patient.id} value={patient.id}>
                {patient.name} · {patient.mrn}
              </option>
            ))}
          </select>
        </div>
      )}

      <form onSubmit={ask} className="flex flex-col sm:flex-row gap-2">
        <label htmlFor="ask-record-question" className="sr-only">
          Question about the record
        </label>
        <input
          id="ask-record-question"
          type="text"
          value={question}
          onChange={(event) => setQuestion(event.target.value.slice(0, MAX_QUESTION))}
          maxLength={MAX_QUESTION}
          className="input flex-1"
          placeholder="Ask about labs, vitals, visits, claims or appointments…"
          disabled={asking}
        />
        <button
          type="submit"
          disabled={!question.trim() || asking}
          className="btn btn-primary text-xs disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {asking ? (
            <>
              <i className="fa-solid fa-circle-notch fa-spin mr-1.5" aria-hidden="true" />
              Reading the record…
            </>
          ) : (
            <>
              <i className="fa-solid fa-paper-plane mr-1.5" aria-hidden="true" />
              Ask
            </>
          )}
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => setQuestion(example)}
            className="badge bg-slate-100 text-slate-600 hover:bg-slate-200"
            disabled={asking}
          >
            {example}
          </button>
        ))}
      </div>

      {error && (
        <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1" role="alert">
          <p>{error}</p>
          {isAiBusyMessage(error) && (
            <button type="button" onClick={() => ask()} className={tryAgainButtonClass}>
              <i className="fa-solid fa-rotate-right mr-1" aria-hidden="true" />
              Try again
            </button>
          )}
        </div>
      )}

      {result && (
        <div className="space-y-3" aria-live="polite">
          <div className="flex justify-end">
            <p className="max-w-[85%] p-2.5 rounded-xl bg-blue-600 text-white text-xs">
              {result.question}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
              {result.answer}
            </p>

            {result.sources.length > 0 ? (
              <div className="space-y-2">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Sources
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {result.sources.map((source) => (
                    <button
                      key={`${source.type}-${source.id}`}
                      type="button"
                      onClick={() => jumpToSource(source)}
                      className="badge bg-white border border-blue-200 text-blue-700 hover:bg-blue-50"
                    >
                      <i className="fa-solid fa-arrow-down mr-1" aria-hidden="true" />
                      {SOURCE_TYPE_LABELS[source.type] || source.type} · {source.date}
                    </button>
                  ))}
                </div>

                <ul className="space-y-1">
                  {result.sources.map((source) => (
                    <li
                      key={`${source.type}-${source.id}`}
                      id={sourceAnchorId(source)}
                      tabIndex={-1}
                      aria-label={`${SOURCE_TYPE_LABELS[source.type] || source.type} from ${source.date}`}
                      className="p-2 rounded-lg bg-white border border-slate-200 text-[11px] flex flex-wrap items-center justify-between gap-1 focus:outline-none focus:ring-2 focus:ring-blue-300"
                    >
                      <span className="font-semibold text-slate-700">
                        {SOURCE_TYPE_LABELS[source.type] || source.type} · {source.date}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">ID {source.id}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                No matching records were used for this answer.
              </p>
            )}

            <p className="text-[10px] text-slate-500">
              AI answers from sample records only. Nothing is saved or shared. Check the record and
              ask a clinician before acting on this.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
