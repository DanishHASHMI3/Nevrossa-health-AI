import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validatePatientSummaryRequest,
  buildPatientSummaryInput,
  parsePatientSummaryResponse,
  createPatientSummaryHandler,
  MAX_SOAP_LENGTH,
  PATIENT_SUMMARY_LANGUAGES,
  PATIENT_SUMMARY_LABEL,
} from '../server/patientSummary.js';
import { requireRole } from '../server/auth.js';
import {
  canShareSummary,
  buildSummaryText,
  buildPrintableSummaryHtml,
  summaryLanguageMeta,
} from '../src/lib/patientSummary.js';

function fakeReq(body, role) {
  return {
    body: body || {},
    session: role
      ? { sub: 'u-1', role, email: 'doctor@demo.demo', name: 'Doctor' }
      : undefined,
    ip: '127.0.0.1',
  };
}

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    _json: null,
    setHeader(key, value) {
      this.headers[key] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this._json = data;
      return this;
    },
  };
}

function fakeAi(payload, { calls, usage } = {}) {
  return {
    models: {
      generateContent: async (args) => {
        calls?.push(args);
        return {
          text: typeof payload === 'string' ? payload : JSON.stringify(payload),
          usageMetadata: usage || { promptTokenCount: 210, candidatesTokenCount: 90 },
        };
      },
    },
  };
}

function fakeLogger() {
  const entries = { log: [], error: [] };
  return {
    entries,
    logger: {
      log: (line) => entries.log.push(String(line)),
      error: (line) => entries.error.push(String(line)),
    },
  };
}

const SOAP_NOTE = [
  'Subjective: 2-week history of sharp right lateral knee pain during downhill running past 35 minutes. Denies trauma or locking.',
  'Objective: Right knee Ober test positive, tenderness over the lateral femoral epicondyle. Full ROM.',
  'Assessment: Consider right iliotibial band friction syndrome.',
  'Plan: Zone 2 aerobic volume, gluteus medius strengthening, return in 3 weeks.',
].join('\n\n');

const VALID_BODY = { note: SOAP_NOTE, language: 'en' };

const VALID_SUMMARY = {
  summary: [
    'What we found: your right knee hurt on the outside during long downhills. The exam showed tightness there, and your knee moved normally.',
    'Your plan: keep runs easy and flat for now, do the hip-strengthening exercises your doctor showed you, and come back in 3 weeks.',
    'What to watch for: ask your doctor what to do if the pain gets worse or your knee swells.',
  ].join('\n\n'),
  whenToSeekUrgentHelp:
    'If you cannot put weight on the knee, or you have chest pain or trouble breathing, contact a doctor or local emergency services right away.',
};

async function runHandler(body, { role = 'Doctor', ai = null, timeoutMs } = {}) {
  const req = fakeReq(body, role);
  const res = fakeRes();
  const { entries, logger } = fakeLogger();
  const handler = createPatientSummaryHandler({
    getAi: () => ai,
    modelId: 'gemini-3.5-flash-lite',
    timeoutMs,
    logger,
  });
  await handler(req, res);
  return { res, entries };
}

function runRole(role) {
  const req = role ? { session: { role } } : {};
  const res = fakeRes();
  let nextCalled = false;
  requireRole('Doctor', 'Admin')(req, res, () => {
    nextCalled = true;
  });
  return { res, nextCalled };
}

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

test('rejects a missing or non-object body', () => {
  for (const body of [null, undefined, 'note', 7, [], [SOAP_NOTE]]) {
    const result = validatePatientSummaryRequest(body);
    assert.equal(result.ok, false, JSON.stringify(body));
    assert.equal(result.error, 'A JSON request body is required.');
  }
});

test('rejects a missing, non-string or blank SOAP note', () => {
  for (const note of [undefined, null, '', '   \n\t ', 7, {}, []]) {
    const result = validatePatientSummaryRequest({ note, language: 'en' });
    assert.equal(result.ok, false, JSON.stringify(note));
    assert.match(result.error, /SOAP note text is required/);
  }
});

test('rejects a note above 4000 characters but accepts exactly 4000', () => {
  const tooLong = validatePatientSummaryRequest({
    note: 'a'.repeat(MAX_SOAP_LENGTH + 1),
    language: 'en',
  });
  assert.equal(tooLong.ok, false);
  assert.match(tooLong.error, /limited to 4,000 characters/);

  const atLimit = validatePatientSummaryRequest({
    note: 'a'.repeat(MAX_SOAP_LENGTH),
    language: 'en',
  });
  assert.equal(atLimit.ok, true);
  assert.equal(atLimit.note.length, MAX_SOAP_LENGTH);
});

test('trims the note and accepts all four languages', () => {
  for (const language of PATIENT_SUMMARY_LANGUAGES) {
    const result = validatePatientSummaryRequest({ note: `  ${SOAP_NOTE}  `, language });
    assert.equal(result.ok, true, language);
    assert.equal(result.note, SOAP_NOTE);
    assert.equal(result.language, language);
  }
});

test('rejects an unsupported language', () => {
  for (const language of ['hi', 'auto', 'fr', '', null]) {
    const result = validatePatientSummaryRequest({ note: SOAP_NOTE, language });
    assert.equal(result.ok, false, String(language));
    assert.match(result.error, /supported summary language/);
  }
});

test('builds model input from the note only', () => {
  const input = buildPatientSummaryInput(SOAP_NOTE);
  assert.match(input, /Clinician's SOAP note/);
  assert.ok(input.includes('gluteus medius strengthening'));
});

// ---------------------------------------------------------------------------
// Role checks
// ---------------------------------------------------------------------------

test('allows doctors and admins only', () => {
  for (const role of ['Doctor', 'Admin']) {
    const { nextCalled, res } = runRole(role);
    assert.equal(nextCalled, true, role);
    assert.equal(res.statusCode, 200);
  }
  for (const role of ['Patient', 'Billing Staff', 'Practice Admin']) {
    const { nextCalled, res } = runRole(role);
    assert.equal(nextCalled, false, role);
    assert.equal(res.statusCode, 403, role);
  }
  const anonymous = runRole(null);
  assert.equal(anonymous.nextCalled, false);
  assert.equal(anonymous.res.statusCode, 401);
});

test('patient role is rejected at the handler level by the route gate', () => {
  // The model must never be called for a patient; the route mounts requireRole.
  const { nextCalled, res } = runRole('Patient');
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});

// ---------------------------------------------------------------------------
// Reviewed-before-sharing rule
// ---------------------------------------------------------------------------

test('nothing can be shared until the draft is reviewed', () => {
  assert.equal(canShareSummary(false, 'A summary.'), false);
  assert.equal(canShareSummary(true, 'A summary.'), true);
});

test('an empty draft is not shareable even when marked reviewed', () => {
  assert.equal(canShareSummary(true, ''), false);
  assert.equal(canShareSummary(true, '   \n  '), false);
  assert.equal(canShareSummary(true, null), false);
  assert.equal(canShareSummary(true, undefined), false);
  assert.equal(canShareSummary('false', 'A summary.'), false);
});

test('shareable text includes the urgent-help line', () => {
  const text = buildSummaryText(VALID_SUMMARY);
  assert.ok(text.startsWith(VALID_SUMMARY.summary));
  assert.match(text, /When to seek urgent help: If you cannot put weight/);

  const missingUrgent = buildSummaryText({ summary: 'Only a summary.' });
  assert.equal(missingUrgent, 'Only a summary.');
});

test('printed draft carries the review label and escapes markup', () => {
  const html = buildPrintableSummaryHtml({
    summary: 'Pain in the <right> knee & hip.',
    whenToSeekUrgentHelp: 'Call if worse.',
    language: 'en',
  });
  assert.match(html, /AI draft for the patient\. The doctor must review before sharing\./);
  assert.match(html, /&lt;right&gt; knee &amp; hip/);
  assert.ok(!html.includes('<right>'));
});

test('Urdu drafts render right to left', () => {
  assert.equal(summaryLanguageMeta('ur').dir, 'rtl');
  assert.equal(summaryLanguageMeta('ur').speech, 'ur-PK');
  assert.match(
    buildPrintableSummaryHtml({ summary: 'خلاصہ', whenToSeekUrgentHelp: 'مدد', language: 'ur' }),
    /<html lang="ur" dir="rtl">/
  );
  for (const code of ['en', 'pa', 'de']) {
    assert.equal(summaryLanguageMeta(code).dir, 'ltr', code);
  }
});

// ---------------------------------------------------------------------------
// Parsing model output
// ---------------------------------------------------------------------------

test('parses a valid summary', () => {
  const parsed = parsePatientSummaryResponse(JSON.stringify(VALID_SUMMARY));
  assert.equal(parsed.summary, VALID_SUMMARY.summary);
  assert.equal(parsed.whenToSeekUrgentHelp, VALID_SUMMARY.whenToSeekUrgentHelp);
});

test('tolerates markdown code fences around the JSON', () => {
  const parsed = parsePatientSummaryResponse(
    '```json\n' + JSON.stringify(VALID_SUMMARY) + '\n```'
  );
  assert.equal(parsed.summary, VALID_SUMMARY.summary);
});

test('trims field whitespace', () => {
  const parsed = parsePatientSummaryResponse(
    JSON.stringify({ summary: '  Summary.  ', whenToSeekUrgentHelp: '  Get help.  ' })
  );
  assert.equal(parsed.summary, 'Summary.');
  assert.equal(parsed.whenToSeekUrgentHelp, 'Get help.');
});

test('rejects empty, malformed and non-object output', () => {
  for (const raw of ['', '   ', '{broken', 'A summary.', '[]', 'null', '7']) {
    assert.throws(() => parsePatientSummaryResponse(raw), /patient summary model|summary/i, JSON.stringify(raw));
  }
});

test('rejects output missing either required field', () => {
  assert.throws(
    () => parsePatientSummaryResponse(JSON.stringify({ whenToSeekUrgentHelp: 'Call.' })),
    /did not return a summary/
  );
  assert.throws(
    () => parsePatientSummaryResponse(JSON.stringify({ summary: 'A summary.' })),
    /urgent-help line/
  );
  assert.throws(
    () => parsePatientSummaryResponse(JSON.stringify({ summary: '   ', whenToSeekUrgentHelp: 'Call.' })),
    /did not return a summary/
  );
});

// ---------------------------------------------------------------------------
// Handler behaviour
// ---------------------------------------------------------------------------

test('returns the draft, label and metadata without logging the note', async () => {
  const calls = [];
  const { res, entries } = await runHandler(VALID_BODY, {
    ai: fakeAi(VALID_SUMMARY, { calls }),
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res._json.label, PATIENT_SUMMARY_LABEL);
  assert.equal('AI draft for the patient. The doctor must review before sharing.' === res._json.label, true);
  assert.equal(res._json.reviewed, false);
  assert.equal(res._json.language, 'en');
  assert.equal(res._json.meta.modelId, 'gemini-3.5-flash-lite');
  assert.equal(res.headers['Cache-Control'], 'no-store');

  const prompt = calls[0].contents.parts[0].text;
  assert.ok(prompt.includes('gluteus medius strengthening'));

  assert.equal(entries.error.length, 0);
  assert.equal(entries.log.length, 1);
  assert.match(entries.log[0], /"event":"patient_summary_request"/);
  assert.ok(!entries.log[0].includes('gluteus medius'));
  assert.ok(!entries.log[0].includes(VALID_SUMMARY.summary));
  assert.ok(!entries.log[0].includes('doctor@demo.demo'));
});

test('passes Urdu to the model as an instruction', async () => {
  const calls = [];
  await runHandler({ ...VALID_BODY, language: 'ur' }, { ai: fakeAi(VALID_SUMMARY, { calls }) });
  assert.match(calls[0].config.systemInstruction, /Urdu/);
});

test('returns 400 for invalid input before calling the model', async () => {
  for (const body of [{ note: '' }, { note: SOAP_NOTE, language: 'fr' }, { note: 'a'.repeat(4001) }]) {
    const calls = [];
    const { res } = await runHandler(body, { ai: fakeAi(VALID_SUMMARY, { calls }) });
    assert.equal(res.statusCode, 400);
    assert.equal(calls.length, 0);
  }
});

test('returns 503 when the Gemini client is not configured', async () => {
  const { res } = await runHandler(VALID_BODY, { ai: null });
  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /not configured/);
});

test('returns 503 with a safe code for malformed model output', async () => {
  const { res, entries } = await runHandler(VALID_BODY, { ai: fakeAi('{broken json') });
  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /temporarily unavailable/);
  assert.ok(!res._json.error.includes('broken json'));
  assert.equal(entries.error.length, 1);
  assert.match(entries.error[0], /"errorCode":"malformed_json"/);
  assert.match(entries.error[0], /"noteLength":\d+/);
});

test('returns 503 when the model omits the summary or the urgent line', async () => {
  const noSummary = await runHandler(VALID_BODY, {
    ai: fakeAi({ whenToSeekUrgentHelp: 'Call a doctor.' }),
  });
  assert.equal(noSummary.res.statusCode, 503);
  assert.match(noSummary.entries.error[0], /"errorCode":"missing_summary"/);

  const noUrgent = await runHandler(VALID_BODY, { ai: fakeAi({ summary: 'A summary.' }) });
  assert.equal(noUrgent.res.statusCode, 503);
  assert.match(noUrgent.entries.error[0], /"errorCode":"missing_urgent_help"/);
});

test('never logs raw provider error text', async () => {
  const ai = {
    models: {
      generateContent: async () => {
        throw new Error('Upstream echoed the note and the patient name Alex Morgan');
      },
    },
  };

  const { res, entries } = await runHandler(VALID_BODY, { ai });
  assert.equal(res.statusCode, 503);
  assert.ok(!entries.error[0].includes('Upstream echoed'));
  assert.ok(!entries.error[0].includes('Alex Morgan'));
});

test('times out with a 503 when the model never answers', async () => {
  const ai = {
    models: {
      generateContent: () =>
        new Promise((resolve) => {
          setTimeout(() => resolve({ text: JSON.stringify(VALID_SUMMARY) }), 100);
        }),
    },
  };

  const { res, entries } = await runHandler(VALID_BODY, { ai, timeoutMs: 5 });
  assert.equal(res.statusCode, 503);
  assert.match(entries.error[0], /"timedOut":true/);
  assert.match(entries.error[0], /"errorCode":"timeout"/);
});
