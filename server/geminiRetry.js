/**
 * Nevrossa Health AI — shared retry policy for Gemini calls
 *
 * Upstream models occasionally answer 503 UNAVAILABLE ("high demand"). Those
 * failures are transient, so every AI call retries three times in total with a
 * 1 second then 2 second wait before giving up. Every other error (bad input,
 * quota, timeout, malformed model output) fails immediately: retrying it would
 * only make the clinician wait longer for the same answer.
 *
 * The caller's existing AbortSignal still owns the timeout. A retry wait is
 * cancelled by that signal, so retries can never outlive the request deadline.
 */

/** Shown to the clinician when every retry was answered with 503 UNAVAILABLE. */
export const AI_BUSY_MESSAGE = 'The AI is busy, please try again in a moment';

/** Waits before attempt 2 and attempt 3. */
export const RETRY_DELAYS_MS = [1_000, 2_000];

/**
 * True only for the transient over-capacity errors this policy retries:
 * HTTP 503, or the Gemini UNAVAILABLE status.
 */
export function isGeminiUnavailable(err) {
  if (!err) return false;

  const status = err.status ?? err.code ?? err.error?.code ?? err.error?.status;
  if (status === 503) return true;

  const text = [err.message, err.statusText, err.error?.status, err.error?.message]
    .filter((value) => typeof value === 'string')
    .join(' ');

  return /\b503\b/.test(text) || /UNAVAILABLE/.test(text);
}

/** Abort-flavoured error so existing timeout handling keeps working. */
function abortedError() {
  const err = new Error('The AI request was aborted.');
  err.name = 'AbortError';
  return err;
}

/** Waits `ms`, rejecting if the caller's timeout aborts first. */
function waitBeforeRetry(ms, signal) {
  if (signal?.aborted) return Promise.reject(abortedError());

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(abortedError());
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Runs `call` and retries it up to three attempts in total when Gemini reports
 * 503 UNAVAILABLE. Resolves with the first successful result; otherwise throws
 * the last upstream error (or an AbortError when the timeout cancelled a wait).
 *
 * Options:
 *   signal — the call's AbortSignal, which also cancels the retry waits
 *   delays — the waits between attempts (default 1s, 2s)
 *   label  — metadata tag for the retry log line (never prompt text)
 *   logger — logger with a .warn method (default console)
 */
export async function withGeminiRetry(
  call,
  { signal, delays = RETRY_DELAYS_MS, label = 'gemini', logger = console } = {}
) {
  const maxAttempts = delays.length + 1;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (signal?.aborted) throw abortedError();

    try {
      return await call();
    } catch (err) {
      lastError = err;

      if (!isGeminiUnavailable(err) || attempt === maxAttempts) throw err;

      const delayMs = delays[attempt - 1];
      // Metadata only: never the prompt, the reply or the API key. Logging must
      // never be able to interrupt a retry (an injected logger may be minimal).
      try {
        const warn = typeof logger?.warn === 'function' ? logger.warn : logger?.log;
        warn?.call(
          logger,
          JSON.stringify({
            event: 'gemini_retry',
            label,
            attempt,
            maxAttempts,
            delayMs,
            errorStatus: err?.status ?? err?.code ?? null,
          })
        );
      } catch {
        // Logging is best-effort.
      }

      await waitBeforeRetry(delayMs, signal);
    }
  }

  throw lastError;
}
