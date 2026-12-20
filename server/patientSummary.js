/**
 * Nevrossa Health AI — patient visit summary
 *
 * POST /api/ai/patient-summary turns the reviewed SOAP note into a short,
 * plain-language take-home draft for the patient.
 *
 * Safety and privacy:
 *   - doctor and admin roles only (enforced by the router)
 *   - the request body accepts only the note text and a language; patient names,
 *     IDs and dates of birth are never read from the client
 *   - the returned card is a draft: the UI keeps Copy / Print / Listen disabled
 *     until a clinician marks it reviewed
 *   - logs contain metadata only (note length, language, latency, tokens)
 *   - the API key never leaves the server
 */

import { randomUUID } from 'node:crypto';
import {
  SYSTEM_INSTRUCTION_PATIENT_SUMMARY,
  PATIENT_SUMMARY_LANGUAGE_INSTRUCTIONS,
  PATIENT_SUMMARY_RESPONSE_SCHEMA,
  PATIENT_SUMMARY_LABEL,
} from './prompt.js';
import { AI_BUSY_MESSAGE, isGeminiUnavailable, withGeminiRetry } from './geminiRetry.js';

export { PATIENT_SUMMARY_LABEL };

export const MAX_SOAP_LENGTH = 4000;
export const PATIENT_SUMMARY_TIMEOUT_MS = 25_000;
export const PATIENT_SUMMARY_LANGUAGES = ['en', 'ur', 'pa', 'de'];

/**
 * Validates a POST /api/ai/patient-summary body.
 * Returns { ok: true, note, language } or { ok: false, error }.
 */
export function validatePatientSummaryRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'A JSON request body is required.' };
  }

  const { note, language = 'en' } = body;

  if (typeof note !== 'string' || !note.trim()) {
    return { ok: false, error: 'The SOAP note text is required.' };
  }

  const trimmed = note.trim();
  if (trimmed.length > MAX_SOAP_LENGTH) {
    return {
      ok: false,
      error: `The SOAP note is limited to ${MAX_SOAP_LENGTH.toLocaleString('en-US')} characters.`,
    };
  }

  if (!PATIENT_SUMMARY_LANGUAGES.includes(language)) {
    return { ok: false, error: 'Choose a supported summary language.' };
  }

  return { ok: true, note: trimmed, language };
}

/** Model input is the note text alone, clearly framed. */
export function buildPatientSummaryInput(note) {
  return [
    "Clinician's SOAP note (the only source of facts; write for the patient):",
    '',
    note,
  ].join('\n');
}

/** Full system instruction for the chosen language. */
export function buildPatientSummarySystemPrompt(language = 'en') {
  const rule =
    PATIENT_SUMMARY_LANGUAGE_INSTRUCTIONS[language] || PATIENT_SUMMARY_LANGUAGE_INSTRUCTIONS.en;
  return `${SYSTEM_INSTRUCTION_PATIENT_SUMMARY} ${rule}`;
}

/** Safe failure for model output problems; only the code is logged. */
export class PatientSummaryResponseError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'PatientSummaryResponseError';
    this.code = code;
  }
}

/**
 * Parses the model's JSON text. Throws when the payload is unreadable, is not a
 * JSON object, or is missing either required field. Surrounding whitespace and
 * markdown code fences are tolerated because models occasionally add them.
 */
export function parsePatientSummaryResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new PatientSummaryResponseError(
      'empty_response',
      'The patient summary model returned an empty response.'
    );
  }

  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new PatientSummaryResponseError(
      'malformed_json',
      'The patient summary model returned malformed JSON.'
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new PatientSummaryResponseError(
      'non_object_response',
      'The patient summary model did not return a JSON object.'
    );
  }

  const summary = typeof parsed.summary === 'string' ? parsed.summary.trim() : '';
  const whenToSeekUrgentHelp =
    typeof parsed.whenToSeekUrgentHelp === 'string' ? parsed.whenToSeekUrgentHelp.trim() : '';

  if (!summary) {
    throw new PatientSummaryResponseError(
      'missing_summary',
      'The patient summary model did not return a summary.'
    );
  }
  if (!whenToSeekUrgentHelp) {
    throw new PatientSummaryResponseError(
      'missing_urgent_help',
      'The patient summary model did not return an urgent-help line.'
    );
  }

  return { summary, whenToSeekUrgentHelp };
}

/**
 * Express handler factory for POST /api/ai/patient-summary.
 * Auth, role and rate-limit checks are mounted by the router before it.
 */
export function createPatientSummaryHandler({
  getAi,
  modelId = 'gemini-3.5-flash-lite',
  timeoutMs = PATIENT_SUMMARY_TIMEOUT_MS,
  logger = console,
} = {}) {
  return async function patientSummaryHandler(req, res) {
    const startedAt = Date.now();
    // Patient-facing draft: never cache.
    res.setHeader('Cache-Control', 'no-store');

    const parsed = validatePatientSummaryRequest(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { note, language } = parsed;

    const logMeta = (extra = {}) =>
      logger.log(
        JSON.stringify({
          event: 'patient_summary_request',
          language,
          noteLength: note.length,
          userRole: req.session?.role || null,
          latencyMs: Date.now() - startedAt,
          model: null,
          ...extra,
        })
      );

    const ai = getAi();
    if (!ai) {
      return res.status(503).json({
        error:
          'The patient summary assistant is not configured on this server yet. Add GEMINI_API_KEY to the server environment and try again.',
      });
    }

    const controller = new AbortController();
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error(`Patient summary request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      // 503 UNAVAILABLE is retried three times total; every other error fails fast.
      const callPromise = withGeminiRetry(
        () =>
          ai.models.generateContent({
            model: modelId,
            contents: { parts: [{ text: buildPatientSummaryInput(note) }] },
            config: {
              systemInstruction: buildPatientSummarySystemPrompt(language),
              responseMimeType: 'application/json',
              responseSchema: PATIENT_SUMMARY_RESPONSE_SCHEMA,
              temperature: 0.2,
              abortSignal: controller.signal,
              // Fail fast instead of retrying silently behind the UI spinner.
              httpOptions: { retryOptions: { attempts: 1 } },
            },
          }),
        { signal: controller.signal, label: 'patient-summary', logger }
      );

      const response = await Promise.race([callPromise, timeoutPromise]);
      const latencyMs = Date.now() - startedAt;
      const summary = parsePatientSummaryResponse(response?.text ?? '');

      logMeta({ failed: false, model: modelId });

      return res.json({
        ...summary,
        language,
        label: PATIENT_SUMMARY_LABEL,
        reviewed: false,
        meta: {
          modelId,
          latencyMs,
          promptTokens: response?.usageMetadata?.promptTokenCount || 0,
          completionTokens: response?.usageMetadata?.candidatesTokenCount || 0,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      const incidentId = randomUUID();
      const timedOut = controller.signal.aborted;

      // No raw provider or parse messages: they could echo the note.
      logger.error(
        JSON.stringify({
          event: 'patient_summary_error',
          incidentId,
          language,
          noteLength: note.length,
          modelId,
          latencyMs: Date.now() - startedAt,
          timedOut,
          errorCode: timedOut ? 'timeout' : err?.code || 'model_call_failed',
          errorName: err?.name || 'Error',
        })
      );

      return res.status(503).json({
        error: isGeminiUnavailable(err)
          ? AI_BUSY_MESSAGE
          : `The patient summary assistant is temporarily unavailable. Reference: ${incidentId}`,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };
}
