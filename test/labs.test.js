import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateLabsRequest,
  buildLabsInput,
  parseLabsResponse,
  createLabsHandler,
  urgentCopy,
  MAX_LABS,
  LAB_FLAGS,
  LABS_LANGUAGES,
  LABS_LABEL,
} from '../server/aiLabs.js';
import { findCriticalValues, findCriticalTest, normalizeUnit, CRITICAL_RANGES } from '../server/criticalValues.js';
import { requireRole } from '../server/auth.js';
import { classifyLabValue, parseReferenceRange } from '../src/lib/labFlags.js';

/** Minimal Express-request shape. */
function fakeReq(body, role) {
  return {
    body: body || {},
    session: role
      ? { sub: 'u-1', role, email: 'p@demo.demo', name: 'P', roleBadge: 'Demo' }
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

function fakeAi(payload, { usage, calls } = {}) {
  return {
    models: {
      generateContent: async (args) => {
        calls?.push(args);
        return {
          text: typeof payload === 'string' ? payload : JSON.stringify(payload),
          usageMetadata: usage || { promptTokenCount: 300, candidatesTokenCount: 120 },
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

const VALID_BODY = {
  language: 'en',
  results: [
    { name: 'Hemoglobin A1c', value: '5.2', unit: '%', range: '< 5.7', flag: 'normal' },
    { name: '25-OH Vitamin D', value: '32', unit: 'ng/mL', range: '30 - 100', flag: 'normal' },
    { name: 'High-Sensitivity CRP', value: '1.6', unit: 'mg/L', range: '< 1.0', flag: 'high' },
  ],
};

const VALID_EXPLANATION = {
  summary: 'Most of your results are in range. One inflammation marker is above its reference range.',
  explanations: [
    {
      test: 'High-Sensitivity CRP',
      explanation:
        'CRP measures inflammation. A high value can follow infection, injury or other inflammation; it does not show the cause.',
    },
  ],
  questionsForDoctor: ['Should the CRP be repeated?', 'Could training load explain the raised CRP?'],
};

function runHandler(body, { role = 'Patient', ai = null, timeoutMs } = {}) {
  const req = fakeReq(body, role);
  const res = fakeRes();
  const { entries, logger } = fakeLogger();
  const handler = createLabsHandler({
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
  requireRole('Doctor', 'Admin', 'Patient')(req, res, () => {
    nextCalled = true;
  });
  return { res, nextCalled };
}

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

test('rejects a missing or non-object request body', () => {
  for (const body of [null, undefined, 'labs', 7, [], ['lab']]) {
    const result = validateLabsRequest(body);
    assert.equal(result.ok, false, JSON.stringify(body));
    assert.equal(result.error, 'A JSON request body is required.');
  }
});

test('rejects a missing, empty or non-array results list', () => {
  for (const results of [undefined, null, {}, 'results', []]) {
    const result = validateLabsRequest({ ...VALID_BODY, results });
    assert.equal(result.ok, false, JSON.stringify(results));
    assert.match(result.error, /At least one lab result is required/);
  }
});

test('rejects more results than the cap', () => {
  const results = new Array(MAX_LABS + 1).fill(VALID_BODY.results[0]);
  const result = validateLabsRequest({ results });
  assert.equal(result.ok, false);
  assert.match(result.error, /limited to 40/);
});

test('rejects entries without a test name or numeric value', () => {
  const nameless = validateLabsRequest({ results: [{ value: 5, unit: '%' }] });
  assert.equal(nameless.ok, false);
  assert.match(nameless.error, /missing a test name/);

  for (const value of [undefined, null, '', 'abc', NaN, Infinity, {}, []]) {
    const result = validateLabsRequest({
      results: [{ name: 'Potassium', value, unit: 'mmol/L', range: '3.5 - 5.1' }],
    });
    assert.equal(result.ok, false, JSON.stringify(value));
    assert.match(result.error, /needs a numeric value/);
  }
});

test('rejects overlong text fields', () => {
  const longName = validateLabsRequest({
    results: [{ name: 'a'.repeat(121), value: 5, unit: '%', range: '1 - 2' }],
  });
  assert.equal(longName.ok, false);
  assert.match(longName.error, /test name longer/);

  const longUnit = validateLabsRequest({
    results: [{ name: 'Sodium', value: 140, unit: 'u'.repeat(31), range: '135 - 145' }],
  });
  assert.equal(longUnit.ok, false);
  assert.match(longUnit.error, /unit that is too long/);

  const longRange = validateLabsRequest({
    results: [{ name: 'Sodium', value: 140, unit: 'mmol/L', range: 'r'.repeat(61) }],
  });
  assert.equal(longRange.ok, false);
  assert.match(longRange.error, /reference range longer/);
});

test('rejects an unsupported language', () => {
  const result = validateLabsRequest({ ...VALID_BODY, language: 'fr' });
  assert.equal(result.ok, false);
  assert.match(result.error, /supported explanation language/);
});

test('accepts numeric strings, coerces flags and defaults the language', () => {
  const result = validateLabsRequest({
    results: [
      { name: ' Sodium ', value: '140', unit: 'mmol/L', range: '135 - 145', flag: 'HIGH' },
      { name: 'Creatinine', value: 0.9, unit: 'mg/dL', range: '0.6 - 1.2', flag: 'nonsense' },
    ],
  });

  assert.equal(result.ok, true);
  assert.equal(result.labs.language, 'en');
  assert.equal(result.labs.results[0].value, 140);
  assert.equal(result.labs.results[0].name, 'Sodium');
  assert.equal(result.labs.results[0].flag, 'high');
  assert.equal(result.labs.results[1].flag, 'normal');

  for (const flag of LAB_FLAGS) {
    const checked = validateLabsRequest({
      results: [{ ...VALID_BODY.results[0], flag }],
    });
    assert.equal(checked.labs.results[0].flag, flag, flag);
  }
  for (const language of LABS_LANGUAGES) {
    assert.equal(validateLabsRequest({ ...VALID_BODY, language }).ok, true, language);
  }
});

test('builds model input from supplied fields only', () => {
  const parsed = validateLabsRequest({
    ...VALID_BODY,
    patientName: 'Alex Morgan',
    patientId: '#NV-2847193',
  });
  const input = buildLabsInput(parsed.labs.results);

  assert.match(input, /Hemoglobin A1c: 5.2 % \(reference range: < 5.7\) — normal/);
  assert.match(input, /High-Sensitivity CRP: 1.6 mg\/L \(reference range: < 1.0\) — high/);
  assert.ok(!input.includes('Alex Morgan'));
  assert.ok(!input.includes('#NV-2847193'));
});

// ---------------------------------------------------------------------------
// Critical values
// ---------------------------------------------------------------------------

test('reference file keeps thresholds in one place', () => {
  const keys = CRITICAL_RANGES.map((entry) => entry.key);
  assert.deepEqual(keys, ['potassium', 'sodium', 'glucose', 'hemoglobin', 'calcium', 'platelets']);
});

test('normalizes unit spellings', () => {
  assert.equal(normalizeUnit(' mmol / L '), 'mmol/l');
  assert.equal(normalizeUnit('g/dL'), 'g/dl');
  assert.equal(normalizeUnit('10^3/µL'), '10^3/ul');
  assert.equal(normalizeUnit('×10^9/L'), '10^9/l');
  assert.equal(normalizeUnit(undefined), '');
});

test('matches test names and skips unknown tests', () => {
  assert.equal(findCriticalTest('Potassium')?.key, 'potassium');
  assert.equal(findCriticalTest('K')?.key, 'potassium');
  assert.equal(findCriticalTest('Serum Glucose (fasting)')?.key, 'glucose');
  assert.equal(findCriticalTest('Hemoglobin')?.key, 'hemoglobin');
  assert.equal(findCriticalTest('25-OH Vitamin D'), null);
  assert.equal(findCriticalTest(''), null);
});

test('flags very low and very high potassium', () => {
  const low = findCriticalValues([{ name: 'Potassium', value: 2.1, unit: 'mmol/L' }]);
  assert.equal(low.length, 1);
  assert.equal(low[0].direction, 'low');
  assert.match(low[0].message, /below the critical threshold of 2.5/);

  const high = findCriticalValues([{ name: 'Potassium', value: 7.2, unit: 'mmol/L' }]);
  assert.equal(high.length, 1);
  assert.equal(high[0].direction, 'high');
  assert.match(high[0].message, /above the critical threshold of 6.5/);
});

test('flags critical glucose and hemoglobin in their units', () => {
  assert.equal(
    findCriticalValues([{ name: 'Glucose', value: 35, unit: 'mg/dL' }])[0].key,
    'glucose'
  );
  assert.equal(
    findCriticalValues([{ name: 'Glucose', value: 2.0, unit: 'mmol/L' }])[0].direction,
    'low'
  );
  assert.equal(
    findCriticalValues([{ name: 'Hemoglobin', value: 6.4, unit: 'g/dL' }])[0].direction,
    'low'
  );
  assert.equal(
    findCriticalValues([{ name: 'Hemoglobin', value: 21, unit: 'g/dL' }])[0].direction,
    'high'
  );
});

test('does not flag values inside the critical window or with an unknown unit', () => {
  assert.deepEqual(findCriticalValues([{ name: 'Potassium', value: 4.1, unit: 'mmol/L' }]), []);
  assert.deepEqual(findCriticalValues([{ name: 'Potassium', value: 7.2, unit: 'stones' }]), []);
  assert.deepEqual(findCriticalValues([{ name: 'Vitamin D', value: 4, unit: 'ng/mL' }]), []);
  assert.deepEqual(findCriticalValues([{ name: 'Potassium', value: 6.5, unit: 'mmol/L' }]), []);
  assert.deepEqual(findCriticalValues(null), []);
});

test('returns the urgent message before calling the model', async () => {
  const calls = [];
  const { res, entries } = await runHandler(
    {
      language: 'en',
      results: [{ name: 'Potassium', value: 7.4, unit: 'mmol/L', range: '3.5 - 5.1', flag: 'high' }],
    },
    { ai: fakeAi(VALID_EXPLANATION, { calls }) }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res._json.urgent, true);
  assert.equal(res._json.label, LABS_LABEL);
  assert.match(res._json.summary, /contact a clinician now/i);
  assert.equal(res._json.criticalValues.length, 1);
  assert.equal(calls.length, 0, 'the model must not be called for a critical value');
  assert.match(entries.log[0], /"critical":true/);
  assert.match(entries.log[0], /"potassium"/);
});

test('localizes the urgent message and logs no values', async () => {
  const { res, entries } = await runHandler(
    {
      language: 'de',
      results: [{ name: 'Glucose', value: 480, unit: 'mg/dL', range: '70 - 99', flag: 'high' }],
    },
    { ai: fakeAi(VALID_EXPLANATION) }
  );

  assert.equal(res._json.urgent, true);
  assert.equal(res._json.summary, urgentCopy('de').summary);
  assert.ok(!entries.log[0].includes('480'));
  assert.ok(!entries.log[0].includes('p@demo.demo'));
});

// ---------------------------------------------------------------------------
// Label classification (frontend helper sent to the API)
// ---------------------------------------------------------------------------

test('parses display reference ranges', () => {
  assert.deepEqual(parseReferenceRange('< 5.7'), { min: null, max: 5.7 });
  assert.deepEqual(parseReferenceRange('30 - 200'), { min: 30, max: 200 });
  assert.deepEqual(parseReferenceRange('0.6–1.2'), { min: 0.6, max: 1.2 });
  assert.deepEqual(parseReferenceRange('> 40'), { min: 40, max: null });
  assert.equal(parseReferenceRange('negative'), null);
  assert.equal(parseReferenceRange(''), null);
});

test('classifies values as high, normal or low', () => {
  assert.equal(classifyLabValue('5.2', '< 5.7'), 'normal');
  assert.equal(classifyLabValue('1.6', '< 1.0'), 'high');
  assert.equal(classifyLabValue('32', '30 - 100'), 'normal');
  assert.equal(classifyLabValue('22', '30 - 100'), 'low');
  assert.equal(classifyLabValue('abc', '30 - 100'), 'normal');
});

// ---------------------------------------------------------------------------
// Role checks
// ---------------------------------------------------------------------------

test('allows Doctor, Admin and Patient roles', () => {
  for (const role of ['Doctor', 'Admin', 'Patient']) {
    const { res, nextCalled } = runRole(role);
    assert.equal(nextCalled, true, role);
    assert.equal(res.statusCode, 200, role);
  }
});

test('rejects other roles and anonymous requests', () => {
  const billing = runRole('Billing Staff');
  assert.equal(billing.nextCalled, false);
  assert.equal(billing.res.statusCode, 403);

  const anonymous = runRole(null);
  assert.equal(anonymous.nextCalled, false);
  assert.equal(anonymous.res.statusCode, 401);
});

// ---------------------------------------------------------------------------
// Parsing model output
// ---------------------------------------------------------------------------

test('parses a valid explanation', () => {
  const parsed = parseLabsResponse(JSON.stringify(VALID_EXPLANATION));
  assert.equal(parsed.summary, VALID_EXPLANATION.summary);
  assert.equal(parsed.explanations.length, 1);
  assert.equal(parsed.explanations[0].test, 'High-Sensitivity CRP');
  assert.equal(parsed.questionsForDoctor.length, 2);
});

test('drops malformed explanation rows and fills missing lists', () => {
  const parsed = parseLabsResponse(
    JSON.stringify({
      summary: 'All supplied results are in range.',
      explanations: [null, 7, {}, { test: 'Potassium' }, { test: 'Sodium', explanation: '  ' }, { test: 'Sodium', explanation: 'Sodium balances fluid.' }],
    })
  );
  assert.equal(parsed.explanations.length, 1);
  assert.deepEqual(parsed.explanations[0], { test: 'Sodium', explanation: 'Sodium balances fluid.' });
  assert.deepEqual(parsed.questionsForDoctor, []);

  const noLists = parseLabsResponse(JSON.stringify({ summary: 'In range.' }));
  assert.deepEqual(noLists.explanations, []);
  assert.deepEqual(noLists.questionsForDoctor, []);
});

test('rejects empty, malformed and non-object model output', () => {
  for (const raw of ['', '   ', '{broken', 'Everything is fine.', '[]', 'null', '7']) {
    assert.throws(() => parseLabsResponse(raw), /labs model|summary/i, JSON.stringify(raw));
  }
});

// ---------------------------------------------------------------------------
// Handler behaviour
// ---------------------------------------------------------------------------

test('returns the explanation, label and metadata without logging results', async () => {
  const calls = [];
  const { res, entries } = await runHandler(VALID_BODY, {
    ai: fakeAi(VALID_EXPLANATION, { calls }),
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res._json.urgent, false);
  assert.equal(res._json.label, 'AI explanation of sample data. Not medical advice.');
  assert.equal(res._json.explanations.length, 1);
  assert.equal(res._json.meta.modelId, 'gemini-3.5-flash-lite');
  assert.equal(res.headers['Cache-Control'], 'no-store');

  const prompt = calls[0].contents.parts[0].text;
  assert.match(prompt, /Hemoglobin A1c: 5.2 %/);

  assert.equal(entries.error.length, 0);
  assert.equal(entries.log.length, 1);
  assert.match(entries.log[0], /"event":"labs_request"/);
  assert.ok(!entries.log[0].includes('Hemoglobin A1c'));
  assert.ok(!entries.log[0].includes(VALID_EXPLANATION.summary));
});

test('returns 400 for invalid input before calling the model', async () => {
  const calls = [];
  const { res, entries } = await runHandler(
    { results: [{ name: 'Potassium' }] },
    { ai: fakeAi(VALID_EXPLANATION, { calls }) }
  );
  assert.equal(res.statusCode, 400);
  assert.equal(calls.length, 0);
  assert.equal(entries.log.length, 0);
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
  assert.equal(entries.log.length, 0);
  assert.equal(entries.error.length, 1);
  assert.match(entries.error[0], /"errorCode":"malformed_json"/);
});

test('returns 503 with a safe code when the model has no summary', async () => {
  const { res, entries } = await runHandler(VALID_BODY, {
    ai: fakeAi({ explanations: VALID_EXPLANATION.explanations, questionsForDoctor: [] }),
  });
  assert.equal(res.statusCode, 503);
  assert.match(entries.error[0], /"errorCode":"missing_summary"/);
});

test('never logs raw provider error text', async () => {
  const ai = {
    models: {
      generateContent: async () => {
        throw new Error('Upstream echoed potassium 7.4 and glucose 35');
      },
    },
  };

  const { res, entries } = await runHandler(VALID_BODY, { ai });
  assert.equal(res.statusCode, 503);
  assert.ok(!entries.error[0].includes('Upstream echoed'));
  assert.ok(!entries.error[0].includes('7.4'));
});

test('times out with a 503 when the model never answers', async () => {
  const ai = {
    models: {
      generateContent: () =>
        new Promise((resolve) => {
          setTimeout(() => resolve({ text: JSON.stringify(VALID_EXPLANATION) }), 100);
        }),
    },
  };

  const { res, entries } = await runHandler(VALID_BODY, { ai, timeoutMs: 5 });
  assert.equal(res.statusCode, 503);
  assert.match(entries.error[0], /"timedOut":true/);
  assert.match(entries.error[0], /"errorCode":"timeout"/);
});
