import React, { useEffect, useRef, useState } from 'react';
import { useEscapeKey } from '../lib/useEscapeKey.js';
import { downloadTextFile } from '../lib/download.js';
import { isAiBusyMessage, tryAgainButtonClass } from '../lib/aiBusy.js';

const CATEGORY_LABELS = {
  missing_prior_authorization: 'Missing prior authorization',
  medical_necessity: 'Medical necessity',
  coding_error: 'Coding error',
  duplicate_claim: 'Duplicate claim',
  timely_filing: 'Timely filing',
  other: 'Other / unclear',
};

const CATEGORY_BADGES = {
  missing_prior_authorization: 'bg-blue-50 text-blue-700',
  medical_necessity: 'bg-amber-50 text-amber-700',
  coding_error: 'bg-violet-50 text-violet-700',
  duplicate_claim: 'bg-cyan-50 text-cyan-700',
  timely_filing: 'bg-orange-50 text-orange-700',
  other: 'bg-slate-100 text-slate-600',
};

export default function AppealHelpPanel({ claim, isOpen, onClose, onShowToast }) {
  const [denialReason, setDenialReason] = useState('');
  const [cpt, setCpt] = useState('');
  const [icd, setIcd] = useState('');
  const [insurer, setInsurer] = useState('');
  const [clinicalSummary, setClinicalSummary] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [letter, setLetter] = useState('');
  const requestRef = useRef(null);

  useEscapeKey(onClose, isOpen);

  // Abort an in-flight generation when the panel unmounts.
  useEffect(() => () => requestRef.current?.abort(), []);

  // Prefill from the denied claim whenever a different claim is opened.
  useEffect(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    setDenialReason(claim?.denialReason || '');
    setCpt(claim?.cpt || '');
    setIcd(claim?.icd || '');
    setInsurer(claim?.insurer || '');
    setClinicalSummary('');
    setLoading(false);
    setError(null);
    setResult(null);
    setLetter('');
  }, [claim?.id]);

  if (!isOpen) return null;

  const handleGenerate = async (event) => {
    event?.preventDefault();
    if (!denialReason.trim() || loading) return;

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30_000);

    setLoading(true);
    setError(null);
    setResult(null);
    setLetter('');

    try {
      const res = await fetch('/api/ai/appeal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          denialReason: denialReason.trim(),
          cpt: cpt.trim(),
          icd: icd.trim(),
          insurer: insurer.trim(),
          clinicalSummary: clinicalSummary.trim(),
        }),
      });

      if (res.status === 401) {
        throw new Error('Your session has expired. Please sign in again.');
      }
      if (res.status === 403) {
        throw new Error(
          'Only doctors, billing staff, and administrators can request appeal help.'
        );
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'The appeal assistant could not prepare a draft. Please try again.');
      }

      setResult(data);
      setLetter(data.appealLetter || '');
      onShowToast?.('AI appeal draft generated — review and edit before sending.', 'success');
    } catch (err) {
      if (err?.name === 'AbortError') {
        if (timedOut) {
          setError('The appeal assistant took too long to respond. Please try again.');
        }
        return;
      }
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      clearTimeout(timeoutId);
      if (requestRef.current === controller) requestRef.current = null;
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!letter.trim()) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(letter);
      } else {
        // Fallback for browsers that block the async clipboard API.
        const helper = document.createElement('textarea');
        helper.value = letter;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        const copied = document.execCommand?.('copy');
        document.body.removeChild(helper);
        if (!copied) throw new Error('Copy command was rejected.');
      }
      onShowToast?.('Appeal letter copied to clipboard.', 'success');
    } catch {
      onShowToast?.('Could not copy to clipboard.', 'error');
    }
  };

  const handleDownload = () => {
    if (!letter.trim()) return;
    const filename = `claim-${claim?.id || 'appeal'}-appeal.txt`;
    const content = [
      letter,
      '',
      '---',
      result?.label || 'AI draft. Review and edit before sending to the insurer.',
    ].join('\n');
    downloadTextFile(filename, content);
  };

  const categoryLabel = CATEGORY_LABELS[result?.category] || CATEGORY_LABELS.other;
  const categoryBadge = CATEGORY_BADGES[result?.category] || CATEGORY_BADGES.other;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="appeal-panel-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 flex justify-between items-center">
          <div>
            <h3 id="appeal-panel-title" className="font-bold text-base text-slate-900 flex items-center">
              <i className="fa-solid fa-scale-balanced text-blue-600 mr-2" aria-hidden="true" />
              AI Appeal Help
            </h3>
            <p className="text-xs text-slate-500">
              {claim?.id} · {claim?.title}
            </p>
          </div>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="Close appeal panel">
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <form className="p-5 space-y-4 text-xs" onSubmit={handleGenerate} aria-busy={loading}>
          <div>
            <label htmlFor="appeal-denial-reason" className="font-bold text-slate-700">
              Denial reason from the insurer
            </label>
            <textarea
              id="appeal-denial-reason"
              rows={3}
              value={denialReason}
              onChange={(e) => setDenialReason(e.target.value)}
              maxLength={4000}
              className="textarea mt-1"
              placeholder="Paste the denial reason exactly as it appears on the remittance advice…"
              autoFocus
              required
            />
            <p className="text-[10px] text-slate-400 mt-1">{denialReason.length}/4000</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="appeal-cpt" className="font-bold text-slate-700">CPT code</label>
              <input
                id="appeal-cpt"
                type="text"
                value={cpt}
                onChange={(e) => setCpt(e.target.value)}
                maxLength={200}
                className="input mt-1 font-mono"
                placeholder="99214"
              />
            </div>
            <div>
              <label htmlFor="appeal-icd" className="font-bold text-slate-700">ICD-10 code</label>
              <input
                id="appeal-icd"
                type="text"
                value={icd}
                onChange={(e) => setIcd(e.target.value)}
                maxLength={200}
                className="input mt-1 font-mono"
                placeholder="M76.31"
              />
            </div>
            <div>
              <label htmlFor="appeal-insurer" className="font-bold text-slate-700">Insurer</label>
              <input
                id="appeal-insurer"
                type="text"
                value={insurer}
                onChange={(e) => setInsurer(e.target.value)}
                maxLength={200}
                className="input mt-1"
                placeholder="BlueCross BlueShield"
              />
            </div>
          </div>

          <div>
            <label htmlFor="appeal-summary" className="font-bold text-slate-700">
              Short clinical summary <span className="text-slate-400 font-normal">(no patient identifiers)</span>
            </label>
            <textarea
              id="appeal-summary"
              rows={3}
              value={clinicalSummary}
              onChange={(e) => setClinicalSummary(e.target.value)}
              maxLength={4000}
              className="textarea mt-1"
              placeholder="e.g. Right lateral knee pain for 2 weeks, positive Ober test, conservative care tried for 6 weeks."
            />
            <p className="text-[10px] text-slate-400 mt-1">
              Do not enter patient names, IDs or dates of birth.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1"
            >
              <p>{error}</p>
              {isAiBusyMessage(error) && (
                <button type="button" onClick={() => handleGenerate()} className={tryAgainButtonClass}>
                  <i className="fa-solid fa-rotate-right mr-1" aria-hidden="true" />
                  Try again
                </button>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!denialReason.trim() || loading}
              className="btn btn-primary text-xs"
            >
              {loading ? (
                <>
                  <i className="fa-solid fa-circle-notch fa-spin mr-1.5" />
                  Preparing appeal draft…
                </>
              ) : (
                <>
                  <i className="fa-solid fa-wand-magic-sparkles mr-1.5" />
                  Generate AI appeal draft
                </>
              )}
            </button>
          </div>

          {loading && (
            <div
              role="status"
              aria-live="polite"
              className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center text-slate-500"
            >
              <i className="fa-solid fa-circle-notch fa-spin mr-1.5" />
              Reading the denial and preparing a draft. This can take up to 25 seconds.
            </div>
          )}

          {result && (
            <div className="space-y-3 pt-3 border-t border-slate-200" aria-live="polite">
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 font-medium flex items-center gap-1">
                <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                {result.label || 'AI draft. Review and edit before sending to the insurer.'}
              </p>

              <div className="p-3 bg-slate-50 rounded-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <p className="font-bold text-slate-800 uppercase text-[10px] tracking-wider">
                    Why the claim was likely denied
                  </p>
                  <span className={`badge ${categoryBadge}`}>{categoryLabel}</span>
                </div>
                <p className="text-slate-700 leading-relaxed">{result.explanation}</p>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl">
                <p className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1">
                  Documents to gather
                </p>
                {result.documentsNeeded?.length ? (
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    {result.documentsNeeded.map((item, index) => (
                      <li key={`appeal-doc-${index}`}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-500">No documents were suggested.</p>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label htmlFor="appeal-letter" className="font-bold text-slate-700 uppercase text-[10px] tracking-wider">
                    Draft appeal letter (editable)
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      disabled={!letter.trim()}
                      className="btn btn-secondary text-[10px]"
                    >
                      <i className="fa-solid fa-copy mr-1" />
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={!letter.trim()}
                      className="btn btn-secondary text-[10px]"
                    >
                      <i className="fa-solid fa-download mr-1" />
                      Download as text
                    </button>
                  </div>
                </div>
                <textarea
                  id="appeal-letter"
                  rows={12}
                  value={letter}
                  onChange={(e) => setLetter(e.target.value)}
                  className="w-full p-3 border border-slate-200 rounded-lg resize-y font-mono text-[11px] leading-relaxed"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  AI draft. Review and edit before sending to the insurer.
                </p>
              </div>

              {result.meta && (
                <p className="text-[10px] text-slate-400 font-mono text-right">
                  {result.meta.latencyMs}ms · {result.meta.modelId}
                </p>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
