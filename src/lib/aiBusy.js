/**
 * Shared copy for the "AI is busy" state.
 *
 * The server retries every Gemini call twice (1s then 2s) when the model answers
 * 503 UNAVAILABLE, and returns exactly this message when all attempts failed.
 * Panels use it to offer a Try again button next to the message.
 */
export const AI_BUSY_MESSAGE = 'The AI is busy, please try again in a moment';

/** True when a panel's error text is the transient busy message. */
export function isAiBusyMessage(message) {
  return typeof message === 'string' && message.includes(AI_BUSY_MESSAGE);
}

/** The small inline button each AI panel shows for a busy reply. */
export const tryAgainButtonClass = 'btn btn-outline text-[10px] !py-0.5 !px-2 mt-1';
