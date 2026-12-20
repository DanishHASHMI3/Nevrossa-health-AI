/**
 * Nevrossa Health AI — AI medical coding suggestions
 *
 * POST /api/ai/coding takes the SOAP note text the clinician already generated
 * and asks Gemini for ICD-10-CM and CPT suggestions. Every result is a draft
 * for a certified coder to confirm — never a billable code assignment.
 *
 * Privacy:
 *   - the request body accepts only the note text; no patient names, IDs or
 *     dates of birth are read from the client
 *   - logs contain metadata only (length, model, latency, token counts)
 *   - the API key never leaves the server
 */

import { randomUUID } from 'node:crypto';
import {
  SYSTEM_INSTRUCTION_CODING,
  CODING_RESPONSE_SCHEMA,
  CODING_LABEL,
} from './prompt.js';
import { verifyCodingSuggestions } from './codingReference.js';
import { AI_BUSY_MESSAGE, isGeminiUnavailable, withGeminiRetry } from './geminiRetry.js';

export { CODING_LABEL };

export const MAX_NOTE_LENGTH = 4000;
export const CODING_TIMEOUT_MS = 25_000;

const CONFIDENCE_LEVELS = ['high', 'medium', 'low'];

/** Keeps only digits for CPT and only letters/digits for ICD-10 display. */
function normalizeCode(type, value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return '';
  if (type === 'cpt') {
    const digits = raw.replace(/[^0-9]/g, '');
    return digits || raw;
  }
  return raw.toUpperCase().replace(/\s+/g, '');
}

/**
 * Validates a POST /api/ai/coding body.
 * Returns { ok: true, note } or { ok: false, error }.
 */
export function validateCodingRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'A JSON request body is required.' };
  }

  const { note } = body;
  if (typeof note !== 'string' || !note.trim()) {
    return { ok: false, error: 'Note text is required for coding suggestions.' };
  }

  const trimmed = note.trim();
  if (trimmed.length > MAX_NOTE_LENGTH) {
    return {
      ok: false,
      error: `Note text is limited to ${MAX_NOTE_LENGTH.toLocaleString('en-US')} characters.`,
    };
  }

  return { ok: true, note: trimmed };
}

/** Coerces one model suggestion into a safe, displayable shape. */
function normalizeSuggestion(type, entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;

  const code = normalizeCode(type, entry.code);
  if (!code) return null;

  const description =
    typeof entry.description === 'string' && entry.description.trim()
      ? entry.description.trim()
      : 'No description returned.';

  const rawConfidence =
    typeof entry.confidence === 'string' ? entry.confidence.trim().toLowerCase() : '';
  const confidence = CONFIDENCE_LEVELS.includes(rawConfidence) ? rawConfidence : 'low';

  const reason =
    typeof entry.reason === 'string' && entry.reason.trim()
      ? entry.reason.trim()
      : 'No supporting text was returned.';

  return { code, description, confidence, reason };
}

function normalizeSuggestionList(type, value) {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => normalizeSuggestion(type, entry)).filter(Boolean);
}

function normalizeGaps(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => typeof item === 'string' && item.trim())
    .map((item) => item.trim());
}

/**
 * Parses the model's JSON text. Throws when the payload is unreadable or is not
 * a JSON object; individual malformed suggestions are dropped, and missing or
 * invalid fields are coerced instead of failing the whole request.
 */
export function parseCodingResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('The coding model returned an empty response.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('The coding model returned malformed JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('The coding model did not return a JSON object.');
  }

  const icd10 = normalizeSuggestionList('icd10', parsed.icd10);
  const cpt = normalizeSuggestionList('cpt', parsed.cpt);
  const documentationGaps = normalizeGaps(parsed.documentationGaps);

  return {
    ...verifyCodingSuggestions({ icd10, cpt }),
    documentationGaps,
  };
}

/**
 * Express handler factory for POST /api/ai/coding.
 * Auth and role checks are mounted by the router before this handler.
 */
export function createCodingHandler({
  getAi,
  modelId = 'gemini-3.5-flash-lite',
  timeoutMs = CODING_TIMEOUT_MS,
  logger = console,
} = {}) {
  return async function codingHandler(req, res) {
    const startedAt = Date.now();
    const parsed = validateCodingRequest(req.body);

    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const ai = getAi();
    if (!ai) {
      return res.status(503).json({
        error:
          'The coding assistant is not configured on this server yet. Add GEMINI_API_KEY to the server environment and try again.',
      });
    }

    const controller = new AbortController();
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error(`Coding request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      // 503 UNAVAILABLE is retried three times total; every other error fails fast.
      const callPromise = withGeminiRetry(
        () =>
          ai.models.generateContent({
            model: modelId,
            contents: { parts: [{ text: parsed.note }] },
            config: {
              systemInstruction: SYSTEM_INSTRUCTION_CODING,
              responseMimeType: 'application/json',
              responseSchema: CODING_RESPONSE_SCHEMA,
              temperature: 0.1,
              abortSignal: controller.signal,
              // Fail fast instead of retrying silently behind the UI spinner.
              httpOptions: { retryOptions: { attempts: 1 } },
            },
          }),
        { signal: controller.signal, label: 'coding', logger }
      );

      const response = await Promise.race([callPromise, timeoutPromise]);
      const latencyMs = Date.now() - startedAt;

      const rawText = response?.text ?? '';
      const suggestions = parseCodingResponse(rawText);

      const promptTokens = response?.usageMetadata?.promptTokenCount || 0;
      const completionTokens = response?.usageMetadata?.candidatesTokenCount || 0;

      logger.log(
        JSON.stringify({
          event: 'coding_request',
          noteLength: parsed.note.length,
          modelId,
          latencyMs,
          tokens: promptTokens + completionTokens,
          userRole: req.session?.role || null,
          failed: false,
        })
      );

      return res.json({
        ...suggestions,
        label: CODING_LABEL,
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

      // Metadata only: never the note text, never the API key.
      logger.error(
        JSON.stringify({
          event: 'coding_error',
          incidentId,
          noteLength: parsed.note.length,
          modelId,
          latencyMs,
          timedOut: controller.signal.aborted,
          errorName: err?.name || 'Error',
          errorMessage: err?.message,
        })
      );

      return res.status(503).json({
        error: isGeminiUnavailable(err)
          ? AI_BUSY_MESSAGE
          : `The coding assistant is temporarily unavailable. Reference: ${incidentId}`,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };
}
