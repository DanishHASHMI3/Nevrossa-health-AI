import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_APPEAL_FIELD_LENGTH,
  MAX_APPEAL_CODE_LENGTH,
  validateAppealRequest,
  buildAppealInput,
  parseAppealResponse,
  createAppealHandler,
} from '../server/appeal.js';
import { requireRole } from '../server/auth.js';

/** Minimal Express-request shape. */
function fakeReq(body, role) {
  return {
    body: body || {},
    session: role
      ? { sub: 'u-1', role, email: 'b@demo.demo', name: 'B', roleBadge: 'Demo' }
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

/** Fake Gemini client that records every request it receives. */
function fakeAi(payload, { usage, calls } = {}) {
  return {
    models: {
      generateContent: async (args) => {
        calls?.push(args);
        return {
          text: typeof payload === 'string' ? payload : JSON.stringify(payload),
          usageMetadata: usage || { promptTokenCount: 120, candidatesTokenCount: 80 },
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

const VALID_APPEAL = {
  denialReason: 'Prior authorization required for CPT 73721.',
  cpt: '73721',
  icd: 'M76.31',
  insurer: 'BlueCross BlueShield',
  clinicalSummary: 'Right knee pain for six weeks. Conservative care tried.',
};

function runHandler(body, { role = 'Billing Staff', ai = null, timeoutMs } = {}) {
  const req = fakeReq(body, role);
  const res = fakeRes();
  const { entries, logger } = fakeLogger();
  const handler = createAppealHandler({
    getAi: () => ai,
    modelId: 'gemini-3.5-flash-lite',
    timeoutMs,
    logger,
  });
  return handler(req, res).then(() => ({ res, entries }));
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
  for (const body of [null, undefined, 'denial', 7, [], ['denied']]) {
    const result = validateAppealRequest(body);
    assert.equal(result.ok, false, JSON.stringify(body));
    assert.equal(result.error, 'A JSON request body is required.');
  }
});

test('rejects a missing, empty or non-string denial reason', () => {
  for (const denialReason of [undefined, null, '', '   ', 7, {}, []]) {
    const result = validateAppealRequest({ ...VALID_APPEAL, denialReason });
    assert.equal(result.ok, false, JSON.stringify(denialReason));
    assert.equal(result.error, 'The denial reason is required.');
  }
});

test('rejects denial reason and clinical summary over the 4,000 character limit', () => {
  const longReason = validateAppealRequest({
    ...VALID_APPEAL,
    denialReason: 'a'.repeat(MAX_APPEAL_FIELD_LENGTH + 1),
  });
  assert.equal(longReason.ok, false);
  assert.match(longReason.error, /4,000/);

  const longSummary = validateAppealRequest({
    ...VALID_APPEAL,
    clinicalSummary: 'a'.repeat(MAX_APPEAL_FIELD_LENGTH + 1),
  });
  assert.equal(longSummary.ok, false);
  assert.match(longSummary.error, /4,000/);
});

test('accepts fields at exactly the 4,000 character limit', () => {
  const result = validateAppealRequest({
    ...VALID_APPEAL,
    denialReason: 'a'.repeat(MAX_APPEAL_FIELD_LENGTH),
    clinicalSummary: 'b'.repeat(MAX_APPEAL_FIELD_LENGTH),
  });
  assert.equal(result.ok, true);
  assert.equal(result.appeal.denialReason.length, MAX_APPEAL_FIELD_LENGTH);
  assert.equal(result.appeal.clinicalSummary.length, MAX_APPEAL_FIELD_LENGTH);
});

test('rejects non-string codes or insurer and overlong values', () => {
  for (const key of ['cpt', 'icd', 'insurer']) {
    const nonString = validateAppealRequest({ ...VALID_APPEAL, [key]: 7 });
    assert.equal(nonString.ok, false, key);

    const tooLong = validateAppealRequest({
      ...VALID_APPEAL,
      [key]: 'x'.repeat(MAX_APPEAL_CODE_LENGTH + 1),
    });
    assert.equal(tooLong.ok, false, key);
  }
});

test('trims every accepted field and tolerates missing optional fields', () => {
  const result = validateAppealRequest({
    denialReason: '  Medical necessity not established.  ',
    cpt: '  97110 ',
    icd: ' M76.31 ',
    insurer: ' BlueCross BlueShield ',
    clinicalSummary: '  Six weeks of conservative care.  ',
  });
  assert.equal(result.ok, true);
  assert.equal(result.appeal.denialReason, 'Medical necessity not established.');
  assert.equal(result.appeal.cpt, '97110');
  assert.equal(result.appeal.icd, 'M76.31');
  assert.equal(result.appeal.insurer, 'BlueCross BlueShield');
  assert.equal(result.appeal.clinicalSummary, 'Six weeks of conservative care.');

  const optional = validateAppealRequest({ denialReason: 'Duplicate claim.' });
  assert.equal(optional.ok, true);
  assert.equal(optional.appeal.cpt, '');
  assert.equal(optional.appeal.icd, '');
  assert.equal(optional.appeal.insurer, '');
  assert.equal(optional.appeal.clinicalSummary, '');
});

// ---------------------------------------------------------------------------
// Privacy: only allowed fields reach the model
// ---------------------------------------------------------------------------

test('builds model input from allowed fields only and marks missing facts', () => {
  const input = buildAppealInput({
    denialReason: 'Prior authorization required.',
    cpt: '73721',
    icd: '',
    insurer: 'BlueCross BlueShield',
    clinicalSummary: '',
  });
  assert.match(input, /CPT code: 73721/);
  assert.match(input, /ICD-10 code: \[PLACEHOLDER\]/);
  assert.match(input, /Clinical summary supplied by the billing team:\n\[PLACEHOLDER\]/);
  assert.match(input, /Denial reason supplied by the insurer:\nPrior authorization required\./);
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
// Parsing model output
// ---------------------------------------------------------------------------

test('parses a valid appeal response', () => {
  const parsed = parseAppealResponse(
    JSON.stringify({
      explanation: 'The plan requires approval before an MRI.',
      category: 'missing_prior_authorization',
      documentsNeeded: ['Approved prior authorization', 'Clinical notes'],
      appealLetter: 'Dear Claims Review Team, ...',
    })
  );

  assert.equal(parsed.explanation, 'The plan requires approval before an MRI.');
  assert.equal(parsed.category, 'missing_prior_authorization');
  assert.deepEqual(parsed.documentsNeeded, ['Approved prior authorization', 'Clinical notes']);
  assert.equal(parsed.appealLetter, 'Dear Claims Review Team, ...');
});

test('normalizes unknown categories and drops malformed checklist entries', () => {
  const parsed = parseAppealResponse(
    JSON.stringify({
      explanation: '  The code does not match the service.  ',
      category: 'Coding Error',
      documentsNeeded: ['Corrected claim', '', 7, null, { text: 'no' }, '  CPT notes  '],
      appealLetter: '  Please review.  ',
    })
  );

  assert.equal(parsed.category, 'coding_error');
  assert.deepEqual(parsed.documentsNeeded, ['Corrected claim', 'CPT notes']);
  assert.equal(parsed.explanation, 'The code does not match the service.');
  assert.equal(parsed.appealLetter, 'Please review.');

  const unknown = parseAppealResponse(
    JSON.stringify({
      explanation: 'Unclear denial.',
      category: 'something_else',
      documentsNeeded: [],
      appealLetter: 'Draft.',
    })
  );
  assert.equal(unknown.category, 'other');
});

test('rejects empty, malformed and non-object model output', () => {
  for (const raw of ['', '   ', '{broken', 'Here is your appeal.', '[]', 'null', '7']) {
    assert.throws(() => parseAppealResponse(raw), /appeal model/i, JSON.stringify(raw));
  }
});

test('rejects output missing the explanation or appeal letter', () => {
  assert.throws(
    () =>
      parseAppealResponse(
        JSON.stringify({ category: 'other', documentsNeeded: [], appealLetter: 'Draft.' })
      ),
    /explanation/i
  );
  assert.throws(
    () =>
      parseAppealResponse(
        JSON.stringify({ explanation: 'Reason.', category: 'other', documentsNeeded: [] })
      ),
    /appeal letter/i
  );
});

// ---------------------------------------------------------------------------
// Handler behaviour
// ---------------------------------------------------------------------------

test('returns the appeal, review label and metadata without logging the text', async () => {
  const calls = [];
  const denialReason = 'Prior authorization required for MRI of the right knee.';
  const { res, entries } = await runHandler(
    { ...VALID_APPEAL, denialReason },
    {
      ai: fakeAi(
        {
          explanation: 'The plan requires approval before this scan.',
          category: 'missing_prior_authorization',
          documentsNeeded: ['Approved prior authorization'],
          appealLetter: 'Dear Claims Review Team, please reconsider this denial.',
        },
        { calls }
      ),
    }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res._json.label, 'AI draft. Review and edit before sending to the insurer.');
  assert.equal(res._json.category, 'missing_prior_authorization');
  assert.equal(res._json.documentsNeeded.length, 1);
  assert.equal(res._json.meta.modelId, 'gemini-3.5-flash-lite');
  assert.equal(typeof res._json.meta.latencyMs, 'number');

  // The model received the allowed fields only.
  const prompt = calls[0].contents.parts[0].text;
  assert.match(prompt, /Prior authorization required for MRI of the right knee\./);
  assert.match(prompt, /CPT code: 73721/);

  // Logs contain metadata only: never the denial text or letter.
  assert.equal(entries.error.length, 0);
  assert.equal(entries.log.length, 1);
  assert.match(entries.log[0], /"event":"appeal_request"/);
  assert.ok(!entries.log[0].includes(denialReason));
  assert.ok(!entries.log[0].includes('Dear Claims Review Team'));
});

test('never forwards patient identifiers from the request body to Gemini', async () => {
  const calls = [];
  const { res } = await runHandler(
    {
      ...VALID_APPEAL,
      patientName: 'Alex Morgan',
      patientId: '#NV-2847193',
      dob: '1994-06-12',
    },
    {
      ai: fakeAi(
        {
          explanation: 'Explanation.',
          category: 'other',
          documentsNeeded: [],
          appealLetter: 'Letter.',
        },
        { calls }
      ),
    }
  );

  assert.equal(res.statusCode, 200);
  const prompt = calls[0].contents.parts[0].text;
  assert.ok(!prompt.includes('Alex Morgan'));
  assert.ok(!prompt.includes('#NV-2847193'));
  assert.ok(!prompt.includes('1994-06-12'));
  assert.ok(!prompt.includes('patientName'));
});

test('returns 400 for invalid input before calling the model', async () => {
  const calls = [];
  const { res, entries } = await runHandler(
    { ...VALID_APPEAL, denialReason: '   ' },
    { ai: fakeAi({}, { calls }) }
  );
  assert.equal(res.statusCode, 400);
  assert.equal(res._json.error, 'The denial reason is required.');
  assert.equal(calls.length, 0);
  assert.equal(entries.log.length, 0);
});

test('returns 503 when the Gemini client is not configured', async () => {
  const { res } = await runHandler(VALID_APPEAL, { ai: null });
  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /not configured/);
});

test('returns 503 and logs an incident for malformed model JSON', async () => {
  const { res, entries } = await runHandler(VALID_APPEAL, { ai: fakeAi('{broken json') });

  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /temporarily unavailable/);
  assert.match(res._json.error, /Reference:/);
  assert.ok(!res._json.error.includes('broken json'));

  assert.equal(entries.log.length, 0);
  assert.equal(entries.error.length, 1);
  assert.match(entries.error[0], /"event":"appeal_error"/);
  assert.match(entries.error[0], /"errorCode":"malformed_json"/);
  assert.ok(!entries.error[0].includes(VALID_APPEAL.denialReason));
});

test('never logs raw provider error text and reports a safe error code', async () => {
  const ai = {
    models: {
      generateContent: async () => {
        throw new Error(`Upstream echoed: ${VALID_APPEAL.denialReason}`);
      },
    },
  };

  const { res, entries } = await runHandler(VALID_APPEAL, { ai });

  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /temporarily unavailable/);
  assert.equal(entries.log.length, 0);
  assert.equal(entries.error.length, 1);
  assert.match(entries.error[0], /"errorCode":"model_call_failed"/);
  assert.ok(!entries.error[0].includes('Upstream echoed'));
  assert.ok(!entries.error[0].includes(VALID_APPEAL.denialReason));
});

test('marks appeal responses as non-cacheable', async () => {
  const { res } = await runHandler(VALID_APPEAL, {
    ai: fakeAi({
      explanation: 'Explanation.',
      category: 'other',
      documentsNeeded: [],
      appealLetter: 'Letter.',
    }),
  });
  assert.equal(res.headers['Cache-Control'], 'no-store');

  const { res: invalid } = await runHandler(
    { ...VALID_APPEAL, denialReason: '   ' },
    { ai: fakeAi({}) }
  );
  assert.equal(invalid.headers['Cache-Control'], 'no-store');
});

test('returns 503 when the model output lacks the required fields', async () => {
  const { res, entries } = await runHandler(VALID_APPEAL, {
    ai: fakeAi({ category: 'other', documentsNeeded: [] }),
  });

  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /temporarily unavailable/);
  assert.equal(entries.error.length, 1);
});

test('times out with a 503 when the model never answers', async () => {
  const ai = {
    models: {
      generateContent: () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                text: JSON.stringify({
                  explanation: 'Late.',
                  category: 'other',
                  documentsNeeded: [],
                  appealLetter: 'Late letter.',
                }),
              }),
            100
          );
        }),
    },
  };

  const { res, entries } = await runHandler(VALID_APPEAL, { ai, timeoutMs: 5 });

  assert.equal(res.statusCode, 503);
  assert.match(res._json.error, /temporarily unavailable/);
  assert.match(entries.error[0], /"timedOut":true/);
  assert.match(entries.error[0], /"errorCode":"timeout"/);
});
