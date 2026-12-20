/**
 * Nevrossa Health AI — AI claim denial & appeal assistant
 *
 * POST /api/ai/appeal explains a denial in plain language, suggests the likely
 * denial category, lists the documents needed, and drafts an appeal letter.
 *
 * Privacy:
 *   - the request accepts only the denial reason, the claim's CPT and ICD-10
 *     codes, the insurer name and a short clinical summary
 *   - patient names, IDs and dates of birth are never read from the client and
 *     never sent to Gemini
 *   - logs contain metadata only (lengths, model, latency, tokens)
 *   - the API key never leaves the server
 */

import { randomUUID } from 'node:crypto';
import {
  SYSTEM_INSTRUCTION_APPEAL,
  APPEAL_RESPONSE_SCHEMA,
  APPEAL_CATEGORIES,
  APPEAL_LABEL,
} from './prompt.js';
import { AI_BUSY_MESSAGE, isGeminiUnavailable, withGeminiRetry } from './geminiRetry.js';

export { APPEAL_LABEL };

export const MAX_APPEAL_FIELD_LENGTH = 4000;
export const MAX_APPEAL_CODE_LENGTH = 200;
export const APPEAL_TIMEOUT_MS = 25_000;

/** Trimmed string value, or '' for anything that is not a usable string. */
function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Validates a POST /api/ai/appeal body.
 * Returns { ok: true, appeal } or { ok: false, error }.
 */
export function validateAppealRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'A JSON request body is required.' };
  }

  const { denialReason, clinicalSummary, cpt, icd, insurer } = body;

  if (typeof denialReason !== 'string' || !denialReason.trim()) {
    return { ok: false, error: 'The denial reason is required.' };
  }

  if (denialReason.trim().length > MAX_APPEAL_FIELD_LENGTH) {
    return {
      ok: false,
      error: `The denial reason is limited to ${MAX_APPEAL_FIELD_LENGTH.toLocaleString('en-US')} characters.`,
    };
  }

  if (clinicalSummary !== undefined && typeof clinicalSummary !== 'string') {
    return { ok: false, error: 'The clinical summary must be text.' };
  }

  const summary = cleanString(clinicalSummary);
  if (summary.length > MAX_APPEAL_FIELD_LENGTH) {
    return {
      ok: false,
      error: `The clinical summary is limited to ${MAX_APPEAL_FIELD_LENGTH.toLocaleString('en-US')} characters.`,
    };
  }

  const codes = {};
  for (const [key, label] of [
    ['cpt', 'CPT'],
    ['icd', 'ICD-10'],
  ]) {
    const value = body[key];
    if (value !== undefined && typeof value !== 'string') {
      return { ok: false, error: `The ${label} code must be text.` };
    }
    const cleaned = cleanString(value);
    if (cleaned.length > MAX_APPEAL_CODE_LENGTH) {
      return { ok: false, error: `The ${label} code is too long.` };
    }
    codes[key] = cleaned;
  }

  if (insurer !== undefined && typeof insurer !== 'string') {
    return { ok: false, error: 'The insurer name must be text.' };
  }
  const insurerName = cleanString(insurer);
  if (insurerName.length > MAX_APPEAL_CODE_LENGTH) {
    return { ok: false, error: 'The insurer name is too long.' };
  }

  return {
    ok: true,
    appeal: {
      denialReason: denialReason.trim(),
      clinicalSummary: summary,
      cpt: codes.cpt,
      icd: codes.icd,
      insurer: insurerName,
    },
  };
}

/**
 * Builds the model input from the validated fields only. Nothing else from the
 * request (patient name, ID, date of birth) can reach the model.
 */
export function buildAppealInput(appeal) {
  const orPlaceholder = (value) => (value && value.trim() ? value.trim() : '[PLACEHOLDER]');

  return [
    `Insurer: ${orPlaceholder(appeal.insurer)}`,
    `CPT code: ${orPlaceholder(appeal.cpt)}`,
    `ICD-10 code: ${orPlaceholder(appeal.icd)}`,
    '',
    'Denial reason supplied by the insurer:',
    appeal.denialReason,
    '',
    'Clinical summary supplied by the billing team:',
    orPlaceholder(appeal.clinicalSummary),
  ].join('\n');
}

/** Normalizes a model category slug; unknown values become 'other'. */
function normalizeCategory(value) {
  const slug = cleanString(value)
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return APPEAL_CATEGORIES.includes(slug) ? slug : 'other';
}

function normalizeStringList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => typeof item === 'string' && item.trim())
    .map((item) => item.trim());
}

/**
 * Safe, machine-readable failure for model output problems. The handler logs
 * only this code (never the raw message) so provider errors cannot echo the
 * denial text or the generated letter into the logs.
 */
class AppealResponseError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AppealResponseError';
    this.code = code;
  }
}

/**
 * Parses the model's JSON text. Throws when the payload is unreadable, is not a
 * JSON object, or lacks the two required text fields. Missing document checklist
 * entries and an unknown category are coerced instead of failing the request.
 */
export function parseAppealResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new AppealResponseError('empty_response', 'The appeal model returned an empty response.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new AppealResponseError('malformed_json', 'The appeal model returned malformed JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppealResponseError(
      'non_object_response',
      'The appeal model did not return a JSON object.'
    );
  }

  const explanation = cleanString(parsed.explanation);
  if (!explanation) {
    throw new AppealResponseError(
      'missing_explanation',
      'The appeal model did not return an explanation.'
    );
  }

  const appealLetter = cleanString(parsed.appealLetter);
  if (!appealLetter) {
    throw new AppealResponseError(
      'missing_appeal_letter',
      'The appeal model did not return an appeal letter.'
    );
  }

  return {
    explanation,
    category: normalizeCategory(parsed.category),
    documentsNeeded: normalizeStringList(parsed.documentsNeeded),
    appealLetter,
  };
}

/**
 * Express handler factory for POST /api/ai/appeal.
 * Auth and role checks are mounted by the router before this handler.
 */
export function createAppealHandler({
  getAi,
  modelId = 'gemini-3.5-flash-lite',
  timeoutMs = APPEAL_TIMEOUT_MS,
  logger = console,
} = {}) {
  return async function appealHandler(req, res) {
    const startedAt = Date.now();
    // Appeal drafts are sensitive; never let a browser or proxy cache them.
    res.setHeader('Cache-Control', 'no-store');
    const parsed = validateAppealRequest(req.body);

    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const ai = getAi();
    if (!ai) {
      return res.status(503).json({
        error:
          'The appeal assistant is not configured on this server yet. Add GEMINI_API_KEY to the server environment and try again.',
      });
    }

    const controller = new AbortController();
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error(`Appeal request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      // 503 UNAVAILABLE is retried three times total; every other error fails fast.
      const callPromise = withGeminiRetry(
        () =>
          ai.models.generateContent({
            model: modelId,
            contents: { parts: [{ text: buildAppealInput(parsed.appeal) }] },
            config: {
              systemInstruction: SYSTEM_INSTRUCTION_APPEAL,
              responseMimeType: 'application/json',
              responseSchema: APPEAL_RESPONSE_SCHEMA,
              temperature: 0.1,
              abortSignal: controller.signal,
              // Fail fast instead of retrying silently behind the UI spinner.
              httpOptions: { retryOptions: { attempts: 1 } },
            },
          }),
        { signal: controller.signal, label: 'appeal', logger }
      );

      const response = await Promise.race([callPromise, timeoutPromise]);
      const latencyMs = Date.now() - startedAt;

      const appeal = parseAppealResponse(response?.text ?? '');

      const promptTokens = response?.usageMetadata?.promptTokenCount || 0;
      const completionTokens = response?.usageMetadata?.candidatesTokenCount || 0;

      // Metadata only: never the denial text, clinical summary or letter.
      logger.log(
        JSON.stringify({
          event: 'appeal_request',
          denialReasonLength: parsed.appeal.denialReason.length,
          clinicalSummaryLength: parsed.appeal.clinicalSummary.length,
          category: appeal.category,
          modelId,
          latencyMs,
          tokens: promptTokens + completionTokens,
          userRole: req.session?.role || null,
          failed: false,
        })
      );

      return res.json({
        ...appeal,
        label: APPEAL_LABEL,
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
      // Log metadata only. Raw provider/parse messages are deliberately omitted:
      // an upstream error could echo the denial text or the draft letter.
      const errorCode = timedOut ? 'timeout' : err?.code || 'model_call_failed';

      logger.error(
        JSON.stringify({
          event: 'appeal_error',
          incidentId,
          denialReasonLength: parsed.appeal.denialReason.length,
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
          : `The appeal assistant is temporarily unavailable. Reference: ${incidentId}`,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };
}
