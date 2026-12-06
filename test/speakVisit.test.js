import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SPEAK_VISIT_LANGUAGE_CODES,
  createSpeakVisitFlow,
  runSpeakVisitFlow,
  runSpeakVisitStep,
  setStepResult,
  setStepRunning,
  soapNoteText,
  speakLanguageMeta,
  startDictation,
} from '../src/lib/speakVisit.js';
import { buildSoapSystemInstruction } from '../server/prompt.js';

const TRANSCRIPT = 'Two weeks of right knee pain on downhill runs. Ober test positive on the right.';

const SOAP_NOTE = {
  subjective: 'Right knee pain on downhill runs for two weeks.',
  objective: 'Right Ober test positive.',
  assessment: 'Consider right iliotibial band friction syndrome.',
  plan: 'Hip strengthening, easy running, review in three weeks.',
};

const SOAP_DATA = {
  note: SOAP_NOTE,
  label: 'AI draft. The clinician must review and edit before saving.',
  meta: { modelId: 'gemini-3.5-flash-lite' },
};

const CODING_DATA = {
  icd10: [{ code: 'M76.31', description: 'Iliotibial band syndrome', confidence: 'high', reason: 'right knee pain' }],
  cpt: [{ code: '99214', description: 'Office visit', confidence: 'medium', reason: 'visit documented' }],
  documentationGaps: [],
};

const SUMMARY_DATA = {
  summary: 'Your knee hurts on the outside during long downhills.',
  whenToSeekUrgentHelp: 'Call your doctor if you cannot put weight on the knee.',
};

function makeFetch(handlers = {}) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ url, body });
    const handler = handlers[url];
    const result = typeof handler === 'function' ? handler(body, calls) : handler;
    if (result instanceof Error) throw result;
    if (!result) {
      return { ok: true, status: 200, json: async () => ({}) };
    }
    const status = result.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => result.body ?? {},
    };
  };
  return { fetchImpl, calls };
}

// ---------------------------------------------------------------------------
// Language and transcript helpers
// ---------------------------------------------------------------------------

test('offers English, Urdu and Punjabi with their speech codes', () => {
  assert.deepEqual(SPEAK_VISIT_LANGUAGE_CODES, ['en', 'ur', 'pa']);
  assert.equal(speakLanguageMeta('ur').speech, 'ur-PK');
  assert.equal(speakLanguageMeta('pa').speech, 'pa-IN');
  assert.equal(speakLanguageMeta('xx').code, 'en');
});

test('SOAP text fills missing sections with "not provided"', () => {
  const text = soapNoteText({ subjective: 'Pain.', objective: '  ', assessment: null });
  assert.match(text, /Subjective: Pain\./);
  assert.match(text, /Objective: not provided/);
  assert.match(text, /Assessment: not provided/);
  assert.match(text, /Plan: not provided/);
});

test('the SOAP prompt asks for an English record when dictation is Urdu or Punjabi', () => {
  const english = buildSoapSystemInstruction('en');
  assert.ok(!/dictated in/i.test(english));
  for (const language of ['ur', 'pa']) {
    const prompt = buildSoapSystemInstruction(language);
    assert.ok(prompt.startsWith(english), language);
    assert.match(prompt, /Write the entire SOAP note in English for the medical record/);
  }
});

// ---------------------------------------------------------------------------
// Step chaining
// ---------------------------------------------------------------------------

test('the full flow runs SOAP note, code suggestions and patient summary in order', async () => {
  const seen = [];
  const { fetchImpl, calls } = makeFetch({
    '/api/ai/soap': { body: SOAP_DATA },
    '/api/ai/coding': { body: CODING_DATA },
    '/api/ai/patient-summary': { body: SUMMARY_DATA },
  });

  const results = await runSpeakVisitFlow({
    transcript: TRANSCRIPT,
    language: 'ur',
    fetchImpl,
    onStepStart: (id) => seen.push(`start:${id}`),
    onStep: (id, result) => seen.push(`${id}:${result.status}`),
  });

  assert.deepEqual(
    calls.map((call) => call.url),
    ['/api/ai/soap', '/api/ai/coding', '/api/ai/patient-summary']
  );
  assert.deepEqual(seen, [
    'start:soap',
    'soap:done',
    'start:coding',
    'coding:done',
    'start:summary',
    'summary:done',
  ]);

  // The language travels with the SOAP request so the note is written in English.
  assert.deepEqual(calls[0].body, { visitDetails: TRANSCRIPT, language: 'ur' });
  // Coding works from the generated note, not the raw transcript.
  assert.match(calls[1].body.note, /Subjective: Right knee pain/);
  assert.match(calls[1].body.note, /Plan: Hip strengthening/);
  assert.ok(!calls[1].body.note.includes('Ober test positive on the right.'));
  // The summary is written in the chosen language from the same note.
  assert.equal(calls[2].body.language, 'ur');
  assert.match(calls[2].body.note, /Assessment: Consider right iliotibial/);

  assert.equal(results.soap.status, 'done');
  assert.equal(results.coding.status, 'done');
  assert.equal(results.summary.status, 'done');
  assert.equal(results.summary.data.summary, SUMMARY_DATA.summary);
});

test('English dictation still asks for the SOAP note with language en', async () => {
  const { fetchImpl, calls } = makeFetch({ '/api/ai/soap': { body: SOAP_DATA } });
  await runSpeakVisitStep('soap', { transcript: TRANSCRIPT, language: 'en', fetchImpl });
  assert.deepEqual(calls[0].body, { visitDetails: TRANSCRIPT, language: 'en' });
});

test('a failed step is reported and can be retried on its own', async () => {
  let codingAttempts = 0;
  const { fetchImpl, calls } = makeFetch({
    '/api/ai/soap': { body: SOAP_DATA },
    '/api/ai/coding': () => {
      codingAttempts += 1;
      if (codingAttempts === 1) {
        return { status: 503, body: { error: 'The coding assistant is temporarily unavailable.' } };
      }
      return { body: CODING_DATA };
    },
    '/api/ai/patient-summary': { body: SUMMARY_DATA },
  });

  const results = await runSpeakVisitFlow({
    transcript: TRANSCRIPT,
    language: 'en',
    fetchImpl,
  });

  assert.equal(results.soap.status, 'done');
  assert.equal(results.coding.status, 'error');
  assert.match(results.coding.error, /temporarily unavailable/);
  // The other steps still ran.
  assert.equal(results.summary.status, 'done');

  const callsBeforeRetry = calls.length;
  const retry = await runSpeakVisitStep('coding', {
    transcript: TRANSCRIPT,
    language: 'en',
    soapNote: results.soap.data.note,
    fetchImpl,
  });

  assert.equal(retry.status, 'done');
  assert.equal(retry.data.cpt[0].code, '99214');
  const retryCalls = calls.slice(callsBeforeRetry);
  assert.deepEqual(
    retryCalls.map((call) => call.url),
    ['/api/ai/coding']
  );
});

test('when the SOAP step fails, the dependent steps wait and can be retried after it succeeds', async () => {
  let soapAttempts = 0;
  const { fetchImpl, calls } = makeFetch({
    '/api/ai/soap': () => {
      soapAttempts += 1;
      if (soapAttempts === 1) return { status: 503, body: { error: 'The SOAP engine is down.' } };
      return { body: SOAP_DATA };
    },
    '/api/ai/coding': { body: CODING_DATA },
  });

  const results = await runSpeakVisitFlow({ transcript: TRANSCRIPT, language: 'en', fetchImpl });

  assert.equal(results.soap.status, 'error');
  assert.equal(results.coding.status, 'blocked');
  assert.equal(results.summary.status, 'blocked');
  assert.deepEqual(
    calls.map((call) => call.url),
    ['/api/ai/soap']
  );

  const retriedSoap = await runSpeakVisitStep('soap', {
    transcript: TRANSCRIPT,
    language: 'en',
    fetchImpl,
  });
  assert.equal(retriedSoap.status, 'done');

  const retriedCoding = await runSpeakVisitStep('coding', {
    transcript: TRANSCRIPT,
    language: 'en',
    soapNote: retriedSoap.data.note,
    fetchImpl,
  });
  assert.equal(retriedCoding.status, 'done');
  assert.deepEqual(
    calls.map((call) => call.url),
    ['/api/ai/soap', '/api/ai/soap', '/api/ai/coding']
  );
});

test('an empty transcript fails the SOAP step without calling the API', async () => {
  const { fetchImpl, calls } = makeFetch();
  const result = await runSpeakVisitStep('soap', { transcript: '   ', fetchImpl });
  assert.equal(result.status, 'error');
  assert.match(result.error, /transcript is empty/);
  assert.equal(calls.length, 0);
});

test('a session-timeout response gets a readable retry message', async () => {
  const { fetchImpl } = makeFetch({ '/api/ai/soap': { status: 401, body: {} } });
  const result = await runSpeakVisitStep('soap', { transcript: TRANSCRIPT, fetchImpl });
  assert.equal(result.status, 'error');
  assert.match(result.error, /session has expired/);
});

test('step state helpers keep earlier step data when another step changes', () => {
  let flow = createSpeakVisitFlow();
  flow = setStepRunning(flow, 'soap');
  assert.equal(flow.steps.soap.status, 'running');

  flow = setStepResult(flow, 'soap', { status: 'done', data: SOAP_DATA });
  flow = setStepRunning(flow, 'coding');
  assert.equal(flow.steps.soap.status, 'done');
  assert.equal(flow.steps.soap.data, SOAP_DATA);
  assert.equal(flow.steps.coding.status, 'running');

  flow = setStepResult(flow, 'coding', { status: 'error', error: 'Boom.' });
  assert.equal(flow.steps.coding.status, 'error');
  assert.equal(flow.steps.coding.error, 'Boom.');
});

// ---------------------------------------------------------------------------
// Microphone fallback
// ---------------------------------------------------------------------------

test('dictation falls back with a message when speech recognition is missing', () => {
  const errors = [];
  const session = startDictation({
    win: {},
    language: 'ur',
    onError: (message, reason) => errors.push({ message, reason }),
  });

  assert.equal(session.ok, false);
  assert.equal(session.reason, 'unavailable');
  assert.match(session.message, /type the transcript instead/);
  assert.deepEqual(errors, [{ message: session.message, reason: 'unavailable' }]);
});

test('dictation falls back when the recognition constructor or start throws', () => {
  class BrokenConstructor {
    constructor() {
      throw new Error('blocked');
    }
  }
  class BrokenStart {
    constructor() {
      this.lang = '';
    }
    start() {
      throw new Error('denied');
    }
  }

  for (const win of [{ SpeechRecognition: BrokenConstructor }, { webkitSpeechRecognition: BrokenStart }]) {
    const errors = [];
    const session = startDictation({ win, onError: (message) => errors.push(message) });
    assert.equal(session.ok, false);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /type the transcript instead/);
  }
});

test('dictation uses the chosen language and returns final speech to the transcript', () => {
  class FakeRecognition {
    constructor() {
      FakeRecognition.instance = this;
      this.started = false;
      this.stopped = false;
    }
    start() {
      this.started = true;
      this.onstart?.();
    }
    stop() {
      this.stopped = true;
    }
  }

  let started = 0;
  const heard = [];
  const session = startDictation({
    win: { SpeechRecognition: FakeRecognition },
    language: 'ur',
    onStart: () => {
      started += 1;
    },
    onTranscript: (result) => heard.push(result),
  });

  const recognition = FakeRecognition.instance;
  assert.equal(session.ok, true);
  assert.equal(started, 1);
  assert.equal(recognition.lang, 'ur-PK');

  recognition.onresult({
    resultIndex: 0,
    results: [
      [{ transcript: 'گھٹنے میں درد' }],
      Object.assign([{ transcript: 'دو ہفتے سے' }], { isFinal: true }),
    ],
  });

  assert.equal(heard[0].interimText, 'گھٹنے میں درد');
  assert.equal(heard[0].finalText, 'دو ہفتے سے');

  session.stop();
  assert.equal(recognition.stopped, true);
});

test('an unsupported dictation language shows a language-specific message', () => {
  class FakeRecognition {
    constructor() {
      FakeRecognition.instance = this;
    }
    start() {}
    stop() {}
  }

  const errors = [];
  const session = startDictation({
    win: { SpeechRecognition: FakeRecognition },
    language: 'pa',
    onError: (message) => errors.push(message),
  });
  assert.equal(session.ok, true);

  FakeRecognition.instance.onerror({ error: 'language-not-supported' });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Punjabi/);
  assert.match(errors[0], /type the transcript instead/);
});

test('a denied microphone reports a fallback message instead of throwing', () => {
  class FakeRecognition {
    constructor() {
      FakeRecognition.instance = this;
    }
    start() {}
    stop() {}
  }

  const errors = [];
  startDictation({ win: { SpeechRecognition: FakeRecognition }, onError: (m) => errors.push(m) });
  FakeRecognition.instance.onerror({ error: 'not-allowed' });

  assert.equal(errors.length, 1);
  assert.match(errors[0], /type the transcript instead/);
});
