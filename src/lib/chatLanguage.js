/**
 * The chat reply-language dropdown is the app-wide language preference. It is
 * kept in localStorage so other pages (e.g. the AI vitals summary) can reply in
 * the same language the user picked in chat.
 */

export const CHAT_LANGUAGE_STORAGE_KEY = 'nevrossa.chatLanguage';

/** Stored chat language, or 'auto' when nothing is stored/available. */
export function readChatLanguage() {
  try {
    return window.localStorage.getItem(CHAT_LANGUAGE_STORAGE_KEY) || 'auto';
  } catch {
    return 'auto';
  }
}

/** Persists the chat language; storage failures (private mode) are ignored. */
export function writeChatLanguage(language) {
  try {
    window.localStorage.setItem(CHAT_LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Not fatal: the chat keeps its state in React, only sharing is lost.
  }
}
