/**
 * Shared helpers for the patient visit summary card.
 *
 * The review gate lives here (not inline in the component) so the
 * "reviewed before sharing" rule can be tested without rendering React:
 * Copy, Print and Listen are only enabled for a non-empty draft that a
 * clinician has explicitly marked reviewed.
 */

export const PATIENT_SUMMARY_LANGUAGES = [
  { code: 'en', label: 'English', native: 'English', speech: 'en-US', dir: 'ltr' },
  { code: 'ur', label: 'Urdu', native: 'اردو', speech: 'ur-PK', dir: 'rtl' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ', speech: 'pa-IN', dir: 'ltr' },
  { code: 'de', label: 'German', native: 'Deutsch', speech: 'de-DE', dir: 'ltr' },
];

export function summaryLanguageMeta(code) {
  return PATIENT_SUMMARY_LANGUAGES.find((lang) => lang.code === code) || PATIENT_SUMMARY_LANGUAGES[0];
}

/**
 * True only when the draft is non-empty AND the doctor has reviewed it.
 * Copy, Print and Listen all use this single rule.
 */
export function canShareSummary(reviewed, text) {
  return reviewed === true && typeof text === 'string' && text.trim().length > 0;
}

/** Plain-text form of the draft, used by Copy and by speech synthesis. */
export function buildSummaryText({ summary, whenToSeekUrgentHelp } = {}) {
  const main = typeof summary === 'string' ? summary.trim() : '';
  const urgent = typeof whenToSeekUrgentHelp === 'string' ? whenToSeekUrgentHelp.trim() : '';
  const parts = [];
  if (main) parts.push(main);
  if (urgent) parts.push(`When to seek urgent help: ${urgent}`);
  return parts.join('\n\n');
}

/** Escapes user/model text before it is written into the print window. */
export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Self-contained printable HTML for the summary (no app styles leak in). */
export function buildPrintableSummaryHtml({ summary, whenToSeekUrgentHelp, language } = {}) {
  const meta = summaryLanguageMeta(language);
  const dir = meta.dir;
  const urgent = typeof whenToSeekUrgentHelp === 'string' ? whenToSeekUrgentHelp.trim() : '';

  return `<!doctype html>
<html lang="${escapeHtml(meta.code)}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>Patient visit summary</title>
<style>
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; max-width: 46rem; margin: 2rem auto; padding: 0 1.25rem; color: #0f172a; line-height: 1.6; }
  h1 { font-size: 1.25rem; margin: 0 0 .25rem; }
  .label { font-size: .75rem; color: #475569; margin-bottom: 1.5rem; }
  h2 { font-size: .95rem; margin: 1.5rem 0 .35rem; }
  p { margin: 0 0 .75rem; white-space: pre-wrap; }
  footer { margin-top: 2rem; font-size: .7rem; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: .75rem; white-space: pre-wrap; }
</style>
</head>
<body>
  <h1>Your visit summary</h1>
  <p class="label">${escapeHtml('AI draft for the patient. The doctor must review before sharing.')}</p>
  <h2>Summary</h2>
  <p>${escapeHtml(summary || '')}</p>
  ${urgent ? `<h2>When to seek urgent help</h2>\n  <p>${escapeHtml(urgent)}</p>` : ''}
  <footer>${escapeHtml("AI draft of simulated sample data. Reviewed by your clinician before sharing. Not a substitute for medical advice.")}</footer>
</body>
</html>`;
}
