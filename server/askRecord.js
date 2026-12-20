/**
 * Nevrossa Health AI — "Ask my record"
 *
 * POST /api/ai/ask-record answers a question from the patient's own medical
 * record. Server code selects only the records that match the question by
 * keyword and date, then Gemini (25 s timeout) writes the answer from those
 * entries alone.
 *
 * Safety and privacy:
 *   - any signed-in role may ask, but the router resolves the patient through
 *     the data layer, so a patient can only reach their own record
 *   - only the question and the selected record entries are sent; patient names,
 *     patient IDs and record IDs never reach Gemini (records are numbered)
 *   - the answer is grounded: if the entries do not contain the answer the model
 *     must say "I could not find that in the record", and no diagnosis or
 *     medicine advice is allowed
 *   - logs contain metadata only (lengths, record counts, types, latency, tokens)
 *   - the API key never leaves the server
 */

import { randomUUID } from 'node:crypto';
import {
  SYSTEM_INSTRUCTION_ASK_RECORD,
  ASK_RECORD_RESPONSE_SCHEMA,
  ASK_RECORD_LABEL,
} from './prompt.js';
import { AI_BUSY_MESSAGE, isGeminiUnavailable, withGeminiRetry } from './geminiRetry.js';

export { ASK_RECORD_LABEL };

export const MAX_QUESTION_LENGTH = 500;
export const ASK_RECORD_TIMEOUT_MS = 25_000;
export const NOT_FOUND_ANSWER = 'I could not find that in the record.';
export const ASK_RECORD_TYPES = ['lab', 'vital', 'encounter', 'claim', 'appointment'];
export const MAX_RECORDS = 12;

/** Words that point a question at one kind of record. */
const TYPE_KEYWORDS = {
  lab: [
    'lab',
    'labs',
    'blood work',
    'blood test',
    'blood test results',
    'panel',
    'a1c',
    'cholesterol',
    'lipid',
    'vitamin',
    'ferritin',
    'creatinine',
    'crp',
    'analyte',
    'test result',
    'test results',
  ],
  vital: [
    'vital',
    'vitals',
    'heart rate',
    'resting heart rate',
    'hrv',
    'readiness',
    'readiness score',
    'wearable',
    'sleep',
  ],
  encounter: [
    'visit',
    'visits',
    'encounter',
    'encounters',
    'soap',
    'diagnosis',
    'assessment',
    'plan',
    'exam',
    'note',
    'notes',
    'doctor',
    'clinician',
  ],
  claim: [
    'claim',
    'claims',
    'bill',
    'billed',
    'billing',
    'insurance',
    'denied',
    'denial',
    'copay',
    'paid',
    'payment',
    'charged',
    'reimbursement',
  ],
  appointment: [
    'appointment',
    'appointments',
    'schedule',
    'scheduled',
    'upcoming',
    'next visit',
    'booked',
    'book',
  ],
};

const MONTHS = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const STOPWORDS = new Set([
  'what',
  'whats',
  'when',
  'where',
  'which',
  'who',
  'were',
  'was',
  'are',
  'is',
  'did',
  'do',
  'does',
  'the',
  'and',
  'for',
  'about',
  'from',
  'with',
  'have',
  'has',
  'had',
  'any',
  'there',
  'please',
  'show',
  'tell',
  'give',
  'list',
  'can',
  'you',
  'your',
  'it',
  'its',
  'at',
  'to',
  'of',
  'in',
  'on',
  'my',
  'me',
  'mine',
  'i',
  'a',
  'an',
  'last',
  'latest',
  'recent',
  'recently',
  'most',
  'next',
  'upcoming',
  'newest',
  'record',
  'records',
  'result',
  'results',
  'how',
  'why',
  'much',
  'many',
  'this',
  'that',
  'them',
  'they',
  'there',
  'current',
]);

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isoDay(value) {
  if (!value) return '';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }
  const match = String(value).match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : '';
}

function money(value) {
  return value === null || value === undefined ? '' : String(Number(value));
}

function joinSentences(parts) {
  return parts
    .map((part) => cleanString(part))
    .filter(Boolean)
    .join(' ');
}

/**
 * Validates a POST /api/ai/ask-record body.
 * Returns { ok: true, question, patientId } or { ok: false, error }.
 */
export function validateAskRecordRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'A JSON request body is required.' };
  }

  const { question, patientId } = body;
  if (typeof question !== 'string' || !question.trim()) {
    return { ok: false, error: 'A question is required.' };
  }

  const trimmed = question.trim();
  if (trimmed.length > MAX_QUESTION_LENGTH) {
    return {
      ok: false,
      error: `The question is limited to ${MAX_QUESTION_LENGTH.toLocaleString('en-US')} characters.`,
    };
  }

  if (patientId !== undefined && patientId !== null && patientId !== '') {
    if (typeof patientId !== 'string' || patientId.length > 64) {
      return { ok: false, error: 'The selected patient is invalid.' };
    }
  }

  return { ok: true, question: trimmed, patientId: cleanString(patientId) || null };
}

/**
 * Turns raw Postgres rows into the record entries the selector and prompt use.
 * Accepts { labs, vitals, encounters, claims, appointments } arrays.
 * Nothing here reads or copies a patient name or patient ID.
 */
export function toRecordEntries(sources = {}) {
  const entries = [];
  const add = (entry) => {
    if (entry && entry.id && entry.date && entry.text) entries.push(entry);
  };

  for (const row of sources.labs || []) {
    const value = cleanString(row.value);
    const unit = cleanString(row.unit);
    add({
      type: 'lab',
      id: String(row.id),
      date: isoDay(row.collected_at),
      title: cleanString(row.analyte) || 'Lab result',
      text: joinSentences([
        `${cleanString(row.analyte) || 'Lab result'}: ${value}${unit ? ` ${unit}` : ''}`,
        `reference range ${cleanString(row.reference_range) || 'not provided'}`,
        `status ${cleanString(row.status) || 'not provided'}`,
        cleanString(row.action) ? `${cleanString(row.action)}.` : '',
      ]),
    });
  }

  for (const row of sources.vitals || []) {
    const readings = [];
    if (row.resting_hr !== null && row.resting_hr !== undefined) {
      readings.push(`resting heart rate ${row.resting_hr} bpm`);
    }
    if (row.hrv_ms !== null && row.hrv_ms !== undefined) readings.push(`HRV ${row.hrv_ms} ms`);
    if (row.readiness_score !== null && row.readiness_score !== undefined) {
      readings.push(`readiness score ${row.readiness_score}`);
    }
    add({
      type: 'vital',
      id: String(row.id),
      date: isoDay(row.recorded_at),
      title: 'Vitals',
      text: joinSentences([
        readings.length ? `Vitals: ${readings.join(', ')}.` : 'Vitals recorded.',
        cleanString(row.notes) ? `${cleanString(row.notes)}.` : '',
      ]),
    });
  }

  for (const row of sources.encounters || []) {
    add({
      type: 'encounter',
      id: String(row.id),
      date: isoDay(row.encounter_date),
      title: cleanString(row.title) || 'Clinical encounter',
      text: joinSentences([
        `Encounter: ${cleanString(row.title) || 'Clinical encounter'}.`,
        cleanString(row.provider) ? `Provider: ${cleanString(row.provider)}.` : '',
        cleanString(row.cpt) ? `CPT ${cleanString(row.cpt)}.` : '',
        cleanString(row.icd) ? `ICD-10 ${cleanString(row.icd)}.` : '',
        cleanString(row.soap_assessment) ? `Assessment: ${cleanString(row.soap_assessment)}.` : '',
        cleanString(row.soap_plan) ? `Plan: ${cleanString(row.soap_plan)}.` : '',
        cleanString(row.status) ? `Status: ${cleanString(row.status)}.` : '',
      ]),
    });
  }

  for (const row of sources.claims || []) {
    add({
      type: 'claim',
      id: String(row.id),
      date: isoDay(row.service_date),
      title: cleanString(row.title) || 'Insurance claim',
      text: joinSentences([
        `Claim ${cleanString(row.claim_number) || 'on file'}: ${cleanString(row.title) || 'Insurance claim'}.`,
        cleanString(row.status) ? `Status: ${cleanString(row.status)}.` : '',
        `Billed ${money(row.billed)}, insurance paid ${money(row.insurance_paid)}, copay ${money(row.copay)}.`,
        cleanString(row.cpt) ? `CPT ${cleanString(row.cpt)}.` : '',
        cleanString(row.icd) ? `ICD-10 ${cleanString(row.icd)}.` : '',
        cleanString(row.insurer) ? `Insurer: ${cleanString(row.insurer)}.` : '',
        cleanString(row.denial_reason) ? `Denial reason: ${cleanString(row.denial_reason)}.` : '',
      ]),
    });
  }

  for (const row of sources.appointments || []) {
    add({
      type: 'appointment',
      id: String(row.id),
      date: isoDay(row.starts_at),
      title: cleanString(row.reason) || 'Appointment',
      text: joinSentences([
        `Appointment with ${cleanString(row.provider) || 'the clinic'}.`,
        `Date: ${isoDay(row.starts_at)}.`,
        cleanString(row.mode) ? `Mode: ${cleanString(row.mode)}.` : '',
        cleanString(row.status) ? `Status: ${cleanString(row.status)}.` : '',
        cleanString(row.reason) ? `Reason: ${cleanString(row.reason)}.` : '',
      ]),
    });
  }

  return entries;
}

function hasPhrase(text, phrase) {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
}

/** Question words that are not stopwords and are long enough to match records. */
export function questionTokens(question) {
  return [
    ...new Set(
      String(question || '')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length >= 3 && !STOPWORDS.has(token))
    ),
  ];
}

function dateHint(question) {
  const text = ` ${String(question || '').toLowerCase()} `;
  const yearMatch = text.match(/\b(20\d{2})\b/);
  let month = null;
  for (const [name, number] of Object.entries(MONTHS)) {
    // "in October" / "October 2026" — not the auxiliary "may".
    const pattern = new RegExp(
      `(?:\\b(?:in|from|during|on|of|for)\\s+${name}\\b)|(?:\\b${name}\\s+\\d{4}\\b)`,
      'i'
    );
    if (pattern.test(text)) {
      month = number;
      break;
    }
  }
  return { year: yearMatch ? Number(yearMatch[1]) : null, month };
}

/**
 * Picks the records relevant to the question.
 *   - type words in the question narrow the record types
 *   - an explicit month or year narrows the dates
 *   - remaining words score each entry; with no score, recent entries are used
 *   - "next"/"upcoming" prefers future dates, otherwise newest first
 */
export function selectRelevantRecords(question, records, { maxRecords = MAX_RECORDS } = {}) {
  const list = Array.isArray(records) ? records.filter((record) => record && record.id) : [];
  if (list.length === 0) return [];

  const text = String(question || '').toLowerCase();
  const hintedTypes = ASK_RECORD_TYPES.filter((type) =>
    TYPE_KEYWORDS[type].some((phrase) => hasPhrase(text, phrase))
  );
  const { year, month } = dateHint(text);

  let candidates = list.filter(
    (record) => hintedTypes.length === 0 || hintedTypes.includes(record.type)
  );

  if (year || month) {
    candidates = candidates.filter((record) => {
      if (!record.date) return false;
      if (year && Number(record.date.slice(0, 4)) !== year) return false;
      if (month && Number(record.date.slice(5, 7)) !== month) return false;
      return true;
    });
    // An explicit date with no matching entry means the record cannot answer it.
    if (candidates.length === 0) return [];
  }

  const tokens = questionTokens(text);
  const wantsNext = /\b(next|upcoming|soonest)\b/i.test(text);
  const scored = candidates.map((record) => {
    const haystack = `${record.title || ''} ${record.text || ''}`.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 1;
    }
    return { record, score };
  });

  let selected = scored.filter((entry) => entry.score > 0).map((entry) => entry.record);
  if (selected.length === 0) selected = [...candidates];

  if (wantsNext) {
    // Future dates first, then the most recent past dates.
    const today = new Date().toISOString().slice(0, 10);
    selected.sort((a, b) => {
      const aFuture = a.date >= today ? 1 : 0;
      const bFuture = b.date >= today ? 1 : 0;
      if (aFuture !== bFuture) return bFuture - aFuture;
      return aFuture ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
    });
  } else {
    selected.sort((a, b) => b.date.localeCompare(a.date));
  }

  return selected.slice(0, maxRecords);
}

/** Model input: the question plus numbered record entries. No patient identifiers. */
export function buildAskRecordInput(question, records) {
  const lines = [
    'Question:',
    question,
    '',
    'Record entries (the only source of facts; no patient identifiers are included):',
  ];
  records.forEach((record, index) => {
    lines.push(
      `${index + 1}. [${record.type} · ${record.date}] ${record.title ? `${record.title} — ` : ''}${record.text}`
    );
  });
  return lines.join('\n');
}

/** Safe failure for model output problems; only the code is logged. */
export class AskRecordResponseError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AskRecordResponseError';
    this.code = code;
  }
}

function toSource(record) {
  return { type: record.type, date: record.date, id: String(record.id) };
}

/**
 * Parses the model's JSON text. Record numbers are mapped back to the entries
 * that were actually sent, so a model cannot cite a record that was not read.
 * Throws when the payload is unreadable or has no usable answer.
 */
export function parseAskRecordResponse(rawText, records = []) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new AskRecordResponseError(
      'empty_response',
      'The record assistant returned an empty response.'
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
    throw new AskRecordResponseError(
      'malformed_json',
      'The record assistant returned malformed JSON.'
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AskRecordResponseError(
      'non_object_response',
      'The record assistant did not return a JSON object.'
    );
  }

  const answer = typeof parsed.answer === 'string' ? parsed.answer.trim() : '';
  if (!answer) {
    throw new AskRecordResponseError(
      'missing_answer',
      'The record assistant did not return an answer.'
    );
  }

  if (answer.toLowerCase() === NOT_FOUND_ANSWER.toLowerCase()) {
    return { answer: NOT_FOUND_ANSWER, sources: [] };
  }

  const sources = [];
  const seen = new Set();
  for (const entry of Array.isArray(parsed.sources) ? parsed.sources : []) {
    const index = Number(entry?.record);
    if (!Number.isInteger(index) || index < 1 || index > records.length) continue;
    const record = records[index - 1];
    const key = `${record.type}:${record.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push(toSource(record));
  }

  // A grounded answer that forgot to cite anything still points at the records
  // that were read, so the Sources row is never misleadingly empty.
  if (sources.length === 0) {
    for (const record of records.slice(0, 8)) sources.push(toSource(record));
  }

  return { answer, sources };
}

/**
 * Express handler factory for POST /api/ai/ask-record.
 * Auth, role and rate-limit checks are mounted by the router before it.
 *
 * resolvePatientId(req, requestedId) must return the patient the caller may
 * read, or null when the request is not allowed. loadRecords(req, patientId)
 * returns the raw { labs, vitals, encounters, claims, appointments } rows.
 */
export function createAskRecordHandler({
  getAi,
  resolvePatientId,
  loadRecords,
  modelId = 'gemini-3.5-flash-lite',
  timeoutMs = ASK_RECORD_TIMEOUT_MS,
  logger = console,
} = {}) {
  return async function askRecordHandler(req, res) {
    const startedAt = Date.now();
    // Record answers are patient data; never cache them.
    res.setHeader('Cache-Control', 'no-store');

    const parsed = validateAskRecordRequest(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { question, patientId: requestedPatientId } = parsed;

    let patientId = null;
    try {
      patientId = await resolvePatientId(req, requestedPatientId);
    } catch {
      patientId = null;
    }
    if (!patientId) {
      const isPatient = req.session?.role === 'Patient';
      return res.status(isPatient ? 403 : 404).json({
        error: isPatient
          ? 'You can only ask about your own medical record.'
          : 'No patient record was found for this request.',
      });
    }

    let entries = [];
    try {
      entries = toRecordEntries(await loadRecords(req, patientId));
    } catch {
      const incidentId = randomUUID();
      logger.error(
        JSON.stringify({
          event: 'ask_record_error',
          incidentId,
          questionLength: question.length,
          userRole: req.session?.role || null,
          modelId,
          latencyMs: Date.now() - startedAt,
          errorCode: 'record_load_failed',
        })
      );
      return res.status(503).json({
        error: `The record assistant is temporarily unavailable. Reference: ${incidentId}`,
      });
    }

    const selected = selectRelevantRecords(question, entries);
    const types = [...new Set(selected.map((record) => record.type))];

    const logMeta = (extra = {}) =>
      logger.log(
        JSON.stringify({
          event: 'ask_record_request',
          questionLength: question.length,
          userRole: req.session?.role || null,
          recordCount: entries.length,
          selectedCount: selected.length,
          recordTypes: types,
          model: null,
          latencyMs: Date.now() - startedAt,
          ...extra,
        })
      );

    // Nothing relevant on file: answer in server code, no model call.
    if (selected.length === 0) {
      logMeta({ failed: false, model: null });
      return res.json({
        answer: NOT_FOUND_ANSWER,
        sources: [],
        label: ASK_RECORD_LABEL,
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
          'The record assistant is not configured on this server yet. Add GEMINI_API_KEY to the server environment and try again.',
      });
    }

    const controller = new AbortController();
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error(`Ask-record request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      // 503 UNAVAILABLE is retried three times total; every other error fails fast.
      const callPromise = withGeminiRetry(
        () =>
          ai.models.generateContent({
            model: modelId,
            contents: { parts: [{ text: buildAskRecordInput(question, selected) }] },
            config: {
              systemInstruction: SYSTEM_INSTRUCTION_ASK_RECORD,
              responseMimeType: 'application/json',
              responseSchema: ASK_RECORD_RESPONSE_SCHEMA,
              temperature: 0.2,
              abortSignal: controller.signal,
              // Fail fast instead of retrying silently behind the UI spinner.
              httpOptions: { retryOptions: { attempts: 1 } },
            },
          }),
        { signal: controller.signal, label: 'ask-record', logger }
      );

      const response = await Promise.race([callPromise, timeoutPromise]);
      const latencyMs = Date.now() - startedAt;
      const result = parseAskRecordResponse(response?.text ?? '', selected);

      logMeta({ failed: false, model: modelId });

      return res.json({
        answer: result.answer,
        sources: result.sources,
        label: ASK_RECORD_LABEL,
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

      // No raw provider or parse messages: they could echo the question or record.
      logger.error(
        JSON.stringify({
          event: 'ask_record_error',
          incidentId,
          questionLength: question.length,
          userRole: req.session?.role || null,
          recordCount: entries.length,
          selectedCount: selected.length,
          recordTypes: types,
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
          : `The record assistant is temporarily unavailable. Reference: ${incidentId}`,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };
}
