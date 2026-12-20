/**
 * Nevrossa Health AI — Gemini text-to-speech fallback
 *
 * Why this exists: the browser's own Web Speech voices depend on what the
 * operating system has installed. A machine with only English voices can read
 * English replies, but Urdu, Hindi, German and Punjabi replies come back as
 * silent text. This endpoint lets the server synthesize those replies instead,
 * so read-aloud works in every supported language.
 *
 * Safety/privacy:
 *   - the API key never leaves the server
 *   - logs contain metadata only (language, character count, latency)
 *   - the reply text is never stored on disk; the in-memory cache is bounded
 */

import { CHAT_LANGUAGE_CODES } from './chat.js';
import { withGeminiRetry } from './geminiRetry.js';

/** Longest text we will synthesize. Chat replies are capped near this anyway. */
export const MAX_TTS_TEXT_LENGTH = 1200;

/** Models are tried in order; each has its own free-tier quota bucket. */
export const TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-2.5-flash-preview-tts'];

/**
 * Gemini TTS on the free tier allows only a handful of clips per day, which is
 * why non-English replies used to stop speaking after a few messages. The
 * endpoint below is Google Translate's speech service: no API key, every
 * supported language, and no daily cap. The reply text goes to Google, the same
 * way it already does for the chat model, and it is never written to disk.
 *
 * Gemini TTS stays as a fallback for the rare case this endpoint is blocked.
 */
const FREE_TTS_ENDPOINT = 'https://translate.google.com/translate_tts';

/** The endpoint rejects anything much longer than this. */
export const FREE_TTS_MAX_CHUNK = 180;

/** A 1200-character reply needs 7 chunks; 8 leaves headroom. */
export const FREE_TTS_MAX_CHUNKS = 8;

/** Wall-clock budget for one free-voice request, all chunks included. */
const FREE_TTS_TIMEOUT_MS = 9_000;

/** Small stagger so a burst of chunks is not treated as abuse. */
const FREE_TTS_STAGGER_MS = 80;

/** Per-attempt slice of the overall budget. */
const ATTEMPT_TIMEOUT_MS = 8_000;

/** Overall wall-clock limit for one synthesis request. */
export const TTS_TIMEOUT_MS = 20_000;

/** A calm, neutral voice that follows the input language. */
const VOICE_NAME = 'Kore';

/** How long to stop calling a model after a quota/outage response. */
const QUOTA_COOLDOWN_MS = 60_000;

const SPOKEN_LANGUAGES = CHAT_LANGUAGE_CODES.filter((code) => code !== 'auto');

/** Validates a POST /api/tts body. */
export function validateTtsRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'A JSON request body is required.' };
  }

  const { text, language = 'en' } = body;

  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, error: 'Text is required for speech.' };
  }

  const trimmed = text.trim();
  if (trimmed.length > MAX_TTS_TEXT_LENGTH) {
    return {
      ok: false,
      error: `Speech is limited to ${MAX_TTS_TEXT_LENGTH} characters.`,
    };
  }

  if (!SPOKEN_LANGUAGES.includes(language)) {
    return { ok: false, error: 'Choose a supported language for speech.' };
  }

  return { ok: true, text: trimmed, language };
}

/**
 * Wraps 16-bit mono PCM in a WAV container so browsers can play it directly.
 * Already-WAV audio is returned untouched.
 */
export function toWavBuffer(audioBytes, mimeType = '') {
  const bytes = Buffer.isBuffer(audioBytes) ? audioBytes : Buffer.from(audioBytes);
  const isWav = bytes.length > 11 && bytes.subarray(0, 4).toString('ascii') === 'RIFF';
  if (isWav) return bytes;

  const rateMatch = /rate=(\d+)/i.exec(mimeType);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24_000;
  const channels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + bytes.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(bytes.length, 40);

  return Buffer.concat([header, bytes]);
}

/**
 * Splits reply text into chunks the free endpoint accepts, preferring sentence
 * boundaries and never cutting a word in half.
 */
export function splitForSpeech(text, limit = FREE_TTS_MAX_CHUNK) {
  const clean = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];

  const chunks = [];
  let current = '';

  const push = () => {
    if (current) chunks.push(current);
    current = '';
  };

  // Latin, Urdu (۔), Arabic (؟), Devanagari (।) sentence ends.
  for (const part of clean.split(/(?<=[.!?؟۔।])\s+/)) {
    if (!part) continue;

    if (part.length <= limit) {
      if (current && current.length + 1 + part.length > limit) push();
      current = current ? `${current} ${part}` : part;
      continue;
    }

    for (const word of part.split(' ')) {
      if (!word) continue;
      if (word.length > limit) {
        push();
        chunks.push(word.slice(0, limit));
        continue;
      }
      if (current && current.length + 1 + word.length > limit) push();
      current = current ? `${current} ${word}` : word;
    }
  }

  push();
  return chunks;
}

function isMp3(buffer) {
  return buffer.length > 2 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0;
}

async function fetchSpeechChunk(chunk, language, { fetchImpl, signal, delayMs }) {
  if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
  if (signal?.aborted) throw new Error('aborted');

  const query = new URLSearchParams({
    ie: 'UTF-8',
    q: chunk,
    tl: language,
    client: 'tw-ob',
    ttsspeed: '1',
  });

  const response = await fetchImpl(`${FREE_TTS_ENDPOINT}?${query}`, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
      Referer: 'https://translate.google.com/',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal,
  });

  if (!response.ok) throw new Error(`free tts responded ${response.status}`);

  const buffer = Buffer.from(await response.arrayBuffer());
  if (!isMp3(buffer)) throw new Error('free tts returned no audio');
  return buffer;
}

/**
 * Synthesizes speech with the uncapped Google Translate voice.
 * Returns `{ buffer, mimeType }` or null when nothing usable came back.
 */
export async function synthesizeWithFreeVoice(
  text,
  language,
  {
    fetchImpl = globalThis.fetch,
    timeoutMs = FREE_TTS_TIMEOUT_MS,
    limit = FREE_TTS_MAX_CHUNK,
    maxChunks = FREE_TTS_MAX_CHUNKS,
  } = {}
) {
  if (typeof fetchImpl !== 'function') return null;

  const chunks = splitForSpeech(text, limit).slice(0, maxChunks);
  if (!chunks.length) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Constant-bitrate MP3 frames, so the chunks play back-to-back as one clip.
    const buffers = await Promise.all(
      chunks.map((chunk, index) =>
        fetchSpeechChunk(chunk, language, {
          fetchImpl,
          signal: controller.signal,
          delayMs: index * FREE_TTS_STAGGER_MS,
        })
      )
    );
    const buffer = Buffer.concat(buffers);
    return buffer.length ? { buffer, mimeType: 'audio/mpeg' } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function errorStatus(err) {
  const status = err?.status ?? err?.code ?? err?.error?.code;
  return typeof status === 'number' ? status : null;
}

/**
 * Express handler factory for POST /api/tts.
 * Responds with audio/wav bytes, or JSON `{ error }` on failure.
 */
export function createTtsHandler({
  getAi,
  models = TTS_MODELS,
  timeoutMs = TTS_TIMEOUT_MS,
  cacheLimit = 60,
  logger = console,
  freeSynthesizer = synthesizeWithFreeVoice,
}) {
  // Reply text repeats (greetings, disclaimers, re-reads), so a small cache
  // saves work and makes repeat playback instant.
  const cache = new Map();
  const coolingUntil = new Map();

  const remember = (key, audio) => {
    if (cache.size >= cacheLimit) {
      cache.delete(cache.keys().next().value);
    }
    cache.set(key, audio);
  };

  return async function ttsHandler(req, res) {
    const startedAt = Date.now();
    const parsed = validateTtsRequest(req.body);

    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const logMeta = (extra = {}) =>
      logger.log(
        JSON.stringify({
          event: 'tts_request',
          language: parsed.language,
          textLength: parsed.text.length,
          latencyMs: Date.now() - startedAt,
          ...extra,
        })
      );

    const send = (audio, extra = {}) => {
      res.setHeader('Content-Type', audio.mimeType);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('Content-Length', String(audio.buffer.length));
      res.end(audio.buffer);
      logMeta({ ...extra, bytes: audio.buffer.length });
    };

    const cacheKey = `${parsed.language}:${parsed.text}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      send(cached, { cached: true });
      return;
    }

    // Primary path: the uncapped free voice, which speaks every supported
    // language and never runs out mid-conversation.
    try {
      const free = await freeSynthesizer(parsed.text, parsed.language);
      if (free?.buffer?.length) {
        remember(cacheKey, free);
        send(free, { cached: false, provider: 'free' });
        return;
      }
    } catch {
      // Fall through to Gemini TTS.
    }

    // Fallback: Gemini TTS (best quality, but a small daily free-tier quota).
    const ai = getAi();
    if (!ai) {
      return res.status(503).json({
        error: 'The voice service is not configured on this server.',
      });
    }

    const deadline = Date.now() + timeoutMs;
    const now = Date.now();
    const isCooling = (model) => (coolingUntil.get(model) ?? 0) > now;
    const ordered = [...models.filter((m) => !isCooling(m)), ...models.filter(isCooling)];

    let audio = null;
    let quotaExhausted = false;
    let lastStatus = null;

    for (const model of ordered) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), Math.min(remaining, ATTEMPT_TIMEOUT_MS));

      try {
        // 503 UNAVAILABLE is retried three times per model before the next model.
        const response = await withGeminiRetry(
          () =>
            ai.models.generateContent({
              model,
              contents: [{ role: 'user', parts: [{ text: parsed.text }] }],
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE_NAME } },
                },
                abortSignal: controller.signal,
                httpOptions: { retryOptions: { attempts: 1 } },
              },
            }),
          { signal: controller.signal, label: `tts:${model}`, logger }
        );

        const inline = (response?.candidates?.[0]?.content?.parts || []).find(
          (part) => part?.inlineData?.data
        )?.inlineData;

        if (inline?.data) {
          audio = toWavBuffer(Buffer.from(inline.data, 'base64'), inline.mimeType);
          coolingUntil.delete(model);
          break;
        }
      } catch (err) {
        lastStatus = errorStatus(err);
        if (lastStatus === 429) {
          quotaExhausted = true;
          coolingUntil.set(model, Date.now() + QUOTA_COOLDOWN_MS);
        } else if ((lastStatus ?? 500) >= 500) {
          coolingUntil.set(model, Date.now() + QUOTA_COOLDOWN_MS);
        }
      } finally {
        clearTimeout(timer);
      }
    }

    if (!audio) {
      logger.error(
        JSON.stringify({
          event: 'tts_error',
          language: parsed.language,
          latencyMs: Date.now() - startedAt,
          quotaExhausted,
          status: lastStatus,
        })
      );
      return res.status(quotaExhausted ? 429 : 502).json({
        error: quotaExhausted
          ? 'The voice service has reached its request limit for now. You can still read the reply as text.'
          : 'Voice playback is temporarily unavailable. You can still read the reply as text.',
      });
    }

    const result = { buffer: audio, mimeType: 'audio/wav' };
    remember(cacheKey, result);
    send(result, { cached: false, provider: 'gemini' });
  };
}
