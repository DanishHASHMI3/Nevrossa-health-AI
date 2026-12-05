/**
 * Nevrossa Health AI — critical lab value reference
 *
 * The single place where "dangerous" lab thresholds live. The AI labs endpoint
 * checks these before calling Gemini, so a critical value always gets an urgent
 * "contact a clinician now" answer even when the model is unavailable.
 *
 * Thresholds are standard adult critical-value cut-offs as commonly published by
 * laboratories for demo teaching purposes. They are not clinical guidance, and
 * every value is matched to a test name AND a compatible unit — an unrecognised
 * test or unit is never guessed at.
 */

/** Test definitions: name matchers, accepted units, and the critical window. */
export const CRITICAL_RANGES = [
  {
    key: 'potassium',
    label: 'Potassium',
    testPatterns: [/potassium/i, /^k\+?$/i],
    units: {
      'mmol/l': { low: 2.5, high: 6.5 },
      'meq/l': { low: 2.5, high: 6.5 },
    },
  },
  {
    key: 'sodium',
    label: 'Sodium',
    testPatterns: [/sodium/i, /^na\+?$/i],
    units: {
      'mmol/l': { low: 120, high: 160 },
      'meq/l': { low: 120, high: 160 },
    },
  },
  {
    key: 'glucose',
    label: 'Glucose',
    testPatterns: [/glucose/i, /fasting sugar/i, /blood sugar/i],
    units: {
      // 40 mg/dL is the usual lower critical limit; 450 mg/dL the upper one.
      'mg/dl': { low: 40, high: 450 },
      'mmol/l': { low: 2.2, high: 25 },
    },
  },
  {
    key: 'hemoglobin',
    label: 'Hemoglobin',
    testPatterns: [/hemoglobin/i, /\bhgb\b/i, /\bhb\b/i],
    units: {
      'g/dl': { low: 7, high: 20 },
      'g/l': { low: 70, high: 200 },
    },
  },
  {
    key: 'calcium',
    label: 'Calcium',
    testPatterns: [/calcium/i, /^ca2?\+?$/i],
    units: {
      'mg/dl': { low: 6.5, high: 13 },
      'mmol/l': { low: 1.6, high: 3.2 },
    },
  },
  {
    key: 'platelets',
    label: 'Platelets',
    testPatterns: [/platelet/i, /\bplt\b/i],
    units: {
      // 50 x10^3/µL lower, 1,000 x10^3/µL upper.
      '10^3/ul': { low: 50, high: 1000 },
      'k/ul': { low: 50, high: 1000 },
      '10^9/l': { low: 50, high: 1000 },
      '/ul': { low: 50_000, high: 1_000_000 },
    },
  },
];

/**
 * Normalizes a unit string so `mmol/L`, ` mmol / l ` and `MMOL/L` compare equal.
 * Mirrors the UI's micro sign and multiplication-sign variants.
 */
export function normalizeUnit(unit) {
  if (typeof unit !== 'string') return '';
  return unit
    .trim()
    .toLowerCase()
    .replace(/µ|μ/g, 'u')
    .replace(/×/g, 'x')
    .replace(/\s+/g, '')
    // 10^3/µL and 10^3/L are different scales, so they normalize separately.
    .replace(/^x?10\^(\d+)\/ul$/, '10^$1/ul')
    .replace(/^x?10\^(\d+)\/l$/, '10^$1/l');
}

/** The CRITICAL_RANGES entry whose test name matches `test`, or null. */
export function findCriticalTest(test) {
  if (typeof test !== 'string' || !test.trim()) return null;
  const name = test.trim();
  return CRITICAL_RANGES.find((entry) => entry.testPatterns.some((pattern) => pattern.test(name))) || null;
}

/**
 * Returns the critical values found in `labs`
 * ([{ key, test, value, unit, direction, message }]). Empty when no supplied
 * result is critical or nothing is recognised.
 */
export function findCriticalValues(labs) {
  if (!Array.isArray(labs)) return [];
  const found = [];

  for (const lab of labs) {
    if (!lab || typeof lab !== 'object') continue;

    const value = typeof lab.value === 'number' ? lab.value : Number(lab.value);
    if (!Number.isFinite(value)) continue;

    const entry = findCriticalTest(lab.name);
    if (!entry) continue;

    const window = entry.units[normalizeUnit(lab.unit)];
    if (!window) continue;

    const direction =
      value < window.low ? 'low' : value > window.high ? 'high' : null;
    if (!direction) continue;

    const unitLabel = typeof lab.unit === 'string' ? `${lab.unit} ` : '';
    found.push({
      key: entry.key,
      test: typeof lab.name === 'string' ? lab.name.trim() : entry.label,
      value,
      unit: lab.unit || '',
      direction,
      message:
        direction === 'high'
          ? `${entry.label} ${value} ${unitLabel}is above the critical threshold of ${window.high} ${lab.unit || ''}`.trim()
          : `${entry.label} ${value} ${unitLabel}is below the critical threshold of ${window.low} ${lab.unit || ''}`.trim(),
    });
  }

  return found;
}
