/**
 * Pure message reducers for the health assistant chat.
 *
 * The chat has to guarantee exactly one assistant bubble per user message, in
 * every language. Keeping the append logic here (instead of inline in a React
 * updater) makes that guarantee idempotent and testable:
 *   - a user message is added at most once per id
 *   - the first streamed delta creates the assistant bubble for its reply id,
 *     every later delta extends that same bubble
 *
 * Re-delivered events (a retried stream, a doubled handler, a replayed effect)
 * therefore can never add a second reply bubble.
 */

/** Adds a user message unless one with the same id is already present. */
export function addUserMessage(messages, message) {
  if (!message?.id || typeof message.text !== 'string') return messages;
  if (messages.some((m) => m.id === message.id)) return messages;
  return [...messages, message];
}

/**
 * Applies one streamed assistant delta.
 *
 * `{ id, text, lang, redFlag }` — the reply id is the single source of truth
 * for "this is one reply", so a second delta for the same id extends the
 * existing bubble rather than appending a new one.
 */
export function applyAssistantDelta(messages, { id, text, lang, redFlag = false }) {
  if (!id || typeof text !== 'string' || !text) return messages;

  const index = messages.findIndex((m) => m.id === id);

  if (index === -1) {
    return [
      ...messages,
      {
        id,
        sender: 'ai',
        text,
        canSpeak: true,
        lang,
        redFlag: Boolean(redFlag),
      },
    ];
  }

  return messages.map((message, i) => {
    if (i !== index) return message;
    return {
      ...message,
      text: message.text + text,
      lang: message.lang || lang,
      redFlag: Boolean(message.redFlag || redFlag),
    };
  });
}

/** Counts the messages a sender contributed (handy for assertions/tests). */
export function countMessages(messages, sender) {
  return messages.filter((m) => m.sender === sender).length;
}
