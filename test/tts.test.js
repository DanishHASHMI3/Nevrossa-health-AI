import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_TTS_TEXT_LENGTH,
  createTtsHandler,
  splitForSpeech,
  toWavBuffer,
  validateTtsRequest,
} from '../server/tts.js';

const quietLogger = { log() {}, error() {} };

/** Keeps the Gemini-path tests offline. */
const noFreeVoice = async () => null;

function fakeRes() {
  const res = {
    headers: {},
    statusCode: 200,
    body: null,
    jsonBody: null,
    ended: false,
    setHeader(key, value) {
      res.headers[key.toLowerCase()] = value;
    },
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(payload) {
      res.jsonBody = payload;
      res.ended = true;
      return res;
    },
    end(payload) {
      res.body = payload ?? null;
      res.ended = true;
    },
  };
  return res;
}

/** 24kHz mono 16-bit PCM, as Gemini returns before we add a WAV header. */
const PCM_MIME = 'audio/L16;codec=pcm;rate=24000';
const pcmBase64 = Buffer.alloc(4800, 1).toString('base64');

function fakeAi({ failModels = {}, audioBytes = pcmBase64 } = {}) {
  const calls = [];
  return {
    calls,
    models: {
      async generateContent({ model }) {
        calls.push(model);
        if (failModels[model]) {
          throw Object.assign(new Error(failModels[model] === 429 ? 'quota exceeded' : 'unavailable'), {
            status: failModels[model],
          });
        }
        return {
          candidates: [
            { content: { parts: [{ inlineData: { data: audioBytes, mimeType: PCM_MIME } }] } },
          ],
        };
      },
    },
  };
}

test('validateTtsRequest accepts a normal request', () => {
  const parsed = validateTtsRequest({ text: '  Hello there.  ', language: 'ur' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.text, 'Hello there.');
  assert.equal(parsed.language, 'ur');
});

test('validateTtsRequest rejects empty text, bad language and oversized text', () => {
  assert.equal(validateTtsRequest({ text: '' }).ok, false);
  assert.equal(validateTtsRequest({ text: 'hi', language: 'auto' }).ok, false);
  assert.equal(validateTtsRequest({ text: 'hi', language: 'fr' }).ok, false);
  assert.equal(validateTtsRequest({ text: 'a'.repeat(MAX_TTS_TEXT_LENGTH + 1) }).ok, false);
  assert.equal(validateTtsRequest(null).ok, false);
});

test('toWavBuffer wraps raw PCM in a RIFF/WAVE header', () => {
  const wav = toWavBuffer(Buffer.from([1, 2, 3, 4]), PCM_MIME);
  assert.equal(wav.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wav.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(wav.readUInt32LE(24), 24000, 'sample rate');
  assert.equal(wav.readUInt16LE(22), 1, 'mono');
  assert.equal(wav.readUInt16LE(34), 16, '16-bit');
  assert.equal(wav.readUInt32LE(40), 4, 'data length');
  assert.deepEqual([...wav.subarray(44)], [1, 2, 3, 4]);
});

test('toWavBuffer leaves an existing WAV file untouched', () => {
  const original = Buffer.alloc(64);
  original.write('RIFF', 0, 'ascii');
  const result = toWavBuffer(original, 'audio/wav');
  assert.equal(result, original);
});

test('the TTS handler returns playable WAV audio', async () => {
  const ai = fakeAi();
  const handler = createTtsHandler({
    getAi: () => ai,
    logger: quietLogger,
    freeSynthesizer: noFreeVoice,
  });
  const res = fakeRes();

  await handler({ body: { text: 'میرے سینے میں درد ہے', language: 'ur' } }, res);

  assert.equal(res.ended, true);
  assert.equal(res.headers['content-type'], 'audio/wav');
  assert.equal(res.body.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(Number(res.headers['content-length']), res.body.length);
  assert.deepEqual(ai.calls, ['gemini-3.8-flash-tts']);
});

test('the TTS handler falls back to the next model and caches the audio', async () => {
  const ai = fakeAi({ failModels: { 'gemini-3.8-flash-tts': 429 } });
  const handler = createTtsHandler({
    getAi: () => ai,
    logger: quietLogger,
    freeSynthesizer: noFreeVoice,
  });

  const first = fakeRes();
  await handler({ body: { text: 'Leichte Kopfschmerzen', language: 'de' } }, first);
  assert.equal(first.headers['content-type'], 'audio/wav');
  assert.deepEqual(ai.calls, ['gemini-3.8-flash-tts', 'gemini-2.5-flash-preview-tts']);

  // Second identical request is served from cache, with no more model calls.
  const second = fakeRes();
  await handler({ body: { text: 'Leichte Kopfschmerzen', language: 'de' } }, second);
  assert.equal(second.headers['content-type'], 'audio/wav');
  assert.equal(ai.calls.length, 2);
});

test('the TTS handler reports quota exhaustion without audio', async () => {
  const ai = fakeAi({
    failModels: { 'gemini-3.8-flash-tts': 429, 'gemini-2.5-flash-preview-tts': 429 },
  });
  const handler = createTtsHandler({
    getAi: () => ai,
    logger: quietLogger,
    freeSynthesizer: noFreeVoice,
  });
  const res = fakeRes();

  await handler({ body: { text: 'ਸਿਰ ਦਰਦ', language: 'pa' } }, res);

  assert.equal(res.statusCode, 429);
  assert.match(res.jsonBody.error, /limit/i);
});

test('splitForSpeech keeps chunks short and never splits words', () => {
  const text = 'میرے سینے میں درد ہے۔ مجھے دو دن سے بخار بھی ہے۔ کیا مجھے ڈاکٹر سے ملنا چاہیے؟';
  const chunks = splitForSpeech(text, 40);
  assert.ok(chunks.length > 1);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 40, `chunk too long: ${chunk.length}`);
  }
  assert.equal(chunks.join(' '), text);
});

test('the TTS handler prefers the uncapped free voice and skips Gemini', async () => {
  const ai = fakeAi();
  const calls = [];
  const handler = createTtsHandler({
    getAi: () => ai,
    logger: quietLogger,
    freeSynthesizer: async (text, language) => {
      calls.push([language, text]);
      return { buffer: Buffer.from([0xff, 0xfb, 0x90, 0x00]), mimeType: 'audio/mpeg' };
    },
  });

  const res = fakeRes();
  await handler({ body: { text: 'ਮੇਰਾ ਸਿਰ ਦੁਖਦਾ ਹੈ', language: 'pa' } }, res);

  assert.equal(res.ended, true);
  assert.equal(res.headers['content-type'], 'audio/mpeg');
  assert.deepEqual(calls, [['pa', 'ਮੇਰਾ ਸਿਰ ਦੁਖਦਾ ਹੈ']]);
  assert.deepEqual(ai.calls, []);
});

test('the TTS handler falls back to Gemini when the free voice fails', async () => {
  const ai = fakeAi();
  const handler = createTtsHandler({
    getAi: () => ai,
    logger: quietLogger,
    freeSynthesizer: async () => {
      throw new Error('blocked');
    },
  });

  const res = fakeRes();
  await handler({ body: { text: 'Guten Tag', language: 'de' } }, res);

  assert.equal(res.headers['content-type'], 'audio/wav');
  assert.deepEqual(ai.calls, ['gemini-3.8-flash-tts']);
});

test('the TTS handler rejects invalid input with 400', async () => {
  const handler = createTtsHandler({
    getAi: () => fakeAi(),
    logger: quietLogger,
    freeSynthesizer: noFreeVoice,
  });
  const res = fakeRes();

  await handler({ body: { text: '', language: 'en' } }, res);

  assert.equal(res.statusCode, 400);
  assert.ok(res.jsonBody.error);
});
