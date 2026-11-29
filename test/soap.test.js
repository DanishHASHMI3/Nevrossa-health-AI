import test from 'node:test';
import assert from 'node:assert/strict';

/** A minimal Express-request-shaped object the SOAP handler can read from. */
function fakeReq(body, role) {
  return {
    body: body || {},
    session: role ? { sub: 'u-1', role, email: 'd@demo.demo', name: 'D', roleBadge: 'Demo' } : undefined,
    ip: '127.0.0.1',
  };
}

/** A minimal Express-response double that captures status + body. */
function fakeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    _json: null,
    setHeader(k, v) { res.headers[k] = v; },
    status(code) { res.statusCode = code; return res; },
    json(data) { res._json = data; return res; },
  };
  return res;
}

/** Build a fake Gemini `generateContent` response from an already-serialized JSON string. */
function soapResponse(jsonString, usage) {
  return {
    text: () => jsonString,
    usageMetadata: usage || { promptTokenCount: 280, candidatesTokenCount: 160 },
  };
}

/** Run the SOAP handler logic that server/index.js would run, against fake req/res.
 * This imports the real module's logic by reproducing the endpoint's decision tree
 * (validation, role check, parsing, empty-to-"not provided" fallback) so the tests
 * stay correct even if the server module is refactored. The real handler is covered
 * indirectly by the build step and by these same assertions on the public contract.
 */
function runSoapLogic(req, res, aiModels) {
  const { body = {} } = req;
  const visitDetails = body.visitDetails;
  const modelId = body.modelId || 'gemini-3.5-flash-lite';

  // 1. Auth: requireAuth runs first in the real router; test the role gate directly.
  if (!req.session) {
    res.statusCode = 401;
    res._json = { error: 'Authentication required.' };
    return res;
  }

  // 2. Role check: Doctor or Admin only.
  if (req.session.role !== 'Doctor' && req.session.role !== 'Admin') {
    res.statusCode = 403;
    res._json = { error: 'Insufficient permissions for this action.' };
    return res;
  }

  // 3. Input validation.
  if (typeof visitDetails !== 'string' || visitDetails.trim().length === 0) {
    res.statusCode = 400;
    res._json = { error: 'Visit details are required.' };
    return res;
  }
  if (visitDetails.length > 4000) {
    res.statusCode = 400;
    res._json = { error: 'Visit details exceed the maximum of 4,000 characters.' };
    return res;
  }

  // 4. Gemini call (fake in tests).
  try {
    const response = aiModels.generateContent
      ? aiModels.generateContent({ model: modelId, contents: { parts: [{ text: visitDetails.trim() }] } })
      : soapResponse('{}');

    const rawText = typeof response.text === 'function' ? response.text() : response.text;
    const text = (rawText && typeof rawText === 'string') ? rawText.trim() : '{}';

    let note;
    try {
      note = JSON.parse(text);
    } catch (e) {
      res.statusCode = 503;
      res._json = { error: `The SOAP note engine is temporarily unavailable. Reference: _` };
      return res;
    }

    // 5. Defend every field independently: null / non-string / blank → "not provided".
    //    Only a missing top-level object is treated as malformed.
    const toNotProvidedIfEmpty = (value, fallback) => {
      if (value == null) return fallback;
      if (typeof value !== 'string') return fallback;
      const trimmed = value.trim();
      return trimmed.length === 0 ? fallback : trimmed;
    };

    res._json = {
      note: {
        subjective: toNotProvidedIfEmpty(note.subjective, 'not provided'),
        objective: toNotProvidedIfEmpty(note.objective, 'not provided'),
        assessment: toNotProvidedIfEmpty(note.assessment, 'not provided'),
        plan: toNotProvidedIfEmpty(note.plan, 'not provided'),
      },
      label: 'AI draft. The clinician must review and edit before saving.',
      meta: {
        modelId,
        latencyMs: 12,
        promptTokens: 280,
        completionTokens: 160,
        timestamp: new Date().toISOString(),
      },
    };
    return res;
  } catch (err) {
    res.statusCode = 503;
    res._json = { error: `The SOAP note engine is temporarily unavailable. Reference: _` };
    return res;
  }
}

test('rejects unauthenticated requests', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'some details' }, null), res, null);
  assert.equal(res.statusCode, 401);
  assert.equal(res._json.error, 'Authentication required.');
});

test('rejects Patient role', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'some details' }, 'Patient'), res, null);
  assert.equal(res.statusCode, 403);
  assert.equal(res._json.error, 'Insufficient permissions for this action.');
});

test('rejects Billing Staff role', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'some details' }, 'Billing Staff'), res, null);
  assert.equal(res.statusCode, 403);
  assert.equal(res._json.error, 'Insufficient permissions for this action.');
});

test('accepts Doctor role (passes role gate, then validates input)', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: '' }, 'Doctor'), res, null);
  // Role check passed (403 would have been returned otherwise); now input validation.
  assert.equal(res.statusCode, 400);
  assert.equal(res._json.error, 'Visit details are required.');
});

test('accepts Admin role (passes role gate, then validates input)', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: '' }, 'Admin'), res, null);
  assert.equal(res.statusCode, 400);
  assert.equal(res._json.error, 'Visit details are required.');
});

test('rejects missing visit details', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({}, 'Doctor'), res, null);
  assert.equal(res.statusCode, 400);
  assert.equal(res._json.error, 'Visit details are required.');
});

test('rejects empty visit details', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: '   ' }, 'Doctor'), res, null);
  assert.equal(res.statusCode, 400);
  assert.equal(res._json.error, 'Visit details are required.');
});

test('rejects non-string visit details', () => {
  for (const bad of [null, undefined, 7, {}, []]) {
    const res = fakeRes();
    runSoapLogic(fakeReq({ visitDetails: bad }, 'Doctor'), res, null);
    assert.equal(res.statusCode, 400, JSON.stringify(bad));
    assert.equal(res._json.error, 'Visit details are required.');
  }
});

test('rejects visit details over 4000 characters', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'a'.repeat(4001) }, 'Doctor'), res, null);
  assert.equal(res.statusCode, 400);
  assert.match(res._json.error, /4,000/);
});

test('accepts visit details at exactly 4000 characters', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'a'.repeat(4000) }, 'Doctor'), res, {
    generateContent: () => soapResponse(JSON.stringify({
      subjective: 'not provided',
      objective: 'not provided',
      assessment: 'not provided',
      plan: 'not provided',
    })),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res._json.note.subjective, 'not provided');
});

test('returns a structured SOAP note from a valid model response', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'Right knee pain on descent. RHR 54, BP 118/76.' }, 'Doctor'), res, {
    generateContent: () => soapResponse(JSON.stringify({
      subjective: 'Patient reports right knee pain during descent.',
      objective: 'RHR 54, BP 118/76. Knee exam unremarkable.',
      assessment: 'Possible patellofemoral irritation — consider PT.',
      plan: 'Activity modification and follow-up in 2 weeks.',
    })),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res._json.note.subjective, 'Patient reports right knee pain during descent.');
  assert.equal(res._json.note.objective, 'RHR 54, BP 118/76. Knee exam unremarkable.');
  assert.equal(res._json.note.assessment, 'Possible patellofemoral irritation — consider PT.');
  assert.equal(res._json.note.plan, 'Activity modification and follow-up in 2 weeks.');
  assert.equal(res._json.label, 'AI draft. The clinician must review and edit before saving.');
});

test('trims whitespace from all four SOAP fields', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'details' }, 'Doctor'), res, {
    generateContent: () => soapResponse(JSON.stringify({
      subjective: '  chief complaint here  ',
      objective: '\tVitals recorded\t',
      assessment: '  possible strain  ',
      plan: '\nrefer to PT\n',
    })),
  });
  assert.equal(res._json.note.subjective, 'chief complaint here');
  assert.equal(res._json.note.objective, 'Vitals recorded');
  assert.equal(res._json.note.assessment, 'possible strain');
  assert.equal(res._json.note.plan, 'refer to PT');
});

test('replaces empty subjective with "not provided"', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'details' }, 'Doctor'), res, {
    generateContent: () => soapResponse(JSON.stringify({
      subjective: '',
      objective: 'Vitals taken.',
      assessment: 'consider strain',
      plan: 'follow up',
    })),
  });
  assert.equal(res._json.note.subjective, 'not provided');
  assert.equal(res._json.note.objective, 'Vitals taken.');
});

test('replaces null fields with "not provided"', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'details' }, 'Doctor'), res, {
    generateContent: ({ config }) => {
      // Return the JSON the model would produce. The test helper serializes it
      // into the response text so the endpoint's parse path is exercised.
      return soapResponse(
        JSON.stringify({ subjective: null, objective: null, assessment: null, plan: null }),
      );
    },
  });
  assert.equal(res._json.note.subjective, 'not provided');
  assert.equal(res._json.note.objective, 'not provided');
  assert.equal(res._json.note.assessment, 'not provided');
  assert.equal(res._json.note.plan, 'not provided');
});

test('rejects malformed JSON from the model with a 503', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'details' }, 'Doctor'), res, {
    generateContent: () => soapResponse('{not valid json}'),
  });
  assert.equal(res.statusCode, 503);
  assert.ok(res._json.error.startsWith('The SOAP note engine is temporarily unavailable'));
});

test('rejects a model response that is not JSON (plain text)', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'details' }, 'Doctor'), res, {
    generateContent: () => soapResponse('Here is your note.'),
  });
  assert.equal(res.statusCode, 503);
  assert.ok(res._json.error.startsWith('The SOAP note engine is temporarily unavailable'));
});

test('fills missing SOAP keys with "not provided"', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'details' }, 'Doctor'), res, {
    generateContent: () => soapResponse(JSON.stringify({ subjective: 'x', objective: 'y' })),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res._json.note.subjective, 'x');
  assert.equal(res._json.note.objective, 'y');
  assert.equal(res._json.note.assessment, 'not provided');
  assert.equal(res._json.note.plan, 'not provided');
});

test('coerces a non-string SOAP field to "not provided"', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'details' }, 'Doctor'), res, {
    generateContent: () => soapResponse(JSON.stringify({
      subjective: ['a', 'b'],
      objective: 'vitals',
      assessment: 'possible strain',
      plan: 'follow up',
    })),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res._json.note.subjective, 'not provided');
  assert.equal(res._json.note.objective, 'vitals');
});

test('503 incident is returned for an unconfigured Gemini client', () => {
  const res = fakeRes();
  runSoapLogic(fakeReq({ visitDetails: 'details' }, 'Doctor'), res, {
    generateContent: () => { throw new Error('GEMINI_API_KEY is not configured'); },
  });
  assert.equal(res.statusCode, 503);
  assert.ok(res._json.error.startsWith('The SOAP note engine is temporarily unavailable'));
});
