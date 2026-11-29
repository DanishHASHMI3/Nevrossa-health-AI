import test from 'node:test';
import assert from 'node:assert/strict';

import { createChatHandler } from '../server/chat.js';
import {
  addUserMessage,
  applyAssistantDelta,
  countMessages,
} from '../src/lib/chatMessages.js';

/**
 * One message in every supported language must produce exactly one assistant
 * reply. This drives the real /api/chat handler and pushes the streamed NDJSON
 * through the same reducers the chat component uses, so a duplicated reply
 * (canned dictionary + stream, a retried stream, a doubled handler) fails here.
 */

const WELCOME = {
  id: 'msg-welcome',
  sender: 'ai',
  isWelcome: true,
  text: 'Welcome',
};

const CASES = [
  {
    language: 'en',
    message: 'How much water should I drink each day?',
    reply: 'Aim for about two litres of water a day, more in hot weather.',
  },
  {
    language: 'ur',
    message: 'مجھے روزانہ کتنا پانی پینا چاہیے؟',
    reply: 'روزانہ تقریباً دو لیٹر پانی پئیں، گرم موسم میں اس سے زیادہ۔',
  },
  {
    language: 'hi',
    message: 'मुझे रोज़ कितना पानी पीना चाहिए?',
    reply: 'रोज़ लगभग दो लीटर पानी पिएँ, गर्म मौसम में इससे अधिक।',
  },
  {
    language: 'de',
    message: 'Wie viel Wasser sollte ich täglich trinken?',
    reply: 'Trinken Sie täglich etwa zwei Liter Wasser, bei Hitze mehr.',
  },
  {
    language: 'pa',
    message: 'ਮੈਨੂੰ ਰੋਜ਼ ਕਿੰਨਾ ਪਾਣੀ ਪੀਣਾ ਚਾਹੀਦਾ ਹੈ?',
    reply: 'ਰੋਜ਼ ਲਗਭਗ ਦੋ ਲੀਟਰ ਪਾਣੀ ਪੀਓ, ਗਰਮ ਮੌਸਮ ਵਿੱਚ ਇਸ ਤੋਂ ਵੱਧ।',
  },
];

/** Minimal Express response double that records the streamed NDJSON events. */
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

/** Fake Gemini that streams `reply` in two chunks, like the real SDK. */
function fakeAi(reply) {
  const middle = Math.ceil(reply.length / 2);
  return {
    models: {
      generateContentStream: () => ({
        [Symbol.asyncIterator]: async function* stream() {
          yield { text: reply.slice(0, middle) };
          yield { text: reply.slice(middle) };
        },
      }),
    },
  };
}

for (const { language, message, reply } of CASES) {
  test(`one ${language} message adds exactly one assistant reply`, async () => {
    const handler = createChatHandler({
      getAi: () => fakeAi(reply),
      modelId: 'test-model',
      fallbackModels: [],
      logger: { log() {}, error() {} },
    });

    const res = fakeRes();
    // The UI sends language "auto" by default, so detection has to pick the
    // language from the text alone.
    await handler({ body: { message, language: 'auto' } }, res);

    const events = res.events();

    // --- server contract: one reply, streamed once ------------------------
    assert.equal(events[0].type, 'meta', 'the reply starts with one meta event');
    assert.equal(events[0].language, language, 'the language is detected from the text');
    assert.equal(
      events.filter((event) => event.type === 'done').length,
      1,
      'the reply ends with exactly one done event'
    );
    assert.equal(events.at(-1).type, 'done');

    const deltas = events.filter((event) => event.type === 'delta');
    assert.ok(deltas.length > 0, 'the reply is streamed');
    assert.equal(
      deltas.map((event) => event.text).join(''),
      reply,
      'the streamed text is the reply, exactly once'
    );
    assert.equal(
      events.some((event) => event.type === 'error'),
      false,
      'a normal reply produces no error event'
    );

    // --- client contract: one user message, one assistant bubble ---------
    let messages = [WELCOME];
    messages = addUserMessage(messages, {
      id: `user-${language}`,
      sender: 'user',
      text: message,
      lang: language,
    });

    const replyId = `ai-${language}-reply`;
    for (const event of deltas) {
      messages = applyAssistantDelta(messages, {
        id: replyId,
        text: event.text,
        lang: language,
      });
    }

    assert.equal(countMessages(messages, 'user'), 1, 'one user message is added');
    assert.equal(
      countMessages(messages, 'ai'),
      2,
      'welcome bubble + exactly one reply, no duplicate'
    );
    assert.equal(messages.at(-1).text, reply);
  });
}

test('re-delivered events cannot add a second reply bubble', () => {
  let messages = [WELCOME];
  messages = addUserMessage(messages, { id: 'user-1', sender: 'user', text: 'Hallo' });

  // The same user message arriving twice (double click / replayed effect).
  messages = addUserMessage(messages, { id: 'user-1', sender: 'user', text: 'Hallo' });

  // The whole reply stream replayed for the same reply id.
  for (let pass = 0; pass < 2; pass += 1) {
    messages = applyAssistantDelta(messages, { id: 'ai-1', text: 'Guten Tag. ', lang: 'de' });
    messages = applyAssistantDelta(messages, { id: 'ai-1', text: 'Wie geht es Ihnen?', lang: 'de' });
  }

  assert.equal(countMessages(messages, 'user'), 1);
  assert.equal(countMessages(messages, 'ai'), 2, 'no second assistant bubble is appended');
  assert.equal(messages.at(-1).id, 'ai-1');
});
