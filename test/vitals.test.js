import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateVitalsRequest,
  findRedFlags,
  buildVitalsInput,
  parseVitalsResponse,
  createVitalsHandler,
  urgentCopy,
  VITALS_LANGUAGES,
  MAX_TREND_POINTS,
  VITALS_LABEL,
} from '../server/aiVitals.js';
import { requireRole } from '../server/auth.js';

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

const VALID_BODY = {
  readings: {
    heartRate: 54,
    hrv: 48,
    spo2: 98,
    respiratoryRate: 14,
    temperature: 36.7,
  },
  heartRateTrend: [52, 53, 54, 55, 54, 53, 52, 54, 55, 54],
  alerts: ['HRV RMSSD 48 ms is below the 55-65 ms autonomic baseline (suppressed).'],
  language: 'en',
};

const VALID_SUMMARY = {
  summary: 'Your resting heart rate and oxygen saturation look typical. HRV is a little below your usual baseline.',
  notableReadings: ['Heart rate 54 bpm is within a normal resting range.', 'HRV 48 ms is below the 55-65 ms baseline.'],
  whatToWatch: 'HRV is the reading worth watching over the next few days.',
  safetyNote: 'This is simulated data, not medical advice. Contact a clinician about any concern.',
};

function runHandler(body, { role = 'Patient', ai = null, timeoutMs } = {}) {
  const req = fakeReq(body, role);
  const res = fakeRes();
  const { entries, logger } = fakeLogger();
  const handler = createVitalsHandler({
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
  for (const body of [null, undefined, 'vitals', 7, [], ['hr']]) {
    const result = validateVitalsRequest(body);
    assert.equal(result.ok, false, JSON.stringify(body));
    assert.equal(result.error, 'A JSON request body is required.');
  }
});

test('rejects a missing, non-object or empty readings object', () => {
  for (const readings of [undefined, null, 'hr 54', 54, [], {}]) {
    const result = validateVitalsRequest({ ...VALID_BODY, readings });
    assert.equal(result.ok, false, JSON.stringify(readings));
    assert.ok(
      result.error === 'Vital sign readings are required.' ||
        result.error === 'At least one vital sign reading is required.',
      result.error
    );
  }
});

test('rejects non-numeric and out-of-range readings', () => {
  const nonNumeric = validateVitalsRequest({
    readings: { heartRate: '54', spo2: 98 },
  });
  assert.equal(nonNumeric.ok, false);
  assert.equal(nonNumeric.error, 'Heart rate must be a number.');

  const infinite = validateVitalsRequest({ readings: { heartRate: Infinity } });
  assert.equal(infinite.ok, false);

  const spo2TooHigh = validateVitalsRequest({ readings: { spo2: 120 } });
  assert.equal(spo2TooHigh.ok, false);
  assert.match(spo2TooHigh.error, /Oxygen saturation/);

  const tempTooLow = validateVitalsRequest({ readings: { temperature: 5 } });
  assert.equal(tempTooLow.ok, false);
  assert.match(tempTooLow.error, /Temperature/);
});

test('rejects an invalid heart rate trend or alert list', () => {
  const notArray = validateVitalsRequest({ ...VALID_BODY, heartRateTrend: '54,55' });
  assert.equal(notArray.ok, false);
  assert.match(notArray.error, /list of numbers/);

  const tooLong = validateVitalsRequest({
    ...VALID_BODY,
    heartRateTrend: new Array(MAX_TREND_POINTS + 1).fill(54),
  });
  assert.equal(tooLong.ok, false);
  assert.match(tooLong.error, /limited to 60/);

  const badPoint = validateVitalsRequest({ ...VALID_BODY, heartRateTrend: [54, 'fast'] });
  assert.equal(badPoint.ok, false);

  const badAlerts = validateVitalsRequest({ ...VALID_BODY, alerts: 'HRV low' });
  assert.equal(badAlerts.ok, false);
  assert.match(badAlerts.error, /list of text/);

  const emptyAlert = validateVitalsRequest({ ...VALID_BODY, alerts: ['  '] });
  assert.equal(emptyAlert.ok, false);

  const tooManyAlerts = validateVitalsRequest({ ...VALID_BODY, alerts: new Array(11).fill('HRV low') });
  assert.equal(tooManyAlerts.ok, false);
});

test('rejects an unsupported summary language', () => {
  const result = validateVitalsRequest({ ...VALID_BODY, language: 'fr' });
  assert.equal(result.ok, false);
  assert.match(result.error, /supported summary language/);
});

test('accepts and trims a valid body, defaulting the language to English', () => {
  const result = validateVitalsRequest({
    readings: VALID_BODY.readings,
    heartRateTrend: VALID_BODY.heartRateTrend,
    alerts: ['  HRV below baseline.  '],
  });
  assert.equal(result.ok, true);
  assert.equal(result.vitals.language, 'en');
  assert.deepEqual(result.vitals.alerts, ['HRV below baseline.']);
  assert.equal(result.vitals.heartRateTrend.length, 10);

  for (const language of VITALS_LANGUAGES) {
    assert.equal(validateVitalsRequest({ ...VALID_BODY, language }).ok, true, language);
  }
});

test('ignores unknown reading keys so nothing extra reaches the model', () => {
  const result = validateVitalsRequest({
    readings: { ...VALID_BODY.readings, patientName: 'Alex Morgan', patientId: '#NV-1' },
    patientName: 'Alex Morgan',
    patientId: '#NV-1',
  });
  assert.equal(result.ok, true);
  assert.equal(result.vitals.readings.patientName, undefined);
  assert.equal(result.vitals.readings.patientId, undefined);
});

test('builds model input from the supplied numbers only', () => {
  const input = buildVitalsInput(VALID_BODY);
  assert.match(input, /Heart rate: 54 bpm/);
  assert.match(input, /Oxygen saturation \(SpO2\): 98 %/);
  assert.match(input, /Temperature: 36.7 °C/);
  assert.match(input, /52, 53, 54/);
  assert.match(input, /HRV RMSSD 48 ms is below/);
  assert.match(input, /Respiratory rate: 14 breaths\/min/);
});

// ---------------------------------------------------------------------------
// Red flags
// ---------------------------------------------------------------------------

test('flags oxygen below 90 percent', () => {
  const flags = findRedFlags({ spo2: 88, heartRate: 70 });
  assert.equal(flags.length, 1);
  assert.equal(flags[0].code, 'spo2_low');
  assert.match(flags[0].message, /88%/);
});

test('flags a heart rate above 150 or below 40', () => {
  const high = findRedFlags({ heartRate: 151 });
  assert.equal(high.length, 1);
  assert.equal(high[0].code, 'heart_rate_high');

  const low = findRedFlags({ heartRate: 39 });
  assert.equal(low.length, 1);
  assert.equal(low[0].code, 'heart_rate_low');
});

test('flags respiratory rate and temperature outside the safe window', () => {
  assert.equal(findRedFlags({ respiratoryRate: 31 })[0].code, 'respiratory_rate_high');
  assert.equal(findRedFlags({ respiratoryRate: 7 })[0].code, 'respiratory_rate_low');
  assert.equal(findRedFlags({ temperature: 39.5 })[0].code, 'temperature_high');
  assert.equal(findRedFlags({ temperature: 35 })[0].code, 'temperature_low');
});

test('does not flag threshold-adjacent or typical values', () => {
  assert.deepEqual(findRedFlags({ spo2: 90, heartRate: 40, respiratoryRate: 30, temperature: 36.7 }), []);
  assert.deepEqual(findRedFlags({ spo2: 98, heartRate: 150, respiratoryRate: 8, temperature: 39.4 }), []);
  assert.deepEqual(findRedFlags(VALID_BODY.readings), []);
  assert.deepEqual(findRedFlags(null), []);
});

test('returns the urgent message before calling the model', async () => {
  const calls = [];
  const { res, entries } = await runHandler(
    { ...VALID_BODY, readings: { ...VALID_BODY.readings, spo2: 88 } },
    { ai: fakeAi(VALID_SUMMARY, { calls }) }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res._json.urgent, true);
  assert.equal(res._json.language, 'en');
  assert.match(res._json.summary, /emergency services/i);
  assert.equal(res._json.redFlags.length, 1);
  assert.equal(res._json.label, VITALS_LABEL);
  assert.equal(calls.length, 0, 'the model must not be called for a red flag');
  assert.match(entries.log[0], /"redFlag":true/);
  assert.match(entries.log[0], /"spo2_low"/);
});

test('localizes the urgent message and never logs reading values', async () => {
  const { res, entries } = await runHandler(
    { ...VALID_BODY, language: 'ur', readings: { heartRate: 168 } },
    { ai: fakeAi(VALID_SUMMARY) }
  );

  assert.equal(res._json.urgent, true);
  assert.equal(res._json.summary, urgentCopy('ur').summary);
  assert.ok(!entries.log[0].includes('168'));
  assert.ok(!entries.log[0].includes('p@demo.demo'));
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

test('parses a valid summary', () => {
  const parsed = parseVitalsResponse(JSON.stringify(VALID_SUMMARY));
  assert.equal(parsed.summary, VALID_SUMMARY.summary);
  assert.equal(parsed.notableReadings.length, 2);
  assert.equal(parsed.whatToWatch, VALID_SUMMARY.whatToWatch);
  assert.equal(parsed.safetyNote, VALID_SUMMARY.safetyNote);
});

test('fills missing optional fields instead of failing', () => {
  const parsed = parseVitalsResponse(
    JSON.stringify({ summary: 'All supplied readings look typical.', notableReadings: 'none' })
  );
  assert.deepEqual(parsed.notableReadings, []);
  assert.match(parsed.whatToWatch, /No reading stands out/);
  assert.match(parsed.safetyNote, /not medical advice/i);
});

test('rejects empty, malformed and non-object model output', () => {
  for (const raw of ['', '   ', '{broken', 'Vitals look fine.', '[]', 'null', '7']) {
    assert.throws(() => parseVitalsResponse(raw), /vitals model|summary/i, JSON.stringify(raw));
  }
  assert.equal(VITALS_LABEL, 'AI summary of simulated data. Not medical advice.');
});

// ---------------------------------------------------------------------------
// Handler behaviour
// ---------------------------------------------------------------------------

test('returns the summary, label and metadata without logging values', async () => {
  const calls = [];
  const { res, entries } = await runHandler(VALID_BODY, { ai: fakeAi(VALID_SUMMARY, { calls }) });

  assert.equal(res.statusCode, 200);
  assert.equal(res._json.urgent, false);
  assert.equal(res._json.summary, VALID_SUMMARY.summary);
  assert.equal(res._json.label, VITALS_LABEL);
  assert.equal(res._json.meta.modelId, 'gemini-3.5-flash-lite');
  assert.equal(typeof res._json.meta.latencyMs, 'number');
  assert.equal(res.headers['Cache-Control'], 'no-store');

  const prompt = calls[0].contents.parts[0].text;
  assert.match(prompt, /Heart rate: 54 bpm/);

  assert.equal(entries.error.length, 0);
  assert.equal(entries.log.length, 1);
  assert.match(entries.log[0], /"event":"vitals_request"/);
  assert.ok(!entries.log[0].includes(VALID_SUMMARY.summary));
  assert.ok(!entries.log[0].includes('54 bpm'));
});

test('never forwards names or patient IDs to Gemini', async () => {
  const calls = [];
  const { res } = await runHandler(
    {
      ...VALID_BODY,
      patientName: 'Alex Morgan',
      patientId: '#NV-2847193',
      dob: '1994-06-12',
      readings: { ...VALID_BODY.readings, patientName: 'Alex Morgan' },
    },
    { ai: fakeAi(VALID_SUMMARY, { calls }) }
  );

  assert.equal(res.statusCode, 200);
  const prompt = calls[0].contents.parts[0].text;
  assert.ok(!prompt.includes('Alex Morgan'));
  assert.ok(!prompt.includes('#NV-2847193'));
  assert.ok(!prompt.includes('1994-06-12'));
});

test('returns 400 for invalid input before calling the model', async () => {
  const calls = [];
  const { res, entries } = await runHandler(
    { ...VALID_BODY, readings: {} },
    { ai: fakeAi(VALID_SUMMARY, { calls }) }
  );
  assert.equal(res.statusCode, 400);
  assert.match(res._json.error, /At least one vital sign reading/);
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
  assert.match(res._json.error, /Reference:/);
  assert.ok(!res._json.error.includes('broken json'));

  assert.equal(entries.log.length, 0);
  assert.equal(entries.error.length, 1);
  assert.match(entries.error[0], /"event":"vitals_error"/);
  assert.match(entries.error[0], /"errorCode":"malformed_json"/);
});

test('returns 503 with a safe code when the model has no summary', async () => {
  const { res, entries } = await runHandler(VALID_BODY, {
    ai: fakeAi({ notableReadings: ['Heart rate normal.'], whatToWatch: '', safetyNote: '' }),
  });

  assert.equal(res.statusCode, 503);
  assert.equal(entries.error.length, 1);
  assert.match(entries.error[0], /"errorCode":"missing_summary"/);
});

test('never logs raw provider error text', async () => {
  const ai = {
    models: {
      generateContent: async () => {
        throw new Error('Upstream echoed heart rate 54 and spo2 98');
      },
    },
  };

  const { res, entries } = await runHandler(VALID_BODY, { ai });

  assert.equal(res.statusCode, 503);
  assert.equal(entries.error.length, 1);
  assert.match(entries.error[0], /"errorCode":"model_call_failed"/);
  assert.ok(!entries.error[0].includes('Upstream echoed'));
  assert.ok(!entries.error[0].includes('spo2 98'));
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
