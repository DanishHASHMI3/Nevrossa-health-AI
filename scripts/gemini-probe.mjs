/**
 * Direct Gemini probe — narrows down /api/chat timeouts without the Express
 * server, the SDK or the model-fallback chain in the way.
 *
 * It calls the same endpoint, key and model as /api/chat with a one-word
 * prompt, then prints the real HTTP status, the error message and the response
 * time. The API key is never printed: only its length and last 4 characters.
 *
 * Usage:
 *   node scripts/gemini-probe.mjs                      # the chat model only
 *   node scripts/gemini-probe.mjs gemini-3.5-flash-lite # extra models to compare
 */

import './../server/env.js';
import { DEFAULT_CHAT_MODEL } from './../server/chat.js';

const PROMPT = 'Hello';
const TIMEOUT_MS = 30_000;

const apiKey = process.env.GEMINI_API_KEY;
const models = process.argv.slice(2);
if (models.length === 0) models.push(DEFAULT_CHAT_MODEL);

if (!apiKey) {
  console.error('GEMINI_API_KEY is not set in the environment (.env). Nothing to probe.');
  process.exit(1);
}

// Never log the key itself.
const maskedKey = `…${apiKey.slice(-4)} (${apiKey.length} chars)`;

async function probe(model) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const startedAt = Date.now();

  const result = {
    model,
    prompt: PROMPT,
    status: null,
    error: null,
    timeToFirstTokenMs: null,
    totalMs: null,
    text: null,
  };

  try {
    // streamGenerateContent + alt=sse is exactly what /api/chat uses, so the
    // first-chunk latency here is the number that decides the 20s timeout.
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}` +
      `:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: PROMPT }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 64 },
      }),
      signal: controller.signal,
    });

    result.status = response.status;

    if (!response.ok) {
      // Google returns a JSON error body: { error: { code, message, status } }.
      const body = await response.text();
      try {
        const parsed = JSON.parse(body);
        result.error = parsed?.error?.message || body.slice(0, 500);
        result.errorStatus = parsed?.error?.status || null;
      } catch {
        result.error = body.slice(0, 500);
      }
      result.totalMs = Date.now() - startedAt;
      return result;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffered = '';
    let text = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (result.timeToFirstTokenMs === null) result.timeToFirstTokenMs = Date.now() - startedAt;

      buffered += decoder.decode(value, { stream: true });
      const lines = buffered.split('\n');
      buffered = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const event = JSON.parse(payload);
          for (const part of event?.candidates?.[0]?.content?.parts ?? []) {
            if (typeof part.text === 'string') text += part.text;
          }
          if (event?.error?.message) result.error = event.error.message;
        } catch {
          // A partial line; the next chunk completes it.
        }
      }
    }

    result.totalMs = Date.now() - startedAt;
    result.text = text.slice(0, 120);
    return result;
  } catch (err) {
    result.totalMs = Date.now() - startedAt;
    result.error = controller.signal.aborted
      ? `No response within ${TIMEOUT_MS / 1000}s (request aborted)`
      : `${err?.name || 'Error'}: ${err?.message || String(err)}`;
    return result;
  } finally {
    clearTimeout(timer);
  }
}

console.log(`Gemini probe — key ${maskedKey}`);
console.log(`prompt: "${PROMPT}"\n`);

let anyFailure = false;
for (const model of models) {
  const result = await probe(model);
  if (result.status !== 200 || result.error) anyFailure = true;

  console.log(`model:            ${result.model}`);
  console.log(`http status:      ${result.status ?? 'no response'}`);
  console.log(`error:            ${result.error ?? '(none)'}`);
  console.log(`first token:      ${result.timeToFirstTokenMs ?? '—'} ms`);
  console.log(`total time:       ${result.totalMs} ms`);
  console.log(`reply:            ${result.text ? JSON.stringify(result.text) : '(empty)'}`);
  console.log('');
}

process.exit(anyFailure ? 1 : 0);
