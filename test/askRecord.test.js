import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateAskRecordRequest,
  toRecordEntries,
  selectRelevantRecords,
  buildAskRecordInput,
  parseAskRecordResponse,
  createAskRecordHandler,
  MAX_QUESTION_LENGTH,
  NOT_FOUND_ANSWER,
  ASK_RECORD_LABEL,
} from '../server/askRecord.js';
import { SYSTEM_INSTRUCTION_ASK_RECORD } from '../server/prompt.js';

const RAW_RECORDS = {
  labs: [
    {
      id: 'lab-1',
      analyte: 'Hemoglobin A1c',
      value: '5.2',
      unit: '%',
      reference_range: '< 5.7',
      status: 'Optimal',
      action: 'Low insulin resistance',
      collected_at: '2026-10-15',
    },
    {
      id: 'lab-2',
      analyte: '25-OH Vitamin D',
      value: '32',
      unit: 'ng/mL',
      reference_range: '30 - 100',
      status: 'Borderline',
      action: 'Initiate 2,000 IU D3 daily with dietary fat',
      collected_at: '2026-03-02',
    },
  ],
  vitals: [
    {
      id: 'vital-1',
      resting_hr: 54,
      hrv_ms: 48,
      readiness_score: 87,
      recorded_at: '2026-10-20T07:00:00Z',
      notes: 'Demo wearable sync.',
    },
  ],
  encounters: [
    {
      id: 'enc-1',
      title: 'Office Visit · Sports Medicine',
      provider: 'Dr. Sarah Chen, MD',
      encounter_date: '2026-10-15',
      cpt: '99214',
      icd: 'M76.31',
      soap_assessment: 'Possible iliotibial band friction syndrome.',
      soap_plan: 'Gluteus medius strengthening.',
      status: 'Signed & Completed',
    },
  ],
  claims: [
    {
      id: 'claim-1',
      claim_number: 'CLM-284716',
      title: 'MRI Right Knee · CPT 73721',
      service_date: '2026-10-02',
      billed: 850,
      insurance_paid: 0,
      copay: 0,
      status: 'Denied',
      cpt: '73721',
      icd: 'M76.31',
      insurer: 'BlueCross BlueShield',
      denial_reason: 'Prior authorization required. No approved prior authorization was on file.',
    },
  ],
  appointments: [
    {
      id: 'appt-1',
      provider: 'Dr. Sarah Chen, MD',
      starts_at: '2026-12-08T15:00:00Z',
      mode: 'telehealth',
      status: 'Scheduled',
      reason: 'HRV follow-up',
    },
    {
      id: 'appt-2',
      provider: 'Dr. Priya Raman, MD',
      starts_at: '2026-09-04T10:00:00Z',
      mode: 'in-person',
      status: 'Completed',
      reason: 'Annual physical',
    },
  ],
};

function fakeReq(body, role) {
  return {
    body: body || {},
    session: role ? { sub: 'u-1', role } : undefined,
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

function fakeAi(payload, { calls } = {}) {
  return {
    models: {
      generateContent: async (args) => {
        calls?.push(args);
        return {
          text: typeof payload === 'string' ? payload : JSON.stringify(payload),
          usageMetadata: { promptTokenCount: 320, candidatesTokenCount: 70 },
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

/**
 * Mirrors the resolver contract: the data layer returns the caller's own patient
 * for a patient, and rejects any other patient id.
 */
async function resolvePatient(req, requestedId) {
  if (req.session?.role === 'Patient') {
    return requestedId ? null : 'patient-self';
  }
  return requestedId || 'primary-patient';
}

async function runHandler({
  body,
  role = 'Patient',
  ai,
  records = RAW_RECORDS,
  resolver = resolvePatient,
} = {}) {
  const req = fakeReq(body, role);
  const res = fakeRes();
  const { entries, logger } = fakeLogger();
  const handler = createAskRecordHandler({
    getAi: () => ai,
    resolvePatientId: resolver,
    loadRecords: async () => records,
    modelId: 'gemini-3.5-flash-lite',
    logger,
  });
  await handler(req, res);
  return { res, entries };
}

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

test('rejects a missing body and a blank question', () => {
  for (const body of [null, undefined, 'question', 7, [], {}]) {
    const result = validateAskRecordRequest(body);
    assert.equal(result.ok, false, JSON.stringify(body));
    assert.match(result.error, /question is required|JSON request body/);
  }
  for (const question of ['', '   ', '\n\t', null, 7]) {
    const result = validateAskRecordRequest({ question });
    assert.equal(result.ok, false, String(question));
    assert.match(result.error, /question is required/);
  }
});

test('rejects a question over 500 characters and accepts exactly 500', () => {
  const tooLong = validateAskRecordRequest({ question: 'a'.repeat(MAX_QUESTION_LENGTH + 1) });
  assert.equal(tooLong.ok, false);
  assert.match(tooLong.error, /limited to 500 characters/);

  const atLimit = validateAskRecordRequest({ question: 'a'.repeat(MAX_QUESTION_LENGTH) });
  assert.equal(atLimit.ok, true);
  assert.equal(atLimit.question.length, MAX_QUESTION_LENGTH);
});

test('trims the question and normalizes an absent patient id', () => {
  const result = validateAskRecordRequest({ question: '  What were my labs?  ', patientId: '  ' });
  assert.equal(result.ok, true);
  assert.equal(result.question, 'What were my labs?');
  assert.equal(result.patientId, null);
});

test('rejects a patient id that is not a short string', () => {
  for (const patientId of [7, {}, [], 'x'.repeat(65)]) {
    const result = validateAskRecordRequest({ question: 'Labs?', patientId });
    assert.equal(result.ok, false, JSON.stringify(patientId));
    assert.match(result.error, /selected patient is invalid/);
  }
});

// ---------------------------------------------------------------------------
// Record selection
// ---------------------------------------------------------------------------

test('record entries are readable text and carry no patient name or patient id', () => {
  const entries = toRecordEntries(RAW_RECORDS);
  assert.equal(entries.length, 7);
  const lab = entries.find((entry) => entry.id === 'lab-1');
  assert.equal(lab.type, 'lab');
  assert.equal(lab.date, '2026-10-15');
  assert.match(lab.text, /Hemoglobin A1c: 5\.2 %/);
  assert.match(lab.text, /reference range < 5\.7/);

  const claim = entries.find((entry) => entry.id === 'claim-1');
  assert.match(claim.text, /Status: Denied/);
  assert.match(claim.text, /Prior authorization required/);

  const serialized = JSON.stringify(entries);
  assert.ok(!serialized.includes('Alex Morgan'));
  assert.ok(!serialized.includes('alex.morgan'));
});

test('a lab question selects only lab records', () => {
  const entries = toRecordEntries(RAW_RECORDS);
  const selected = selectRelevantRecords('What were my last lab results?', entries);
  assert.equal(selected.length, 2);
  assert.ok(selected.every((record) => record.type === 'lab'));
  // Newest first.
  assert.equal(selected[0].date, '2026-10-15');
});

test('a claim question selects the claim', () => {
  const entries = toRecordEntries(RAW_RECORDS);
  const selected = selectRelevantRecords('Why was my MRI claim denied?', entries);
  assert.deepEqual(
    selected.map((record) => record.id),
    ['claim-1']
  );
});

test('an appointment question prefers the upcoming appointment', () => {
  const entries = toRecordEntries(RAW_RECORDS);
  const selected = selectRelevantRecords('When is my next appointment?', entries);
  assert.equal(selected[0].type, 'appointment');
  assert.equal(selected[0].id, 'appt-1');
});

test('a month or year narrows the records by date', () => {
  const entries = toRecordEntries(RAW_RECORDS);
  const march = selectRelevantRecords('What were my labs in March?', entries);
  assert.deepEqual(
    march.map((record) => record.id),
    ['lab-2']
  );

  const noMatch = selectRelevantRecords('What were my labs in March 2024?', entries);
  assert.deepEqual(noMatch, []);
});

test('no records on file selects nothing', () => {
  assert.deepEqual(selectRelevantRecords('What were my last lab results?', []), []);
});

test('the prompt numbers the records and includes no record id', () => {
  const entries = toRecordEntries(RAW_RECORDS);
  const selected = selectRelevantRecords('What were my last lab results?', entries);
  const input = buildAskRecordInput('What were my last lab results?', selected);
  assert.match(input, /^Question:\nWhat were my last lab results\?/);
  assert.match(input, /1\. \[lab · 2026-10-15\]/);
  assert.ok(!input.includes('lab-1'));
});

// ---------------------------------------------------------------------------
// Role check: a patient cannot read another patient
// ---------------------------------------------------------------------------

test('a patient asking about another patient is rejected before any record or model call', async () => {
  const calls = [];
  const { res, entries } = await runHandler({
    body: { question: 'What were my last lab results?', patientId: 'other-patient' },
    role: 'Patient',
    ai: fakeAi({ answer: 'x', sources: [] }, { calls }),
  });

  assert.equal(res.statusCode, 403);
  assert.match(res._json.error, /only ask about your own medical record/);
  assert.equal(calls.length, 0);
  assert.equal(entries.log.length, 0);
});

test('staff may ask about a selected patient record', async () => {
  const calls = [];
  const { res } = await runHandler({
    body: { question: 'What were my last lab results?', patientId: 'other-patient' },
    role: 'Doctor',
    ai: fakeAi({ answer: 'Your A1c was 5.2 %.', sources: [{ record: 1 }] }, { calls }),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(calls.length, 1);
});

// ---------------------------------------------------------------------------
// Not-found answer
// ---------------------------------------------------------------------------

test('answers "I could not find that in the record" without a model call when nothing matches', async () => {
  const calls = [];
  const { res } = await runHandler({
    body: { question: 'Why was my MRI claim denied?' },
    records: { labs: RAW_RECORDS.labs, vitals: [], encounters: [], claims: [], appointments: [] },
    ai: fakeAi({ answer: 'Denied.', sources: [] }, { calls }),
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res._json.answer, NOT_FOUND_ANSWER);
  assert.deepEqual(res._json.sources, []);
  assert.equal(res._json.label, ASK_RECORD_LABEL);
  assert.equal(res._json.meta.modelId, null);
  assert.equal(calls.length, 0);
});

test('keeps the model not-found answer and drops any cited sources', () => {
  const entries = toRecordEntries(RAW_RECORDS);
  const selected = selectRelevantRecords('What were my labs?', entries);
  const parsed = parseAskRecordResponse(
    JSON.stringify({ answer: NOT_FOUND_ANSWER, sources: [{ record: 1 }] }),
    selected
  );
  assert.equal(parsed.answer, NOT_FOUND_ANSWER);
  assert.deepEqual(parsed.sources, []);
});

test('the system prompt forbids invention, diagnosis and medicine advice', () => {
  assert.match(SYSTEM_INSTRUCTION_ASK_RECORD, /Answer ONLY from the record entries/);
  assert.match(SYSTEM_INSTRUCTION_ASK_RECORD, /I could not find that in the record/);
  assert.match(SYSTEM_INSTRUCTION_ASK_RECORD, /Never diagnose/);
  assert.match(SYSTEM_INSTRUCTION_ASK_RECORD, /never advise on medicines/);
  assert.match(SYSTEM_INSTRUCTION_ASK_RECORD, /language of the question/);
});

// ---------------------------------------------------------------------------
// Parsing model output
// ---------------------------------------------------------------------------

test('parses an answer with record numbers mapped to real source ids', () => {
  const entries = toRecordEntries(RAW_RECORDS);
  const selected = selectRelevantRecords('What were my last lab results?', entries);
  const parsed = parseAskRecordResponse(
    JSON.stringify({
      answer: 'Your last A1c was 5.2 % on 2026-10-15.',
      sources: [{ record: 1 }, { record: 99 }, { record: 1 }],
    }),
    selected
  );

  assert.equal(parsed.answer, 'Your last A1c was 5.2 % on 2026-10-15.');
  assert.deepEqual(parsed.sources, [{ type: 'lab', date: '2026-10-15', id: 'lab-1' }]);
});

test('a grounded answer without citations still points at the records read', () => {
  const entries = toRecordEntries(RAW_RECORDS);
  const selected = selectRelevantRecords('What were my last lab results?', entries);
  const parsed = parseAskRecordResponse(
    JSON.stringify({ answer: 'Your A1c was 5.2 %.', sources: [] }),
    selected
  );
  assert.equal(parsed.sources.length, selected.length);
  assert.ok(parsed.sources.every((source) => source.type === 'lab'));
});

test('rejects empty, malformed and non-object output', () => {
  for (const raw of ['', '   ', '{broken', 'An answer.', '[]', 'null', '7']) {
    assert.throws(
      () => parseAskRecordResponse(raw, []),
      /record assistant|answer/i,
      JSON.stringify(raw)
    );
  }
});

test('rejects output with a missing or blank answer', () => {
  for (const raw of [JSON.stringify({}), JSON.stringify({ answer: '   ' }), JSON.stringify({ answer: 7 })]) {
    assert.throws(() => parseAskRecordResponse(raw, []), /did not return an answer/);
  }
});

// ---------------------------------------------------------------------------
// Handler behaviour
// ---------------------------------------------------------------------------

test('returns the answer, sources, label and metadata without logging the question', async () => {
  const calls = [];
  const question = 'What were my last lab results?';
  const { res, entries } = await runHandler({
    body: { question },
    ai: fakeAi(
      {
        answer: 'Your last A1c was 5.2 % on 2026-10-15.',
        sources: [{ record: 1 }],
      },
      { calls }
    ),
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res._json.answer, 'Your last A1c was 5.2 % on 2026-10-15.');
  assert.deepEqual(res._json.sources, [{ type: 'lab', date: '2026-10-15', id: 'lab-1' }]);
  assert.equal(res._json.label, ASK_RECORD_LABEL);
  assert.equal(res.headers['Cache-Control'], 'no-store');

  // Only the numbered entries reach the model, never patient identifiers.
  const prompt = calls[0].contents.parts[0].text;
  assert.match(prompt, /Hemoglobin A1c/);
  assert.ok(!prompt.includes('lab-1'));
  assert.ok(!prompt.includes('Alex Morgan'));

  assert.equal(entries.error.length, 0);
  assert.equal(entries.log.length, 1);
  assert.match(entries.log[0], /"event":"ask_record_request"/);
  assert.ok(!entries.log[0].includes(question));
  assert.match(entries.log[0], /"selectedCount":\d+/);
});

test('returns 400 for invalid input before any record or model call', async () => {
  const calls = [];
  for (const body of [{ question: '' }, { question: 'a'.repeat(501) }]) {
    const { res } = await runHandler({
      body,
      ai: fakeAi({ answer: 'x', sources: [] }, { calls }),
    });
    assert.equal(res.statusCode, 400);
  }
  assert.equal(calls.length, 0);
});

test('returns 503 when the Gemini client is not configured', async () => {
  const { res } = await runHandler({
    body: { question: 'What were my last lab results?' },
    ai: null,
  });
  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /not configured/);
});

test('returns 503 with a safe code for malformed model output', async () => {
  const { res, entries } = await runHandler({
    body: { question: 'What were my last lab results?' },
    ai: fakeAi('{broken json'),
  });
  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /temporarily unavailable/);
  assert.ok(!res._json.error.includes('broken json'));
  assert.equal(entries.error.length, 1);
  assert.match(entries.error[0], /"errorCode":"malformed_json"/);
  assert.ok(!entries.error[0].includes('Hemoglobin'));
});

test('returns 503 when the model output has no answer', async () => {
  const { res, entries } = await runHandler({
    body: { question: 'What were my last lab results?' },
    ai: fakeAi({ sources: [] }),
  });
  assert.equal(res.statusCode, 503);
  assert.match(entries.error[0], /"errorCode":"missing_answer"/);
});

test('never logs raw provider error text or record values', async () => {
  const ai = {
    models: {
      generateContent: async () => {
        throw new Error('Upstream echoed Hemoglobin A1c 5.2 % and Alex Morgan');
      },
    },
  };

  const { res, entries } = await runHandler({
    body: { question: 'What were my last lab results?' },
    ai,
  });
  assert.equal(res.statusCode, 503);
  assert.ok(!entries.error[0].includes('Hemoglobin'));
  assert.ok(!entries.error[0].includes('Alex Morgan'));
});

test('times out with a 503 when the model never answers', async () => {
  const ai = {
    models: {
      generateContent: () =>
        new Promise((resolve) => {
          setTimeout(() => resolve({ text: '{"answer":"late","sources":[]}' }), 100);
        }),
    },
  };

  const req = fakeReq({ question: 'What were my last lab results?' }, 'Patient');
  const res = fakeRes();
  const { entries, logger } = fakeLogger();
  const handler = createAskRecordHandler({
    getAi: () => ai,
    resolvePatientId: resolvePatient,
    loadRecords: async () => RAW_RECORDS,
    timeoutMs: 5,
    logger,
  });
  await handler(req, res);

  assert.equal(res.statusCode, 503);
  assert.match(entries.error[0], /"timedOut":true/);
  assert.match(entries.error[0], /"errorCode":"timeout"/);
});
