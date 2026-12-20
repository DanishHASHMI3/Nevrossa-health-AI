/**
 * Nevrossa Health AI — AI vitals summary
 *
 * POST /api/ai/vitals explains the simulated vitals shown on the Vitals & Live
 * ECG page: the latest heart rate, HRV, oxygen saturation, respiratory rate and
 * temperature, the last five minutes of heart-rate trend, and the threshold
 * alerts the page is currently showing.
 *
 * Safety:
 *   - dangerous values are detected here, in server code, before any model call
 *   - every number is validated and bounds-checked; nothing else is accepted
 *   - only numbers, a short trend and alert text reach Gemini — no names,
 *     patient IDs or record numbers, because none are read from the request
 *   - logs contain metadata only (counts, language, latency, tokens)
 *   - the API key never leaves the server
 */

import { randomUUID } from 'node:crypto';
import {
  SYSTEM_INSTRUCTION_VITALS,
  VITALS_RESPONSE_SCHEMA,
  VITALS_LANGUAGE_INSTRUCTIONS,
  VITALS_LABEL,
} from './prompt.js';
import { AI_BUSY_MESSAGE, isGeminiUnavailable, withGeminiRetry } from './geminiRetry.js';

export { VITALS_LABEL };

export const VITALS_TIMEOUT_MS = 25_000;
export const MAX_TREND_POINTS = 60;
export const MAX_ALERTS = 10;
export const MAX_ALERT_LENGTH = 200;

/** Languages the vitals summary can be written in. */
export const VITALS_LANGUAGES = ['en', 'ur', 'pa', 'de'];

/**
 * Reading definitions: request key, label used in prompts, unit, and the
 * plausible numeric window accepted from the client. Bounds are wide on purpose
 * (they only reject nonsense, not unusual physiology); the red-flag thresholds
 * below are the clinical-ish gate.
 */
const READING_FIELDS = [
  { key: 'heartRate', label: 'Heart rate', unit: 'bpm', min: 0, max: 300 },
  { key: 'hrv', label: 'HRV (RMSSD)', unit: 'ms', min: 0, max: 300 },
  { key: 'spo2', label: 'Oxygen saturation (SpO2)', unit: '%', min: 0, max: 100 },
  { key: 'respiratoryRate', label: 'Respiratory rate', unit: 'breaths/min', min: 0, max: 80 },
  { key: 'temperature', label: 'Temperature', unit: '°C', min: 20, max: 45 },
];

/**
 * Dangerous-value checks. Each runs on the validated readings before the model
 * is called, so an urgent instruction is returned even if Gemini is down.
 */
export const RED_FLAG_RULES = [
  {
    code: 'spo2_low',
    applies: (r) => typeof r.spo2 === 'number' && r.spo2 < 90,
    describe: (r) => `SpO₂ ${r.spo2}% is below 90%.`,
  },
  {
    code: 'heart_rate_high',
    applies: (r) => typeof r.heartRate === 'number' && r.heartRate > 150,
    describe: (r) => `Heart rate ${r.heartRate} bpm is above 150 bpm.`,
  },
  {
    code: 'heart_rate_low',
    applies: (r) => typeof r.heartRate === 'number' && r.heartRate < 40,
    describe: (r) => `Heart rate ${r.heartRate} bpm is below 40 bpm.`,
  },
  {
    code: 'respiratory_rate_high',
    applies: (r) => typeof r.respiratoryRate === 'number' && r.respiratoryRate > 30,
    describe: (r) => `Respiratory rate ${r.respiratoryRate} breaths/min is above 30.`,
  },
  {
    code: 'respiratory_rate_low',
    applies: (r) => typeof r.respiratoryRate === 'number' && r.respiratoryRate < 8,
    describe: (r) => `Respiratory rate ${r.respiratoryRate} breaths/min is below 8.`,
  },
  {
    code: 'temperature_high',
    applies: (r) => typeof r.temperature === 'number' && r.temperature >= 39.5,
    describe: (r) => `Temperature ${r.temperature}°C is at or above 39.5°C.`,
  },
  {
    code: 'temperature_low',
    applies: (r) => typeof r.temperature === 'number' && r.temperature <= 35,
    describe: (r) => `Temperature ${r.temperature}°C is at or below 35°C.`,
  },
];

/** Urgent copy per language. Shown instead of a model summary. */
const URGENT_COPY = {
  en: {
    summary:
      'One of these readings is in a dangerous range. Contact a clinician or your local emergency services now. If you feel unwell, call your local emergency number (for example 911, 112 or 108) or go to the nearest emergency department. Do not wait for the numbers to improve on their own.',
    whatToWatch:
      'Do not rely on this simulated monitor for a decision — get a real measurement and clinical advice now.',
    safetyNote:
      'This is simulated demo data, not medical advice. A clinician must assess any real reading.',
  },
  ur: {
    summary:
      'ان ریڈنگز میں ایک قدر خطرناک حد میں ہے۔ ابھی اپنے ڈاکٹر یا مقامی ایمرجنسی سروسز سے رابطہ کریں۔ اگر آپ کی طبیعت خراب ہے تو اپنے ملک کا ایمرجنسی نمبر (مثلاً 1122، 112 یا 911) ملائیں یا قریبی ایمرجنسی ڈیپارٹمنٹ جائیں۔ نمبروں کے خود بہتر ہونے کا انتظار نہ کریں۔',
    whatToWatch:
      'اس سمولیشن مانیٹر پر فیصلہ نہ کریں — ابھی حقیقی پیمائش اور ڈاکٹری مشورہ حاصل کریں۔',
    safetyNote:
      'یہ سمولیشن ڈیٹا ہے، طبی مشورہ نہیں۔ کسی بھی حقیقی ریڈنگ کا جائزہ ڈاکٹر ہی لے سکتا ہے۔',
  },
  pa: {
    summary:
      'ਇਹਨਾਂ ਰੀਡਿੰਗਾਂ ਵਿੱਚ ਇੱਕ ਮੁੱਲ ਖ਼ਤਰਨਾਕ ਹੱਦ ਵਿੱਚ ਹੈ। ਹੁਣੇ ਆਪਣੇ ਡਾਕਟਰ ਜਾਂ ਸਥਾਨਕ ਐਮਰਜੈਂਸੀ ਸੇਵਾ ਨਾਲ ਸੰਪਰਕ ਕਰੋ। ਜੇ ਤਬੀਅਤ ਠੀਕ ਨਹੀਂ ਲੱਗ ਰਹੀ ਤਾਂ ਆਪਣੇ ਦੇਸ਼ ਦਾ ਐਮਰਜੈਂਸੀ ਨੰਬਰ (ਜਿਵੇਂ 112, 108 ਜਾਂ 1122) ਮਿਲਾਓ ਜਾਂ ਨਜ਼ਦੀਕੀ ਐਮਰਜੈਂਸੀ ਵਿਭਾਗ ਜਾਓ। ਸੰਖਿਆਵਾਂ ਦੇ ਆਪਣੇ ਆਪ ਸੁਧਰਨ ਦੀ ਉਡੀਕ ਨਾ ਕਰੋ।',
    whatToWatch:
      'ਇਸ ਸਿਮੂਲੇਟਿਡ ਮਾਨੀਟਰ ਨੂੰ ਫੈਸਲੇ ਲਈ ਆਧਾਰ ਨਾ ਬਣਾਓ — ਹੁਣੇ ਅਸਲੀ ਮਾਪ ਅਤੇ ਡਾਕਟਰੀ ਸਲਾਹ ਲਓ।',
    safetyNote:
      'ਇਹ ਸਿਮੂਲੇਟਿਡ ਡੇਟਾ ਹੈ, ਡਾਕਟਰੀ ਸਲਾਹ ਨਹੀਂ। ਕਿਸੇ ਵੀ ਅਸਲੀ ਰੀਡਿੰਗ ਦੀ ਜਾਂਚ ਡਾਕਟਰ ਹੀ ਕਰ ਸਕਦਾ ਹੈ।',
  },
  de: {
    summary:
      'Einer dieser Werte liegt in einem gefährlichen Bereich. Kontaktieren Sie jetzt einen Arzt oder den örtlichen Notruf. Wenn Ihnen schlecht ist, rufen Sie die Notrufnummer Ihres Landes (zum Beispiel 112 oder 911) an oder gehen Sie in die nächste Notaufnahme. Warten Sie nicht darauf, dass sich die Werte von selbst bessern.',
    whatToWatch:
      'Verlassen Sie sich bei einer Entscheidung nicht auf diesen simulierten Monitor — holen Sie jetzt eine echte Messung und ärztlichen Rat.',
    safetyNote:
      'Dies sind simulierte Demodaten, keine medizinische Beratung. Ein echter Messwert muss ärztlich beurteilt werden.',
  },
};

/** Urgent-response copy in the requested language, with English as fallback. */
export function urgentCopy(language = 'en') {
  return URGENT_COPY[language] || URGENT_COPY.en;
}

/**
 * Validates a POST /api/ai/vitals body.
 * Returns { ok: true, vitals } or { ok: false, error }.
 */
export function validateVitalsRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'A JSON request body is required.' };
  }

  const { readings, heartRateTrend, alerts, language = 'en' } = body;

  if (!readings || typeof readings !== 'object' || Array.isArray(readings)) {
    return { ok: false, error: 'Vital sign readings are required.' };
  }

  const cleanReadings = {};
  for (const field of READING_FIELDS) {
    const value = readings[field.key];
    if (value === undefined || value === null) continue;

    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { ok: false, error: `${field.label} must be a number.` };
    }
    if (value < field.min || value > field.max) {
      return {
        ok: false,
        error: `${field.label} must be between ${field.min} and ${field.max} ${field.unit}.`,
      };
    }
    cleanReadings[field.key] = value;
  }

  if (Object.keys(cleanReadings).length === 0) {
    return { ok: false, error: 'At least one vital sign reading is required.' };
  }

  let cleanTrend = [];
  if (heartRateTrend !== undefined) {
    if (!Array.isArray(heartRateTrend)) {
      return { ok: false, error: 'The heart rate trend must be a list of numbers.' };
    }
    if (heartRateTrend.length > MAX_TREND_POINTS) {
      return {
        ok: false,
        error: `The heart rate trend is limited to ${MAX_TREND_POINTS} readings.`,
      };
    }
    for (const point of heartRateTrend) {
      if (typeof point !== 'number' || !Number.isFinite(point) || point < 0 || point > 300) {
        return {
          ok: false,
          error: 'The heart rate trend must contain numbers between 0 and 300 bpm.',
        };
      }
    }
    cleanTrend = [...heartRateTrend];
  }

  let cleanAlerts = [];
  if (alerts !== undefined) {
    if (!Array.isArray(alerts)) {
      return { ok: false, error: 'Active alerts must be a list of text.' };
    }
    if (alerts.length > MAX_ALERTS) {
      return { ok: false, error: `Active alerts are limited to ${MAX_ALERTS} items.` };
    }
    for (const alert of alerts) {
      if (typeof alert !== 'string' || !alert.trim()) {
        return { ok: false, error: 'Each active alert must be non-empty text.' };
      }
      if (alert.length > MAX_ALERT_LENGTH) {
        return {
          ok: false,
          error: `Each active alert is limited to ${MAX_ALERT_LENGTH} characters.`,
        };
      }
      cleanAlerts.push(alert.trim());
    }
  }

  if (!VITALS_LANGUAGES.includes(language)) {
    return { ok: false, error: 'Choose a supported summary language.' };
  }

  return {
    ok: true,
    vitals: {
      readings: cleanReadings,
      heartRateTrend: cleanTrend,
      alerts: cleanAlerts,
      language,
    },
  };
}

/**
 * Returns the dangerous values found in `readings`, as
 * [{ code, message }]. Empty when every supplied value is outside the
 * red-flag thresholds. Runs before any model call.
 */
export function findRedFlags(readings) {
  if (!readings || typeof readings !== 'object') return [];
  return RED_FLAG_RULES.filter((rule) => rule.applies(readings)).map((rule) => ({
    code: rule.code,
    message: rule.describe(readings),
  }));
}

/**
 * Builds the model input from validated numbers and alert text only. Nothing
 * from the request beyond these fields can reach the model.
 */
export function buildVitalsInput({ readings, heartRateTrend = [], alerts = [] }) {
  const lines = ['Latest readings:'];
  const known = READING_FIELDS.filter((field) => typeof readings[field.key] === 'number');

  for (const field of known) {
    lines.push(`${field.label}: ${readings[field.key]} ${field.unit}`);
  }

  lines.push('', 'Heart rate trend, last 5 minutes (oldest to newest, bpm):');
  lines.push(heartRateTrend.length ? heartRateTrend.join(', ') : 'not supplied');

  lines.push('', 'Active threshold alerts shown by the app:');
  if (alerts.length) {
    for (const alert of alerts) lines.push(`- ${alert}`);
  } else {
    lines.push('- none');
  }

  return lines.join('\n');
}

/** Full system instruction for the requested language. */
export function buildVitalsSystemPrompt(language = 'en') {
  const languageRule = VITALS_LANGUAGE_INSTRUCTIONS[language] || VITALS_LANGUAGE_INSTRUCTIONS.en;
  return `${SYSTEM_INSTRUCTION_VITALS} ${languageRule}`;
}

/**
 * Safe, machine-readable failure for model output problems. The handler logs
 * only this code, never the raw provider message.
 */
export class VitalsResponseError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'VitalsResponseError';
    this.code = code;
  }
}

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function cleanStringList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => typeof item === 'string' && item.trim())
    .map((item) => item.trim());
}

/**
 * Parses the model's JSON text. Throws when the payload is unreadable, is not a
 * JSON object, or has no summary. Missing list/lines are filled with safe
 * defaults so a partial model reply still renders.
 */
export function parseVitalsResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new VitalsResponseError('empty_response', 'The vitals model returned an empty response.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new VitalsResponseError(
      'malformed_json',
      'The vitals model returned malformed JSON.'
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new VitalsResponseError(
      'non_object_response',
      'The vitals model did not return a JSON object.'
    );
  }

  const summary = cleanString(parsed.summary);
  if (!summary) {
    throw new VitalsResponseError(
      'missing_summary',
      'The vitals model did not return a summary.'
    );
  }

  return {
    summary,
    notableReadings: cleanStringList(parsed.notableReadings),
    whatToWatch:
      cleanString(parsed.whatToWatch) ||
      'No reading stands out as needing special attention in the supplied numbers.',
    safetyNote:
      cleanString(parsed.safetyNote) ||
      'This is simulated data, not medical advice. Contact a clinician about any concern.',
  };
}

/**
 * Express handler factory for POST /api/ai/vitals.
 * Auth, role and rate-limit checks are mounted by the router before it.
 */
export function createVitalsHandler({
  getAi,
  modelId = 'gemini-3.5-flash-lite',
  timeoutMs = VITALS_TIMEOUT_MS,
  logger = console,
} = {}) {
  return async function vitalsHandler(req, res) {
    const startedAt = Date.now();
    // A summary of live vitals must never be cached by a browser or proxy.
    res.setHeader('Cache-Control', 'no-store');

    const parsed = validateVitalsRequest(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { readings, heartRateTrend, alerts, language } = parsed.vitals;
    const redFlags = findRedFlags(readings);

    // Metadata only: counts, language and thresholds hit. No reading values are
    // logged, and nothing identifies the user beyond their role.
    const logMeta = (extra = {}) =>
      logger.log(
        JSON.stringify({
          event: 'vitals_request',
          language,
          readingCount: Object.keys(readings).length,
          trendPoints: heartRateTrend.length,
          alertCount: alerts.length,
          redFlag: redFlags.length > 0,
          redFlagCodes: redFlags.map((flag) => flag.code),
          userRole: req.session?.role || null,
          latencyMs: Date.now() - startedAt,
          model: null,
          ...extra,
        })
      );

    // Dangerous values are answered in server code before the model is called.
    if (redFlags.length > 0) {
      const copy = urgentCopy(language);
      logMeta({ urgent: true, model: null });
      return res.json({
        urgent: true,
        language,
        summary: copy.summary,
        notableReadings: redFlags.map((flag) => flag.message),
        whatToWatch: copy.whatToWatch,
        safetyNote: copy.safetyNote,
        redFlags,
        label: VITALS_LABEL,
        meta: {
          modelId: null,
          latencyMs: Date.now() - startedAt,
          timestamp: new Date().toISOString(),
        },
      });
    }

    const ai = getAi();
    if (!ai) {
      return res.status(503).json({
        error:
          'The vitals summary is not configured on this server yet. Add GEMINI_API_KEY to the server environment and try again.',
      });
    }

    const controller = new AbortController();
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error(`Vitals request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      // 503 UNAVAILABLE is retried three times total; every other error fails fast.
      const callPromise = withGeminiRetry(
        () =>
          ai.models.generateContent({
            model: modelId,
            contents: { parts: [{ text: buildVitalsInput({ readings, heartRateTrend, alerts }) }] },
            config: {
              systemInstruction: buildVitalsSystemPrompt(language),
              responseMimeType: 'application/json',
              responseSchema: VITALS_RESPONSE_SCHEMA,
              temperature: 0.2,
              abortSignal: controller.signal,
              // Fail fast instead of retrying silently behind the UI spinner.
              httpOptions: { retryOptions: { attempts: 1 } },
            },
          }),
        { signal: controller.signal, label: 'vitals', logger }
      );

      const response = await Promise.race([callPromise, timeoutPromise]);
      const latencyMs = Date.now() - startedAt;
      const summary = parseVitalsResponse(response?.text ?? '');

      const promptTokens = response?.usageMetadata?.promptTokenCount || 0;
      const completionTokens = response?.usageMetadata?.candidatesTokenCount || 0;

      logMeta({ failed: false, model: modelId });

      return res.json({
        ...summary,
        urgent: false,
        language,
        redFlags: [],
        label: VITALS_LABEL,
        meta: {
          modelId,
          latencyMs,
          promptTokens,
          completionTokens,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const incidentId = randomUUID();
      const timedOut = controller.signal.aborted;
      const errorCode = timedOut ? 'timeout' : err?.code || 'model_call_failed';

      // No raw provider or parse messages: they could echo readings or prompt text.
      logger.error(
        JSON.stringify({
          event: 'vitals_error',
          incidentId,
          language,
          readingCount: Object.keys(readings).length,
          modelId,
          latencyMs,
          timedOut,
          errorCode,
          errorName: err?.name || 'Error',
        })
      );

      return res.status(503).json({
        error: isGeminiUnavailable(err)
          ? AI_BUSY_MESSAGE
          : `The AI vitals summary is temporarily unavailable. Reference: ${incidentId}`,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };
}
