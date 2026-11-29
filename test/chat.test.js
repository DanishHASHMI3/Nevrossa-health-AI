import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CHAT_TIMEOUT_MS,
  MAX_HISTORY_CHARS,
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_LENGTH,
  buildContents,
  buildSystemPrompt,
  createChatHandler,
  detectLanguage,
  detectRedFlag,
  validateChatRequest,
} from '../server/chat.js';

/** Minimal Express response double that records streamed NDJSON events. */
function fakeRes() {
  const res = {
    headers: {},
    chunks: [],
    writableEnded: false,
    destroyed: false,
    setHeader(key, value) {
      res.headers[key] = value;
    },
    flushHeaders() {},
    write(chunk) {
      res.chunks.push(String(chunk));
      return true;
    },
    end() {
      res.writableEnded = true;
    },
    on() {},
  };
  res.events = () =>
    res.chunks
      .join('')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  return res;
}

const quietLogger = { log() {}, error() {} };

test('detectRedFlag finds chest pain in each supported language', () => {
  const samples = [
    'I have crushing chest pain',
    'mere seene mein dard ho raha hai',
    'میرے سینے میں شدید درد ہے',
    'मेरे सीने में दर्द है',
    'Ich habe starke Brustschmerzen',
    'ਮੇਰੀ ਛਾਤੀ ਵਿੱਚ ਦਰਦ ਹੈ',
  ];
  for (const sample of samples) {
    assert.equal(detectRedFlag(sample), 'chestPain', sample);
  }
});

test('detectRedFlag finds breathing emergencies', () => {
  const samples = [
    "I can't breathe",
    'meri saans nahi aa rahi',
    'سانس لینے میں بہت تکلیف ہے',
    'मुझे सांस लेने में तकलीफ है',
    'Ich habe Atemnot',
    'ਮੈਨੂੰ ਸਾਹ ਲੈਣ ਵਿੱਚ ਤਕਲੀਫ਼ ਹੈ',
  ];
  for (const sample of samples) {
    assert.equal(detectRedFlag(sample), 'breathing', sample);
  }
});

test('detectRedFlag finds stroke signs', () => {
  const samples = [
    'my face is drooping on one side',
    'mujhe falij ho gaya hai',
    'میرا منہ ٹیڑھا ہو گیا ہے',
    'मेरा मुँह टेढ़ा हो गया है',
    'Ich glaube ich habe einen Schlaganfall',
    'ਮੇਰਾ ਮੂੰਹ ਟੇਢਾ ਹੋ ਗਿਆ ਹੈ',
  ];
  for (const sample of samples) {
    assert.equal(detectRedFlag(sample), 'stroke', sample);
  }
});

test('detectRedFlag finds severe bleeding', () => {
  const samples = [
    'the bleeding won’t stop and blood is spurting out',
    'bahut zyada khoon beh raha hai',
    'بہت زیادہ خون بہہ رہا ہے',
    'बहुत खून बह रहा है',
    'Ich habe eine starke Blutung',
    'ਬਹੁਤ ਖੂਨ ਵਹਿ ਰਿਹਾ ਹੈ',
  ];
  for (const sample of samples) {
    assert.equal(detectRedFlag(sample), 'severeBleeding', sample);
  }
});

test('detectRedFlag finds suicidal thoughts', () => {
  const samples = [
    'I want to end my life',
    'main khudkushi karna chahta hoon',
    'میں خودکشی کرنا چاہتا ہوں',
    'मैं आत्महत्या करना चाहता हूँ',
    'Ich denke an Suizid',
    'ਮੈਂ ਖੁਦਕੁਸ਼ੀ ਕਰਨਾ ਚਾਹੁੰਦਾ ਹਾਂ',
  ];
  for (const sample of samples) {
    assert.equal(detectRedFlag(sample), 'selfHarm', sample);
  }
});

test('detectRedFlag ignores ordinary non-emergency questions', () => {
  const samples = [
    'How much water should I drink every day?',
    'What foods are high in iron?',
    'mere ghutne mein halka dard hai',
    'Was kann ich gegen leichte Kopfschmerzen tun?',
    'How do I book a routine appointment?',
    '',
  ];
  for (const sample of samples) {
    assert.equal(detectRedFlag(sample), null, sample);
  }
});

test('detectRedFlag tolerates non-string input', () => {
  assert.equal(detectRedFlag(null), null);
  assert.equal(detectRedFlag(undefined), null);
  assert.equal(detectRedFlag(42), null);
});

test('detectLanguage honours an explicit language, otherwise detects the script', () => {
  assert.equal(detectLanguage('hello', 'de'), 'de');
  assert.equal(detectLanguage('hello', 'auto'), 'en');
  assert.equal(detectLanguage('مجھے مدد چاہیے'), 'ur');
  assert.equal(detectLanguage('मुझे मदद चाहिए'), 'hi');
  assert.equal(detectLanguage('ਮੈਨੂੰ ਮਦਦ ਚਾਹੀਦੀ ਹੈ'), 'pa');
  assert.equal(detectLanguage('Ich habe Kopfschmerzen'), 'de');
});

test('validateChatRequest accepts a normal message', () => {
  const result = validateChatRequest({
    message: '  What should I eat for breakfast?  ',
    language: 'en',
    history: [{ role: 'user', text: 'Hi' }, { role: 'model', text: 'Hello' }],
  });
  assert.equal(result.ok, true);
  assert.equal(result.message, 'What should I eat for breakfast?');
  assert.equal(result.language, 'en');
  assert.deepEqual(result.history, [
    { role: 'user', text: 'Hi' },
    { role: 'model', text: 'Hello' },
  ]);
});

test('validateChatRequest defaults to auto language and empty history', () => {
  const result = validateChatRequest({ message: 'Hello' });
  assert.equal(result.ok, true);
  assert.equal(result.language, 'auto');
  assert.deepEqual(result.history, []);
});

test('validateChatRequest rejects missing, empty and non-string messages', () => {
  for (const body of [undefined, null, {}, { message: '' }, { message: '   ' }, { message: 7 }, { message: {} }]) {
    const result = validateChatRequest(body);
    assert.equal(result.ok, false, JSON.stringify(body));
    assert.ok(result.error);
  }
});

test('validateChatRequest enforces the message length cap', () => {
  const atLimit = validateChatRequest({ message: 'a'.repeat(MAX_MESSAGE_LENGTH) });
  assert.equal(atLimit.ok, true);

  const overLimit = validateChatRequest({ message: 'a'.repeat(MAX_MESSAGE_LENGTH + 1) });
  assert.equal(overLimit.ok, false);
  assert.match(overLimit.error, /1000/);
});

test('validateChatRequest rejects unknown languages', () => {
  const result = validateChatRequest({ message: 'Hello', language: 'fr' });
  assert.equal(result.ok, false);
  assert.match(result.error, /language/i);
});

test('validateChatRequest rejects malformed or oversized history', () => {
  const tooLong = Array.from({ length: MAX_HISTORY_MESSAGES + 1 }, () => ({
    role: 'user',
    text: 'hi',
  }));
  assert.equal(validateChatRequest({ message: 'Hello', history: tooLong }).ok, false);
  assert.equal(validateChatRequest({ message: 'Hello', history: 'nope' }).ok, false);
  assert.equal(
    validateChatRequest({ message: 'Hello', history: [{ role: 'system', text: 'hi' }] }).ok,
    false
  );
  assert.equal(
    validateChatRequest({ message: 'Hello', history: [{ role: 'user', text: '' }] }).ok,
    false
  );
  assert.equal(
    validateChatRequest({
      message: 'Hello',
      history: [{ role: 'user', text: 'a'.repeat(MAX_MESSAGE_LENGTH + 1) }],
    }).ok,
    false
  );
});

test('the chat handler stops a hung model call and streams a clear timeout error', async () => {
  let aborted = false;
  const ai = {
    models: {
      generateContentStream: ({ config }) =>
        new Promise((_, reject) => {
          config.abortSignal.addEventListener('abort', () => {
            aborted = true;
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          });
        }),
    },
  };

  const handler = createChatHandler({
    getAi: () => ai,
    modelId: 'model-a',
    fallbackModels: [],
    timeoutMs: 300,
    logger: quietLogger,
  });

  const res = fakeRes();
  const startedAt = Date.now();
  await handler({ body: { message: 'What foods are high in iron?' } }, res);

  assert.equal(aborted, true);
  assert.equal(res.writableEnded, true);
  assert.ok(Date.now() - startedAt < 3000, 'handler must not hang past the timeout');

  const events = res.events();
  assert.equal(events[0].type, 'meta');
  const error = events.find((event) => event.type === 'error');
  assert.ok(error, 'a timeout must produce an error event');
  assert.match(error.message, /took longer than/i);
  assert.ok(!events.some((event) => event.type === 'done'));
});

test('the chat handler falls back to another model when the first is unavailable', async () => {
  const calls = [];
  const ai = {
    models: {
      generateContentStream: ({ model }) => {
        calls.push(model);
        if (model === 'busy-model') {
          return {
            [Symbol.asyncIterator]: async function* fail() {
              throw Object.assign(new Error('unavailable'), { status: 503 });
            },
          };
        }
        return {
          [Symbol.asyncIterator]: async function* ok() {
            yield { text: 'Iron is found in ' };
            yield { text: 'lentils and spinach.' };
          },
        };
      },
    },
  };

  const handler = createChatHandler({
    getAi: () => ai,
    modelId: 'busy-model',
    fallbackModels: ['spare-model'],
    logger: quietLogger,
  });

  const res = fakeRes();
  await handler({ body: { message: 'What foods are high in iron?' } }, res);

  assert.deepEqual(calls, ['busy-model', 'spare-model']);
  const events = res.events();
  const text = events
    .filter((event) => event.type === 'delta')
    .map((event) => event.text)
    .join('');
  assert.equal(text, 'Iron is found in lentils and spinach.');
  assert.equal(events.at(-1).type, 'done');
  assert.equal(events.some((event) => event.type === 'error'), false);
});

test('an exhausted-quota model is skipped and the next model still answers', async () => {
  const calls = [];
  const ai = {
    models: {
      generateContentStream: ({ model }) => {
        calls.push(model);
        if (model === 'out-of-quota') {
          return {
            [Symbol.asyncIterator]: async function* exhausted() {
              throw Object.assign(new Error('You exceeded your current quota'), { status: 429 });
            },
          };
        }
        return {
          [Symbol.asyncIterator]: async function* ok() {
            yield { text: 'Rest and drink water.' };
          },
        };
      },
    },
  };

  const handler = createChatHandler({
    getAi: () => ai,
    modelId: 'out-of-quota',
    fallbackModels: ['working-model'],
    logger: quietLogger,
  });

  const first = fakeRes();
  await handler({ body: { message: 'Tips for a mild headache?' } }, first);
  assert.deepEqual(calls, ['out-of-quota', 'working-model']);
  assert.equal(first.events().at(-1).type, 'done');

  // The model that answered is remembered, so the next turn skips the dead one.
  calls.length = 0;
  const second = fakeRes();
  await handler({ body: { message: 'And how much water?' } }, second);
  assert.deepEqual(calls, ['working-model']);
  assert.equal(second.events().at(-1).type, 'done');
});

test('a full quota outage reports a quota message, not a generic busy one', async () => {
  const ai = {
    models: {
      generateContentStream: () => ({
        [Symbol.asyncIterator]: async function* exhausted() {
          throw Object.assign(new Error('quota exceeded'), { status: 429 });
        },
      }),
    },
  };

  const handler = createChatHandler({
    getAi: () => ai,
    modelId: 'model-a',
    fallbackModels: ['model-b'],
    logger: quietLogger,
  });

  const res = fakeRes();
  await handler({ body: { message: 'Tips for a mild headache?' } }, res);

  const error = res.events().find((event) => event.type === 'error');
  assert.ok(error);
  assert.match(error.message, /quota/i);
  assert.doesNotMatch(error.message, /busy right now/i);
});

test('the default chat timeout is 20 seconds', () => {
  assert.equal(CHAT_TIMEOUT_MS, 20000);
});

test('history over the character budget is trimmed oldest first', () => {
  const history = Array.from({ length: MAX_HISTORY_MESSAGES }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'model',
    text: `${i}`.repeat(MAX_MESSAGE_LENGTH),
  }));
  const total = history.reduce((sum, entry) => sum + entry.text.length, 0);
  assert.ok(total > MAX_HISTORY_CHARS, 'the fixture exceeds the budget');

  const result = validateChatRequest({ message: 'Hello', history });
  assert.equal(result.ok, true);

  const kept = result.history.reduce((sum, entry) => sum + entry.text.length, 0);
  assert.ok(kept <= MAX_HISTORY_CHARS, 'the replayed history fits the budget');
  // The newest turn is always kept; the oldest ones are the ones dropped.
  assert.equal(result.history.at(-1).text, history.at(-1).text);
  assert.ok(result.history.length < history.length);
});

test('the request log reports how many characters the prompt adds', async () => {
  const lines = [];
  const ai = {
    models: {
      generateContentStream: () => ({
        [Symbol.asyncIterator]: async function* ok() {
          yield { text: 'Drink water.' };
        },
      }),
    },
  };
  const handler = createChatHandler({
    getAi: () => ai,
    modelId: 'model-a',
    fallbackModels: [],
    logger: { log: (line) => lines.push(JSON.parse(line)), error() {} },
  });

  const res = fakeRes();
  await handler(
    {
      body: {
        message: 'How much water?',
        history: [{ role: 'user', text: 'Hi' }, { role: 'model', text: 'Hello' }],
      },
    },
    res
  );

  const log = lines.find((line) => line.event === 'chat_request');
  assert.ok(log, 'a chat_request log line is written');
  assert.equal(log.systemPromptChars, buildSystemPrompt('en').length);
  assert.equal(log.historyChars, 'Hi'.length + 'Hello'.length);
  assert.equal(
    log.promptChars,
    log.systemPromptChars + log.historyChars + 'How much water?'.length
  );
  // The prompt stays small enough to be worth re-sending on every turn.
  assert.ok(log.systemPromptChars < 1000, 'the system prompt is trimmed');
});

test('buildContents maps history then appends the new user message', () => {
  const contents = buildContents('New question', [
    { role: 'user', text: 'Old question' },
    { role: 'model', text: 'Old answer' },
  ]);
  assert.deepEqual(contents, [
    { role: 'user', parts: [{ text: 'Old question' }] },
    { role: 'model', parts: [{ text: 'Old answer' }] },
    { role: 'user', parts: [{ text: 'New question' }] },
  ]);
});
