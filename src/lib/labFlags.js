/**
 * Reference-range helpers for the lab table.
 *
 * The lab rows carry a display range such as "< 5.7", "30 - 200" or "0.6 - 1.2".
 * The AI lab explainer wants an explicit high / normal / low flag, so the range
 * text is parsed once here instead of guessing on the server.
 */

/** Parses display range text into { min, max } (either may be null). */
export function parseReferenceRange(range) {
  if (typeof range !== 'string' || !range.trim()) return null;

  const text = range
    .trim()
    .replace(/[–—−]/g, '-')
    .replace(/,/g, '');

  const numbers = (text.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (numbers.length === 0) return null;

  if (/^</.test(text)) return { min: null, max: numbers[0] };
  if (/^>/.test(text)) return { min: numbers[0], max: null };

  if (numbers.length >= 2) {
    const [first, second] = numbers;
    return { min: Math.min(first, second), max: Math.max(first, second) };
  }

  return null;
}

/**
 * Classifies a value against its display range. Anything that cannot be parsed
 * (text results, a range with a single number and no comparator) is treated as
 * "normal", which only means "not flagged" — the model is told the result is not
 * outside the range.
 */
export function classifyLabValue(value, range) {
  const numeric = typeof value === 'number' ? value : Number(value);
  const parsed = parseReferenceRange(range);
  if (!Number.isFinite(numeric) || !parsed) return 'normal';

  if (parsed.max !== null && numeric > parsed.max) return 'high';
  if (parsed.min !== null && numeric < parsed.min) return 'low';
  return 'normal';
}
