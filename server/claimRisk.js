/**
 * Nevrossa Health AI — AI claim risk check
 *
 * POST /api/ai/claim-risk checks a draft claim before it is transmitted:
 *   1. deterministic rules run here, in server code
 *      - prior authorization required for a CPT but not on file
 *      - the ICD-10 diagnosis does not support the E/M level
 *      - a duplicate claim already exists for the same service date and code
 *   2. Gemini (25 s timeout) explains the findings that fired and suggests fixes
 *
 * Safety and privacy:
 *   - billing staff, doctor and admin roles only (enforced by the router)
 *   - the request accepts only the draft claim fields; patient names, IDs and
 *     dates of birth are never read from the client or sent to Gemini
 *   - the rule tables below are demo rules, not payer policy: the copy tells the
 *     team to verify with the payer
 *   - logs contain metadata only (rule ids, risk level, counts, latency, tokens)
 *   - the API key never leaves the server
 */

import { randomUUID } from 'node:crypto';
import {
  SYSTEM_INSTRUCTION_CLAIM_RISK,
  CLAIM_RISK_RESPONSE_SCHEMA,
  CLAIM_RISK_RULE_IDS,
  CLAIM_RISK_LABEL,
} from './prompt.js';
import { AI_BUSY_MESSAGE, isGeminiUnavailable, withGeminiRetry } from './geminiRetry.js';

export { CLAIM_RISK_LABEL, CLAIM_RISK_RULE_IDS };

export const MAX_CLAIM_LENGTH = 4000;
export const MAX_CODE_LENGTH = 120;
export const CLAIM_RISK_TIMEOUT_MS = 25_000;
export const RISK_LEVELS = ['low', 'medium', 'high'];

/**
 * Demo prior-authorization rules. These are illustrative app rules, not a payer
 * policy: the UI and prompt both tell the team to verify with the payer.
 */
export const PRIOR_AUTH_REQUIRED_CPT = {
  '70551': 'MRI brain without contrast',
  '70553': 'MRI brain with and without contrast',
  '72148': 'MRI lumbar spine without contrast',
  '72158': 'MRI lumbar spine with contrast',
  '73221': 'MRI upper extremity joint without contrast',
  '73721': 'MRI knee without contrast',
  '73722': 'MRI knee with contrast',
  '27447': 'Total knee arthroplasty',
  '29880': 'Knee arthroscopy with meniscectomy and chondroplasty',
  '29881': 'Knee arthroscopy with meniscectomy',
  '45378': 'Colonoscopy, diagnostic',
  '93458': 'Left heart catheterization',
  '97110': 'Therapeutic exercise (physical therapy)',
  '97140': 'Manual therapy',
};

/** E/M levels that need a supporting (non-Z) diagnosis in the draft. */
export const HIGH_LEVEL_EM_CPT = ['99214', '99215'];

const CPT_TOKEN = /^\d{4,5}[A-Z]?$/;
const ICD_TOKEN = /^[A-Z][0-9]{2}(?:\.[0-9A-Z]{1,4})?$/;

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Splits a code field into normalized CPT tokens, ignoring parenthetical text. */
export function splitCptCodes(value) {
  const text = cleanString(value).toUpperCase();
  if (!text) return [];
  const tokens = text.split(/[^A-Z0-9.]+/).filter(Boolean);
  return [...new Set(tokens.filter((token) => CPT_TOKEN.test(token)))];
}

/** Splits a code field into normalized ICD-10 tokens, ignoring parenthetical text. */
export function splitIcdCodes(value) {
  const text = cleanString(value).toUpperCase();
  if (!text) return [];
  const tokens = text.split(/[^A-Z0-9.]+/).filter(Boolean);
  return [...new Set(tokens.filter((token) => ICD_TOKEN.test(token)))];
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

/**
 * Validates a POST /api/ai/claim-risk body.
 * Returns { ok: true, draft } or { ok: false, error }.
 */
export function validateClaimRiskRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'A JSON request body is required.' };
  }

  const { cpt, icd, insurer, visitType, priorAuthOnFile, serviceDate } = body;

  if (typeof cpt !== 'string' || !cpt.trim()) {
    return { ok: false, error: 'At least one CPT code is required.' };
  }
  if (typeof icd !== 'string' || !icd.trim()) {
    return { ok: false, error: 'At least one ICD-10 diagnosis code is required.' };
  }

  const cleaned = {
    cpt: cpt.trim(),
    icd: icd.trim(),
    insurer: cleanString(insurer),
    visitType: cleanString(visitType),
  };

  for (const [key, label] of [
    ['cpt', 'CPT'],
    ['icd', 'ICD-10'],
  ]) {
    if (cleaned[key].length > MAX_CODE_LENGTH) {
      return { ok: false, error: `The ${label} code field is too long.` };
    }
  }
  const totalLength =
    cleaned.cpt.length + cleaned.icd.length + cleaned.insurer.length + cleaned.visitType.length;
  if (totalLength > MAX_CLAIM_LENGTH) {
    return {
      ok: false,
      error: `The draft claim is limited to ${MAX_CLAIM_LENGTH.toLocaleString('en-US')} characters.`,
    };
  }

  if (priorAuthOnFile !== undefined && typeof priorAuthOnFile !== 'boolean') {
    return { ok: false, error: 'Prior authorization on file must be true or false.' };
  }

  if (serviceDate !== undefined && serviceDate !== null && serviceDate !== '') {
    if (typeof serviceDate !== 'string' || !isIsoDate(serviceDate)) {
      return { ok: false, error: 'The service date must be a YYYY-MM-DD date.' };
    }
  }

  return {
    ok: true,
    draft: {
      cpt: cleaned.cpt,
      icd: cleaned.icd,
      insurer: cleaned.insurer,
      visitType: cleaned.visitType,
      priorAuthOnFile: priorAuthOnFile === true,
      serviceDate: isIsoDate(serviceDate) ? serviceDate : todayIsoDate(),
    },
  };
}

/** Normalizes a claim-history date (Date object or ISO string) to YYYY-MM-DD. */
export function toDateKey(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  const text = cleanString(value);
  const match = text.match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : text;
}

/**
 * Runs the three deterministic rules. Returns a list of findings in a stable
 * order: [{ rule, detail }]. `detail` is internal wording used to prompt the
 * model and to log; the user-facing text comes from the parsed model reply.
 *
 * `existingClaims` may hold raw rows ({ cpt, service_date }) or mapped claims
 * ({ cpt, date }); both are accepted.
 */
export function runClaimRules(draft, existingClaims = []) {
  const issues = [];
  const cptCodes = splitCptCodes(draft.cpt);
  const icdCodes = splitIcdCodes(draft.icd);

  if (draft.priorAuthOnFile !== true) {
    const missing = cptCodes
      .map((code) => ({ code, label: PRIOR_AUTH_REQUIRED_CPT[code] }))
      .filter((entry) => entry.label);
    if (missing.length > 0) {
      issues.push({
        rule: 'prior_auth_missing',
        detail: `CPT ${missing
          .map((entry) => `${entry.code} (${entry.label})`)
          .join(', ')} requires prior authorization on file, and the draft says none is on file.`,
      });
    }
  }

  const highLevelEm = cptCodes.filter((code) => HIGH_LEVEL_EM_CPT.includes(code));
  const nonScreeningDiagnosis = icdCodes.filter((code) => !code.startsWith('Z'));
  if (highLevelEm.length > 0 && icdCodes.length > 0 && nonScreeningDiagnosis.length === 0) {
    issues.push({
      rule: 'diagnosis_cpt_mismatch',
      detail: `CPT ${highLevelEm.join(
        ', '
      )} is a high-level E/M code, but the only diagnosis code(s) supplied (${icdCodes.join(
        ', '
      )}) are screening or administrative Z codes that do not support that level of service.`,
    });
  }

  const history = Array.isArray(existingClaims) ? existingClaims : [];
  const serviceDate = toDateKey(draft.serviceDate);
  const duplicates = history.filter((claim) => {
    if (!claim || typeof claim !== 'object') return false;
    const status = cleanString(claim.status).toLowerCase();
    if (status.includes('denied') || status.includes('void') || status.includes('cancel')) {
      return false;
    }
    const claimDate = toDateKey(claim.service_date ?? claim.serviceDate ?? claim.date);
    if (claimDate !== serviceDate) return false;
    const claimCodes = splitCptCodes(claim.cpt);
    return claimCodes.some((code) => cptCodes.includes(code));
  });

  if (duplicates.length > 0) {
    const duplicateCodes = [
      ...new Set(duplicates.flatMap((claim) => splitCptCodes(claim.cpt))),
    ].filter((code) => cptCodes.includes(code));
    issues.push({
      rule: 'duplicate_claim',
      detail: `${duplicates.length} existing claim(s) already cover CPT ${duplicateCodes.join(
        ', '
      )} for the same service date (${serviceDate}).`,
    });
  }

  return issues;
}

/** High risk for authorization or duplicate problems, medium otherwise. */
export function riskLevelFor(issues = []) {
  if (issues.some((issue) => issue.rule === 'prior_auth_missing' || issue.rule === 'duplicate_claim')) {
    return 'high';
  }
  return issues.length > 0 ? 'medium' : 'low';
}

/** Model input: the draft fields plus the findings that fired. Nothing else. */
export function buildClaimRiskInput(draft, issues) {
  const codeList = (value) => (value ? value : '[not provided]');
  return [
    'Draft claim fields supplied by the billing team (no patient identifiers):',
    `CPT: ${codeList(draft.cpt)}`,
    `ICD-10: ${codeList(draft.icd)}`,
    `Insurer: ${codeList(draft.insurer)}`,
    `Visit type: ${codeList(draft.visitType)}`,
    `Prior authorization on file: ${draft.priorAuthOnFile ? 'yes' : 'no'}`,
    `Service date: ${draft.serviceDate}`,
    '',
    'Rule findings from server code (explain each one, using the same rule id):',
    ...issues.map((issue) => `- ${issue.rule}: ${issue.detail}`),
  ].join('\n');
}

/** Safe failure for model output problems; only the code is logged. */
export class ClaimRiskResponseError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ClaimRiskResponseError';
    this.code = code;
  }
}

/**
 * Parses the model's JSON text. Throws when the payload is unreadable, is not a
 * JSON object, or has no usable issue entries. Surrounding whitespace and
 * markdown code fences are tolerated.
 */
export function parseClaimRiskResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new ClaimRiskResponseError(
      'empty_response',
      'The claim risk model returned an empty response.'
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
    throw new ClaimRiskResponseError(
      'malformed_json',
      'The claim risk model returned malformed JSON.'
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ClaimRiskResponseError(
      'non_object_response',
      'The claim risk model did not return a JSON object.'
    );
  }

  if (!Array.isArray(parsed.issues) || parsed.issues.length === 0) {
    throw new ClaimRiskResponseError(
      'missing_issues',
      'The claim risk model did not return any issue explanations.'
    );
  }

  const issues = [];
  for (const entry of parsed.issues) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;

    const rule = cleanString(entry.rule).toLowerCase();
    if (!CLAIM_RISK_RULE_IDS.includes(rule)) continue;

    const explanation = cleanString(entry.explanation);
    const suggestedFix = cleanString(entry.suggestedFix);
    if (!explanation || !suggestedFix) {
      throw new ClaimRiskResponseError(
        'missing_issue_text',
        'The claim risk model returned an issue without an explanation or fix.'
      );
    }

    if (issues.some((issue) => issue.rule === rule)) continue;
    issues.push({ rule, explanation, suggestedFix });
  }

  if (issues.length === 0) {
    throw new ClaimRiskResponseError(
      'no_usable_issues',
      'The claim risk model did not return a usable issue explanation.'
    );
  }

  return issues;
}

/**
 * Express handler factory for POST /api/ai/claim-risk.
 * Auth, role and rate-limit checks are mounted by the router before it.
 *
 * `loadClaimHistory(req)` is optional and returns the claims already on file for
 * the session; it powers the duplicate rule and must never throw upwards.
 */
export function createClaimRiskHandler({
  getAi,
  loadClaimHistory,
  modelId = 'gemini-3.5-flash-lite',
  timeoutMs = CLAIM_RISK_TIMEOUT_MS,
  logger = console,
} = {}) {
  return async function claimRiskHandler(req, res) {
    const startedAt = Date.now();
    // Claim data is sensitive; never cache it.
    res.setHeader('Cache-Control', 'no-store');

    const parsed = validateClaimRiskRequest(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { draft } = parsed;

    let history = [];
    if (typeof loadClaimHistory === 'function') {
      try {
        history = (await loadClaimHistory(req)) || [];
      } catch {
        // Duplicate detection is best effort: a history read failure must not
        // block the other two rules.
        history = [];
      }
    }

    const findings = runClaimRules(draft, history);
    const riskLevel = riskLevelFor(findings);
    const ruleIds = findings.map((finding) => finding.rule);

    const logMeta = (extra = {}) =>
      logger.log(
        JSON.stringify({
          event: 'claim_risk_request',
          riskLevel,
          rules: ruleIds,
          cptCount: splitCptCodes(draft.cpt).length,
          priorAuthOnFile: draft.priorAuthOnFile,
          historyCount: Array.isArray(history) ? history.length : 0,
          userRole: req.session?.role || null,
          model: null,
          latencyMs: Date.now() - startedAt,
          ...extra,
        })
      );

    // Nothing fired: answer in server code, no model call needed.
    if (findings.length === 0) {
      logMeta({ failed: false, model: null });
      return res.json({
        riskLevel: 'low',
        issues: [],
        label: CLAIM_RISK_LABEL,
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
          'The claim risk assistant is not configured on this server yet. Add GEMINI_API_KEY to the server environment and try again.',
      });
    }

    const controller = new AbortController();
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error(`Claim risk request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      // 503 UNAVAILABLE is retried three times total; every other error fails fast.
      const callPromise = withGeminiRetry(
        () =>
          ai.models.generateContent({
            model: modelId,
            contents: { parts: [{ text: buildClaimRiskInput(draft, findings) }] },
            config: {
              systemInstruction: SYSTEM_INSTRUCTION_CLAIM_RISK,
              responseMimeType: 'application/json',
              responseSchema: CLAIM_RISK_RESPONSE_SCHEMA,
              temperature: 0.2,
              abortSignal: controller.signal,
              // Fail fast instead of retrying silently behind the UI spinner.
              httpOptions: { retryOptions: { attempts: 1 } },
            },
          }),
        { signal: controller.signal, label: 'claim-risk', logger }
      );

      const response = await Promise.race([callPromise, timeoutPromise]);
      const latencyMs = Date.now() - startedAt;
      const explained = parseClaimRiskResponse(response?.text ?? '');

      // Every rule that fired must be explained; extra model entries are ignored.
      const issues = findings.map((finding) => {
        const match = explained.find((entry) => entry.rule === finding.rule);
        if (!match) {
          throw new ClaimRiskResponseError(
            'missing_rule_explanation',
            `The claim risk model did not explain the ${finding.rule} finding.`
          );
        }
        return {
          rule: finding.rule,
          explanation: match.explanation,
          suggestedFix: match.suggestedFix,
        };
      });

      logMeta({ failed: false, model: modelId });

      return res.json({
        riskLevel,
        issues,
        label: CLAIM_RISK_LABEL,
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

      // No raw provider or parse messages: they could echo the draft fields.
      logger.error(
        JSON.stringify({
          event: 'claim_risk_error',
          incidentId,
          riskLevel,
          rules: ruleIds,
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
          : `The claim risk assistant is temporarily unavailable. Reference: ${incidentId}`,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };
}
