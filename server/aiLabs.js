/**
 * Nevrossa Health AI — AI lab results explainer
 *
 * POST /api/ai/labs explains the lab results shown on the Lab Biomarkers page:
 * test name, value, unit, reference range and an in-range/out-of-range flag.
 *
 * Safety:
 *   - critical values are detected here, in server code, before any model call
 *     (thresholds live in server/criticalValues.js)
 *   - only the supplied result fields reach Gemini; names, patient IDs and
 *     record numbers are never read from the request
 *   - logs contain metadata only (counts, language, latency, tokens)
 *   - the API key never leaves the server
 */

import { randomUUID } from 'node:crypto';
import { SYSTEM_INSTRUCTION_LABS, LABS_RESPONSE_SCHEMA, LABS_LANGUAGE_INSTRUCTIONS, LABS_LABEL } from './prompt.js';
import { AI_BUSY_MESSAGE, isGeminiUnavailable, withGeminiRetry } from './geminiRetry.js';
import { findCriticalValues } from './criticalValues.js';

export { LABS_LABEL };

export const LABS_TIMEOUT_MS = 25_000;
export const MAX_LABS = 40;
export const MAX_TEST_NAME_LENGTH = 120;
export const MAX_UNIT_LENGTH = 30;
export const MAX_RANGE_LENGTH = 60;
export const LAB_FLAGS = ['high', 'normal', 'low'];
export const LABS_LANGUAGES = ['en', 'ur', 'pa', 'de'];

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Urgent copy per language. Shown instead of a model summary. */
const URGENT_COPY = {
  en: {
    summary:
      'One of these results is in a critical range and needs urgent attention. Contact a clinician now. If you feel very unwell, call your local emergency number or go to the nearest emergency department instead of waiting.',
    whatToWatch:
      'Do not wait for a repeat sample before speaking to a clinician about this result.',
    safetyNote:
      'This is simulated demo data, not medical advice. A clinician must review any real result.',
  },
  ur: {
    summary:
      'ان نتائج میں ایک قدر نازک حد میں ہے اور فوری توجہ چاہتی ہے۔ ابھی اپنے ڈاکٹر سے رابطہ کریں۔ اگر طبیعت بہت خراب ہے تو انتظار کے بجائے اپنے ملک کا ایمرجنسی نمبر ملائیں یا قریبی ایمرجنسی ڈیپارٹمنٹ جائیں۔',
    whatToWatch: 'اس نتیجے کے بارے میں ڈاکٹر سے بات کرنے سے پہلے دوبارہ ٹیسٹ کا انتظار نہ کریں۔',
    safetyNote: 'یہ سمولیشن ڈیٹا ہے، طبی مشورہ نہیں۔ کسی بھی حقیقی نتیجے کا جائزہ ڈاکٹر ہی لے سکتا ہے۔',
  },
  pa: {
    summary:
      'ਇਹਨਾਂ ਨਤੀਜਿਆਂ ਵਿੱਚ ਇੱਕ ਮੁੱਲ ਨਾਜ਼ੁਕ ਹੱਦ ਵਿੱਚ ਹੈ ਅਤੇ ਤੁਰੰਤ ਧਿਆਨ ਚਾਹੁੰਦਾ ਹੈ। ਹੁਣੇ ਆਪਣੇ ਡਾਕਟਰ ਨਾਲ ਸੰਪਰਕ ਕਰੋ। ਜੇ ਤਬੀਅਤ ਬਹੁਤ ਖ਼ਰਾਬ ਹੈ ਤਾਂ ਉਡੀਕ ਕਰਨ ਦੀ ਥਾਂ ਆਪਣੇ ਦੇਸ਼ ਦਾ ਐਮਰਜੈਂਸੀ ਨੰਬਰ ਮਿਲਾਓ ਜਾਂ ਨਜ਼ਦੀਕੀ ਐਮਰਜੈਂਸੀ ਵਿਭਾਗ ਜਾਓ।',
    whatToWatch: 'ਇਸ ਨਤੀਜੇ ਬਾਰੇ ਡਾਕਟਰ ਨਾਲ ਗੱਲ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਦੁਬਾਰਾ ਟੈਸਟ ਦੀ ਉਡੀਕ ਨਾ ਕਰੋ।',
    safetyNote: 'ਇਹ ਸਿਮੂਲੇਟਿਡ ਡੇਟਾ ਹੈ, ਡਾਕਟਰੀ ਸਲਾਹ ਨਹੀਂ। ਕਿਸੇ ਵੀ ਅਸਲੀ ਨਤੀਜੇ ਦੀ ਜਾਂਚ ਡਾਕਟਰ ਹੀ ਕਰ ਸਕਦਾ ਹੈ।',
  },
  de: {
    summary:
      'Einer dieser Werte liegt in einem kritischen Bereich und braucht sofortige Aufmerksamkeit. Kontaktieren Sie jetzt einen Arzt. Wenn Sie sich sehr schlecht fühlen, rufen Sie den örtlichen Notruf an oder gehen Sie in die nächste Notaufnahme, statt abzuwarten.',
    whatToWatch:
      'Warten Sie nicht auf eine Kontrollprobe, bevor Sie mit einem Arzt über diesen Wert sprechen.',
    safetyNote:
      'Dies sind simulierte Demodaten, keine medizinische Beratung. Ein echter Befund muss ärztlich beurteilt werden.',
  },
};

export function urgentCopy(language = 'en') {
  return URGENT_COPY[language] || URGENT_COPY.en;
}

/**
 * Validates a POST /api/ai/labs body.
 * Returns { ok: true, labs: { results, language } } or { ok: false, error }.
 */
export function validateLabsRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'A JSON request body is required.' };
  }

  const { results, language = 'en' } = body;

  if (!Array.isArray(results) || results.length === 0) {
    return { ok: false, error: 'At least one lab result is required.' };
  }
  if (results.length > MAX_LABS) {
    return { ok: false, error: `Lab results are limited to ${MAX_LABS} entries.` };
  }

  const cleanResults = [];
  for (const [index, entry] of results.entries()) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, error: `Lab result ${index + 1} is not a valid result.` };
    }

    const name = cleanString(entry.name);
    if (!name) {
      return { ok: false, error: `Lab result ${index + 1} is missing a test name.` };
    }
    if (name.length > MAX_TEST_NAME_LENGTH) {
      return {
        ok: false,
        error: `Lab result ${index + 1} has a test name longer than ${MAX_TEST_NAME_LENGTH} characters.`,
      };
    }

    // Accept a number or a numeric string ("5.2"): the page renders values as text.
    const rawValue = entry.value;
    const value =
      typeof rawValue === 'number'
        ? rawValue
        : typeof rawValue === 'string' && rawValue.trim()
          ? Number(rawValue)
          : NaN;
    if (!Number.isFinite(value)) {
      return { ok: false, error: `Lab result ${index + 1} (${name}) needs a numeric value.` };
    }

    const unit = cleanString(entry.unit);
    if (unit.length > MAX_UNIT_LENGTH) {
      return { ok: false, error: `Lab result ${index + 1} has a unit that is too long.` };
    }

    const range = cleanString(entry.range);
    if (range.length > MAX_RANGE_LENGTH) {
      return {
        ok: false,
        error: `Lab result ${index + 1} has a reference range longer than ${MAX_RANGE_LENGTH} characters.`,
      };
    }

    const rawFlag = cleanString(entry.flag).toLowerCase();
    const flag = LAB_FLAGS.includes(rawFlag) ? rawFlag : 'normal';

    cleanResults.push({ name, value, unit, range, flag });
  }

  if (!LABS_LANGUAGES.includes(language)) {
    return { ok: false, error: 'Choose a supported explanation language.' };
  }

  return { ok: true, labs: { results: cleanResults, language } };
}

/**
 * Builds the model input from the validated results only. Nothing else from the
 * request (patient name, ID, date of birth) can reach the model.
 */
export function buildLabsInput(results) {
  const lines = ['Lab results supplied by the app (simulated sample data):', ''];
  for (const result of results) {
    const unit = result.unit ? ` ${result.unit}` : '';
    const range = result.range ? ` (reference range: ${result.range})` : ' (no reference range supplied)';
    lines.push(`- ${result.name}: ${result.value}${unit}${range} — ${result.flag}`);
  }
  return lines.join('\n');
}

/** Full system instruction for the requested language. */
export function buildLabsSystemPrompt(language = 'en') {
  const rule = LABS_LANGUAGE_INSTRUCTIONS[language] || LABS_LANGUAGE_INSTRUCTIONS.en;
  return `${SYSTEM_INSTRUCTION_LABS} ${rule}`;
}

/**
 * Safe, machine-readable failure for model output problems. The handler logs
 * only this code, never the raw provider message.
 */
export class LabsResponseError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'LabsResponseError';
    this.code = code;
  }
}

function cleanStringList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => typeof item === 'string' && item.trim())
    .map((item) => item.trim());
}

function cleanExplanations(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry) =>
        entry &&
        typeof entry === 'object' &&
        !Array.isArray(entry) &&
        typeof entry.test === 'string' &&
        entry.test.trim() &&
        typeof entry.explanation === 'string' &&
        entry.explanation.trim()
    )
    .map((entry) => ({ test: entry.test.trim(), explanation: entry.explanation.trim() }));
}

/**
 * Parses the model's JSON text. Throws when the payload is unreadable, is not a
 * JSON object, or has no summary. A missing explanation list or question list is
 * coerced to an empty list so a partial reply still renders.
 */
export function parseLabsResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new LabsResponseError('empty_response', 'The labs model returned an empty response.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new LabsResponseError('malformed_json', 'The labs model returned malformed JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new LabsResponseError(
      'non_object_response',
      'The labs model did not return a JSON object.'
    );
  }

  const summary = cleanString(parsed.summary);
  if (!summary) {
    throw new LabsResponseError('missing_summary', 'The labs model did not return a summary.');
  }

  return {
    summary,
    explanations: cleanExplanations(parsed.explanations),
    questionsForDoctor: cleanStringList(parsed.questionsForDoctor),
  };
}

/**
 * Express handler factory for POST /api/ai/labs.
 * Auth, role and rate-limit checks are mounted by the router before it.
 */
export function createLabsHandler({
  getAi,
  modelId = 'gemini-3.5-flash-lite',
  timeoutMs = LABS_TIMEOUT_MS,
  logger = console,
} = {}) {
  return async function labsHandler(req, res) {
    const startedAt = Date.now();
    // Lab explanations are health data; never cache them.
    res.setHeader('Cache-Control', 'no-store');

    const parsed = validateLabsRequest(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { results, language } = parsed.labs;
    const criticalValues = findCriticalValues(results);
    const flaggedCount = results.filter((result) => result.flag !== 'normal').length;

    // Metadata only: counts, language and which thresholds tripped. Never values.
    const logMeta = (extra = {}) =>
      logger.log(
        JSON.stringify({
          event: 'labs_request',
          language,
          resultCount: results.length,
          flaggedCount,
          critical: criticalValues.length > 0,
          criticalCodes: [...new Set(criticalValues.map((value) => value.key))],
          userRole: req.session?.role || null,
          latencyMs: Date.now() - startedAt,
          model: null,
          ...extra,
        })
      );

    // Critical values are answered in server code before the model is called.
    if (criticalValues.length > 0) {
      const copy = urgentCopy(language);
      logMeta({ urgent: true, model: null });
      return res.json({
        urgent: true,
        language,
        summary: copy.summary,
        explanations: [],
        questionsForDoctor: [],
        whatToWatch: copy.whatToWatch,
        safetyNote: copy.safetyNote,
        criticalValues,
        label: LABS_LABEL,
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
          'The lab results explainer is not configured on this server yet. Add GEMINI_API_KEY to the server environment and try again.',
      });
    }

    const controller = new AbortController();
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error(`Labs request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      // 503 UNAVAILABLE is retried three times total; every other error fails fast.
      const callPromise = withGeminiRetry(
        () =>
          ai.models.generateContent({
            model: modelId,
            contents: { parts: [{ text: buildLabsInput(results) }] },
            config: {
              systemInstruction: buildLabsSystemPrompt(language),
              responseMimeType: 'application/json',
              responseSchema: LABS_RESPONSE_SCHEMA,
              temperature: 0.2,
              abortSignal: controller.signal,
              // Fail fast instead of retrying silently behind the UI spinner.
              httpOptions: { retryOptions: { attempts: 1 } },
            },
          }),
        { signal: controller.signal, label: 'labs', logger }
      );

      const response = await Promise.race([callPromise, timeoutPromise]);
      const latencyMs = Date.now() - startedAt;
      const explanation = parseLabsResponse(response?.text ?? '');

      const promptTokens = response?.usageMetadata?.promptTokenCount || 0;
      const completionTokens = response?.usageMetadata?.candidatesTokenCount || 0;

      logMeta({ failed: false, model: modelId });

      return res.json({
        ...explanation,
        urgent: false,
        language,
        criticalValues: [],
        label: LABS_LABEL,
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

      // No raw provider or parse messages: they could echo results or prompt text.
      logger.error(
        JSON.stringify({
          event: 'labs_error',
          incidentId,
          language,
          resultCount: results.length,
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
          : `The AI lab results explainer is temporarily unavailable. Reference: ${incidentId}`,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };
}
