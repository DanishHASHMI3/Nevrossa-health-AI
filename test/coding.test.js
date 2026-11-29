import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_NOTE_LENGTH,
  validateCodingRequest,
  parseCodingResponse,
  createCodingHandler,
} from '../server/coding.js';
import {
  UNVERIFIED_CODE_NOTE,
  lookupCodingReference,
  verifyCodeSuggestion,
} from '../server/codingReference.js';
import { requireRole } from '../server/auth.js';

/** Minimal Express-request shape. */
function fakeReq(body, role) {
  return {
    body: body || {},
    session: role
      ? { sub: 'u-1', role, email: 'd@demo.demo', name: 'D', roleBadge: 'Demo' }
      : undefined,
    ip: '127.0.0.1',
  };
}

/** Minimal Express-response double. */
function fakeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    _json: null,
    setHeader(key, value) {
      res.headers[key] = value;
    },
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(data) {
      res._json = data;
      return res;
    },
  };
  return res;
}

/** Fake Gemini client. `payload` may be an object or an already-serialized string. */
function fakeAi(payload, usage) {
  return {
    models: {
      generateContent: async () => ({
        text: typeof payload === 'string' ? payload : JSON.stringify(payload),
        usageMetadata: usage || { promptTokenCount: 120, candidatesTokenCount: 80 },
      }),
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

async function runHandler(body, { role = 'Doctor', ai = null, timeoutMs } = {}) {
  const req = fakeReq(body, role);
  const res = fakeRes();
  const { entries, logger } = fakeLogger();
  const handler = createCodingHandler({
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
  requireRole('Doctor', 'Billing Staff', 'Admin')(req, res, () => {
    nextCalled = true;
  });
  return { res, nextCalled };
}

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

test('rejects a missing or non-object request body', () => {
  for (const body of [null, undefined, 'note', 7, [], ['Assessment: x']]) {
    const result = validateCodingRequest(body);
    assert.equal(result.ok, false, JSON.stringify(body));
    assert.equal(result.error, 'A JSON request body is required.');
  }
});

test('rejects a missing, empty or non-string note', () => {
  for (const note of [undefined, null, '', '   ', 7, {}, []]) {
    const result = validateCodingRequest({ note });
    assert.equal(result.ok, false, JSON.stringify(note));
    assert.equal(result.error, 'Note text is required for coding suggestions.');
  }
});

test('rejects note text over the 4,000 character limit', () => {
  const result = validateCodingRequest({ note: 'a'.repeat(MAX_NOTE_LENGTH + 1) });
  assert.equal(result.ok, false);
  assert.match(result.error, /4,000/);
});

test('accepts note text at exactly the 4,000 character limit', () => {
  const result = validateCodingRequest({ note: 'a'.repeat(MAX_NOTE_LENGTH) });
  assert.equal(result.ok, true);
  assert.equal(result.note.length, MAX_NOTE_LENGTH);
});

test('trims surrounding whitespace from the note', () => {
  const result = validateCodingRequest({ note: '  Assessment: possible strain  ' });
  assert.equal(result.ok, true);
  assert.equal(result.note, 'Assessment: possible strain');
});

// ---------------------------------------------------------------------------
// Role checks
// ---------------------------------------------------------------------------

test('allows Doctor, Billing Staff and Admin roles', () => {
  for (const role of ['Doctor', 'Billing Staff', 'Admin']) {
    const { res, nextCalled } = runRole(role);
    assert.equal(nextCalled, true, role);
    assert.equal(res.statusCode, 200, role);
  }
});

test('rejects Patient and unknown roles with 403', () => {
  for (const role of ['Patient', 'Nurse']) {
    const { res, nextCalled } = runRole(role);
    assert.equal(nextCalled, false, role);
    assert.equal(res.statusCode, 403, role);
    assert.equal(res._json.error, 'Insufficient permissions for this action.');
  }
});

test('rejects a request with no session with 401', () => {
  const { res, nextCalled } = runRole(null);
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res._json.error, 'Authentication required.');
});

// ---------------------------------------------------------------------------
// Local code verification
// ---------------------------------------------------------------------------

test('looks up common ICD-10 and CPT codes case- and punctuation-insensitively', () => {
  assert.ok(lookupCodingReference('icd10', 'E11.9'));
  assert.ok(lookupCodingReference('icd10', 'e119'));
  assert.ok(lookupCodingReference('icd10', 'I10'));
  assert.ok(lookupCodingReference('cpt', '99213'));
  assert.ok(lookupCodingReference('cpt', 'CPT 99213'));
  assert.equal(lookupCodingReference('icd10', 'ZZZ.99'), null);
  assert.equal(lookupCodingReference('cpt', '00000'), null);
  assert.equal(lookupCodingReference('cpt', ''), null);
});

test('marks known codes verified and unknown codes unverified but keeps them', () => {
  const known = verifyCodeSuggestion('cpt', {
    code: '99213',
    description: 'Office visit',
    confidence: 'high',
    reason: 'Plan: follow-up visit',
  });
  assert.equal(known.verified, true);
  assert.equal(known.verificationNote, null);
  assert.ok(known.referenceDescription);

  const unknown = verifyCodeSuggestion('icd10', {
    code: 'Z99.999',
    description: 'Unknown code',
    confidence: 'low',
    reason: 'Assessment: unclear',
  });
  assert.equal(unknown.verified, false);
  assert.equal(unknown.verificationNote, UNVERIFIED_CODE_NOTE);
  assert.equal(unknown.referenceDescription, null);
  assert.equal(unknown.code, 'Z99.999');
});

// ---------------------------------------------------------------------------
// Parsing model output
// ---------------------------------------------------------------------------

test('parses a valid coding response and attaches verification metadata', () => {
  const parsed = parseCodingResponse(
    JSON.stringify({
      icd10: [
        {
          code: 'E11.9',
          description: 'Type 2 diabetes',
          confidence: 'high',
          reason: 'Assessment: "known type 2 diabetes"',
        },
        {
          code: 'Z99.999',
          description: 'Made-up code',
          confidence: 'medium',
          reason: 'Assessment: unclear',
        },
      ],
      cpt: [
        {
          code: '99213',
          description: 'Established patient visit',
          confidence: 'high',
          reason: 'Plan: routine follow-up',
        },
      ],
      documentationGaps: ['Document symptom duration for a more specific diagnosis.'],
    })
  );

  assert.equal(parsed.icd10.length, 2);
  assert.equal(parsed.icd10[0].verified, true);
  assert.equal(parsed.icd10[0].verificationNote, null);
  assert.equal(parsed.icd10[1].verified, false);
  assert.equal(parsed.icd10[1].verificationNote, UNVERIFIED_CODE_NOTE);
  assert.equal(parsed.cpt.length, 1);
  assert.equal(parsed.cpt[0].verified, true);
  assert.deepEqual(parsed.documentationGaps, [
    'Document symptom duration for a more specific diagnosis.',
  ]);
});

test('drops malformed entries and coerces invalid fields instead of failing', () => {
  const parsed = parseCodingResponse(
    JSON.stringify({
      icd10: [
        null,
        {},
        { code: '   ' },
        'not an object',
        {
          code: 'e11.9',
          description: '',
          confidence: 'HIGH',
          reason: '',
        },
        {
          code: 'I10',
          description: 'Hypertension',
          confidence: 'certain',
        },
      ],
      cpt: { code: '99213' },
      documentationGaps: ['Valid gap', '', 7, null],
    })
  );

  assert.equal(parsed.icd10.length, 2);

  assert.equal(parsed.icd10[0].code, 'E11.9');
  assert.equal(parsed.icd10[0].description, 'No description returned.');
  assert.equal(parsed.icd10[0].confidence, 'high');
  assert.equal(parsed.icd10[0].reason, 'No supporting text was returned.');
  assert.equal(parsed.icd10[0].verified, true);

  assert.equal(parsed.icd10[1].code, 'I10');
  assert.equal(parsed.icd10[1].confidence, 'low');
  assert.equal(parsed.icd10[1].reason, 'No supporting text was returned.');

  assert.deepEqual(parsed.cpt, []);
  assert.deepEqual(parsed.documentationGaps, ['Valid gap']);
});

test('rejects malformed JSON, empty output and non-object JSON', () => {
  for (const raw of ['', '   ', '{not valid json}', 'Here is your coding answer.', '[]', 'null', '7']) {
    assert.throws(() => parseCodingResponse(raw), /coding model/i, JSON.stringify(raw));
  }
});

// ---------------------------------------------------------------------------
// Handler behaviour
// ---------------------------------------------------------------------------

test('returns suggestions, verification flags and the review label', async () => {
  const note = 'Assessment: known type 2 diabetes. Plan: routine follow-up.';
  const { res, entries } = await runHandler(
    { note },
    {
      ai: fakeAi({
        icd10: [
          {
            code: 'E11.9',
            description: 'Type 2 diabetes',
            confidence: 'high',
            reason: 'Assessment: "known type 2 diabetes"',
          },
          {
            code: 'ZZZ.99',
            description: 'Unverified example',
            confidence: 'low',
            reason: 'Assessment: unclear',
          },
        ],
        cpt: [
          {
            code: '99213',
            description: 'Established patient visit',
            confidence: 'medium',
            reason: 'Plan: "routine follow-up"',
          },
        ],
        documentationGaps: [],
      }),
    }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res._json.label, 'AI suggestion. A certified coder must review before billing.');
  assert.equal(res._json.icd10[0].verified, true);
  assert.equal(res._json.icd10[1].verified, false);
  assert.equal(res._json.icd10[1].verificationNote, UNVERIFIED_CODE_NOTE);
  assert.equal(res._json.cpt[0].verified, true);
  assert.equal(res._json.meta.modelId, 'gemini-3.5-flash-lite');
  assert.equal(typeof res._json.meta.latencyMs, 'number');

  // Privacy: the note text must never appear in the logs.
  assert.equal(entries.error.length, 0);
  assert.equal(entries.log.length, 1);
  assert.match(entries.log[0], /"event":"coding_request"/);
  assert.ok(!entries.log[0].includes(note));
});

test('returns 400 for invalid input before calling the model', async () => {
  const { res, entries } = await runHandler({ note: '   ' }, { ai: fakeAi({}) });
  assert.equal(res.statusCode, 400);
  assert.equal(res._json.error, 'Note text is required for coding suggestions.');
  assert.equal(entries.log.length, 0);
  assert.equal(entries.error.length, 0);
});

test('returns 503 when the Gemini client is not configured', async () => {
  const { res } = await runHandler({ note: 'Assessment: sprain' }, { ai: null });
  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /not configured/);
});

test('returns 503 and logs an incident for malformed model JSON', async () => {
  const note = 'Assessment: right ankle sprain.';
  const { res, entries } = await runHandler({ note }, { ai: fakeAi('{broken json') });

  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /temporarily unavailable/);
  assert.match(res._json.error, /Reference:/);
  assert.ok(!res._json.error.includes('broken json'));

  assert.equal(entries.log.length, 0);
  assert.equal(entries.error.length, 1);
  assert.match(entries.error[0], /"event":"coding_error"/);
  assert.ok(!entries.error[0].includes(note));
});

test('returns 503 when the model call throws', async () => {
  const ai = {
    models: {
      generateContent: async () => {
        throw new Error('upstream exploded');
      },
    },
  };
  const { res, entries } = await runHandler({ note: 'Assessment: strain' }, { ai });

  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /temporarily unavailable/);
  assert.equal(entries.error.length, 1);
});

test('times out with a 503 when the model never answers', async () => {
  const ai = {
    models: {
      generateContent: () =>
        new Promise((resolve) => {
          setTimeout(() => resolve({ text: '{"icd10":[],"cpt":[],"documentationGaps":[]}' }), 100);
        }),
    },
  };

  const { res, entries } = await runHandler(
    { note: 'Assessment: strain' },
    { ai, timeoutMs: 5 }
  );

  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /temporarily unavailable/);
  assert.match(entries.error[0], /"timedOut":true/);
});
