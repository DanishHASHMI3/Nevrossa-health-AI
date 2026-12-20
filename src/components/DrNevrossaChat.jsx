import React, { useState, useEffect, useRef } from 'react';
import { addUserMessage, applyAssistantDelta } from '../lib/chatMessages.js';
import { readChatLanguage, writeChatLanguage } from '../lib/chatLanguage.js';
import { isAiBusyMessage, tryAgainButtonClass } from '../lib/aiBusy.js';

const MAX_MESSAGE_LENGTH = 1000;
const MAX_HISTORY_MESSAGES = 10;
// The server stops the model call after 20s; this is a backstop so the typing
// indicator always clears even if the connection itself stalls.
const CLIENT_TIMEOUT_MS = 25_000;
const DISCLAIMER =
  'AI assistant. Not a substitute for a doctor. In an emergency, call your local emergency number.';
// Shown when the microphone cannot be used, for any reason. Voice input is a
// convenience only and must never block typing.
const MIC_UNAVAILABLE = 'Microphone is not available. You can type your message instead.';

const LANGUAGES = [
  { code: 'auto', label: 'Auto-detect', native: 'Auto', speech: null, dir: 'ltr' },
  { code: 'ur', label: 'Urdu', native: 'اردو', speech: 'ur-PK', dir: 'rtl' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', speech: 'hi-IN', dir: 'ltr' },
  { code: 'de', label: 'German', native: 'Deutsch', speech: 'de-DE', dir: 'ltr' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ', speech: 'pa-IN', dir: 'ltr' },
  { code: 'en', label: 'English', native: 'English', speech: 'en-US', dir: 'ltr' },
];

const WELCOME_MESSAGE = {
  id: 'msg-welcome',
  sender: 'ai',
  isWelcome: true,
  canSpeak: false,
  lang: 'en',
  text:
    "Hello — I'm the Nevrossa AI health information assistant. Ask me general health questions in English, Urdu, Hindi, German, or Punjabi and I'll reply in your language. I can't diagnose conditions or prescribe medicine, and this trial workspace must not be used for real patient information.",
};

/** Small client-side detector so the UI can set text direction before replying. */
export function autoDetectLanguage(text) {
  if (!text || typeof text !== 'string') return 'en';
  if (/[\u0600-\u06FF]/.test(text)) return 'ur';
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (
    /[äöüß]/i.test(text) ||
    /\b(ich|habe|schmerz|schmerzen|arzt|nicht|mein|meine|atemnot)\b/i.test(text)
  ) {
    return 'de';
  }
  if (
    /\b(dard|ghutne|thakan|bukhar|dawa|ilaj|mera|meri|mujhe|kya|kaise|hai|nahi|seene|saans|tabiyat)\b/i.test(
      text
    )
  ) {
    return 'ur';
  }
  return 'en';
}

function languageMeta(code) {
  return LANGUAGES.find((lang) => lang.code === code) || LANGUAGES[0];
}

/** Last 10 real turns (welcome and error bubbles excluded). */
function buildHistory(messages) {
  return messages
    .filter((m) => !m.isWelcome && !m.isError && (m.sender === 'user' || m.sender === 'ai'))
    .slice(-MAX_HISTORY_MESSAGES)
    .map((m) => ({ role: m.sender === 'user' ? 'user' : 'model', text: m.text }));
}

function speechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function findVoice(voices, speechCode) {
  if (!speechCode || !voices.length) return null;
  const prefix = speechCode.split('-')[0].toLowerCase();
  return (
    voices.find((v) => v.lang?.toLowerCase() === speechCode.toLowerCase()) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith(prefix)) ||
    null
  );
}

export default function DrNevrossaChat({ isOpen, setIsOpen, externalQuery, onShowToast }) {
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [inputVal, setInputVal] = useState('');
  // Shared with other AI surfaces (e.g. the vitals summary) via localStorage.
  const [language, setLanguage] = useState(() => readChatLanguage());
  const [resolvedLang, setResolvedLang] = useState('en');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [voiceNotice, setVoiceNotice] = useState(null);
  // Read-aloud is opt-in: nothing is spoken until the user turns the speaker on.
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voices, setVoices] = useState([]);

  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const speakingRef = useRef(false);
  // Synchronous in-flight lock. The `pending` state only flips on the next
  // render, so a double click (or a re-fired effect) could otherwise start a
  // second request and append a second reply.
  const sendingRef = useRef(false);
  // Mirrors `voiceEnabled` so a reply that finishes after the user toggles the
  // speaker reads the current setting, not the one captured at send time.
  const voiceEnabledRef = useRef(false);
  // The last query received from another part of the app. App keeps it in state,
  // so without this guard a remount (or StrictMode double effect) re-sends it.
  const handledQueryRef = useRef(null);

  // Load OS/browser voices (Chrome populates them asynchronously).
  useEffect(() => {
    if (!speechSupported()) return undefined;
    const updateVoices = () => {
      const list = window.speechSynthesis.getVoices?.() || [];
      if (list.length) setVoices(list);
    };
    updateVoices();
    window.speechSynthesis.onvoiceschanged = updateVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // Release pending speech on unmount.
  useEffect(
    () => () => {
      if (speechSupported()) window.speechSynthesis.cancel();
    },
    []
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pending]);

  const activeLang = language === 'auto' ? resolvedLang : language;
  const activeMeta = languageMeta(activeLang);
  const isRtl = activeMeta.dir === 'rtl';

  /** True when the OS/browser has an installed voice for `speechCode`. */
  const hasVoice = (speechCode) =>
    speechSupported() && Boolean(findVoice(window.speechSynthesis.getVoices?.() || voices, speechCode));

  /**
   * Reads a reply aloud with an installed OS/browser voice.
   *
   * - Automatic replies only speak when the speaker button is on.
   * - The per-message "Speak" button passes `force` because that is an explicit
   *   request, even while read-aloud is muted.
   * - If no voice exists for the reply language we skip silently: the reply is
   *   always available as text.
   */
  const speakText = (text, langCode, { force = false } = {}) => {
    if (!force && !voiceEnabledRef.current) return;
    if (!speechSupported()) return;

    const target = languageMeta(langCode || activeLang);
    const speechCode = target.speech || 'en-US';

    const clean = String(text)
      .replace(/[*_#>`]/g, '')
      .trim();
    if (!clean) return;

    const voice = findVoice(window.speechSynthesis.getVoices?.() || voices, speechCode);
    if (!voice) return;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = speechCode;
    utterance.voice = voice;
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onstart = () => {
      speakingRef.current = true;
      setIsSpeaking(true);
    };
    utterance.onend = () => {
      speakingRef.current = false;
      setIsSpeaking(false);
    };
    utterance.onerror = () => {
      speakingRef.current = false;
      setIsSpeaking(false);
    };

    // Chrome occasionally ignores `speak` when it follows `cancel` in the same
    // tick, so start on the next turn.
    window.setTimeout(() => window.speechSynthesis.speak(utterance), 50);
  };

  const stopSpeaking = () => {
    if (speechSupported()) window.speechSynthesis.cancel();
    speakingRef.current = false;
    setIsSpeaking(false);
  };

  const sendMessage = async (rawText, { appendUserMessage = true } = {}) => {
    const text = (rawText ?? inputVal).trim();
    // `pending` is state and lags a render behind; `sendingRef` closes the window
    // where a double click or a re-fired effect starts a second request.
    if (!text || pending || sendingRef.current) return;

    if (text.length > MAX_MESSAGE_LENGTH) {
      setError(`Messages are limited to ${MAX_MESSAGE_LENGTH} characters. Please shorten it.`);
      return;
    }

    sendingRef.current = true;

    // A retry re-sends the last question without adding a second copy of it.
    const historySource = appendUserMessage
      ? messages
      : messages.slice(0, messages.map((m) => m.sender).lastIndexOf('user'));
    const history = buildHistory(historySource);
    const guessed = autoDetectLanguage(text);
    if (language === 'auto') setResolvedLang(guessed);

    const userMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      lang: guessed,
    };

    if (appendUserMessage) {
      setMessages((prev) => addUserMessage(prev, userMessage));
      setInputVal('');
    }
    setError(null);
    setVoiceNotice(null);
    setPending(true);

    const aiId = `ai-${Date.now() + 1}-reply`;
    let replyLang = language === 'auto' ? guessed : language;
    let replyText = '';
    let replyRedFlag = false;
    let replied = false;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, language, history }),
        signal: controller.signal,
      });

      if (response.status === 401) {
        throw new Error('Your session has expired. Please sign in again to use the assistant.');
      }
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || 'The assistant could not answer right now. Please try again.');
      }
      if (!response.body) {
        throw new Error('Your browser could not read the streaming reply. Please try again.');
      }

      // One reply id for the whole stream: the first delta creates the bubble,
      // every later delta extends it. No second assistant bubble can appear.
      const appendDelta = (delta) => {
        replyText += delta;
        replied = true;
        setMessages((prev) =>
          applyAssistantDelta(prev, {
            id: aiId,
            text: delta,
            lang: replyLang,
            redFlag: replyRedFlag,
          })
        );
      };

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const handleLine = (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        let event;
        try {
          event = JSON.parse(trimmed);
        } catch {
          return;
        }
        if (event.type === 'meta') {
          replyLang = event.language || replyLang;
          replyRedFlag = Boolean(event.redFlag);
          setResolvedLang(replyLang);
        } else if (event.type === 'delta' && typeof event.text === 'string') {
          appendDelta(event.text);
        } else if (event.type === 'error') {
          setError(event.message || 'The assistant could not answer right now. Please try again.');
        }
      };

      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline = buffer.indexOf('\n');
        while (newline >= 0) {
          handleLine(buffer.slice(0, newline));
          buffer = buffer.slice(newline + 1);
          newline = buffer.indexOf('\n');
        }
      }
      if (buffer.trim()) handleLine(buffer);
    } catch (err) {
      if (err?.name === 'AbortError') {
        setError(
          'The assistant took too long to answer, so the request was stopped. Please try again.'
        );
      } else {
        setError(err?.message || 'Something went wrong. Please try again.');
      }
    } finally {
      clearTimeout(timeoutId);
      sendingRef.current = false;
      setPending(false);
      if (replied && replyText) {
        speakText(replyText, replyLang);
      }
    }
  };

  /** Re-asks the last question after the busy message, without duplicating it. */
  const retryLastReply = () => {
    const lastUser = [...messages].reverse().find((m) => m.sender === 'user');
    if (!lastUser || pending) return;
    setError(null);
    sendMessage(lastUser.text, { appendUserMessage: false });
  };

  // Queries sent from elsewhere in the app (e.g. "Ask AI" buttons). App keeps
  // the last query in state, so guard against replaying it on a re-render, a
  // remount, or a StrictMode double effect.
  useEffect(() => {
    if (!externalQuery || handledQueryRef.current === externalQuery) return;
    handledQueryRef.current = externalQuery;
    setIsOpen(true);
    sendMessage(externalQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalQuery]);

  const toggleSpeechRecognition = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    // Microphone access is requested here, on the user's press, and nowhere else:
    // opening the chat must never prompt for the mic.
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceNotice(MIC_UNAVAILABLE);
      onShowToast?.(MIC_UNAVAILABLE, 'info');
      return;
    }

    const speechCode =
      (language !== 'auto' ? activeMeta.speech : null) || navigator.language || 'en-US';

    try {
      const recognition = new Recognition();
      recognition.lang = speechCode;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceNotice(null);
      };

      recognition.onresult = (event) => {
        let interim = '';
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const transcript = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalTranscript += transcript;
          else interim += transcript;
        }
        if (finalTranscript.trim()) {
          // Stop first so a trailing result cannot trigger a second send.
          recognitionRef.current?.stop();
          sendMessage(finalTranscript.trim());
        } else if (interim) {
          setInputVal(interim);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        // Nothing was said, or the user stopped it: no message needed.
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        // Denied permission, no microphone, or no speech support for this
        // language: every case degrades to the same friendly note. The text
        // input is untouched and keeps working.
        setVoiceNotice(MIC_UNAVAILABLE);
      };

      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
      // May throw if the browser has no speech service; voice is optional.
      recognition.start();
    } catch {
      setVoiceNotice(MIC_UNAVAILABLE);
      setIsListening(false);
    }
  };

  const toggleVoiceSpeech = () => {
    const next = !voiceEnabled;
    voiceEnabledRef.current = next;
    setVoiceEnabled(next);
    if (!next) stopSpeaking();
    onShowToast?.(next ? 'Read-aloud enabled' : 'Read-aloud muted', 'info');
  };

  const clearChat = () => {
    stopSpeaking();
    setMessages([WELCOME_MESSAGE]);
    setError(null);
    setVoiceNotice(null);
  };

  const handleLanguageChange = (event) => {
    const next = event.target.value;
    setLanguage(next);
    writeChatLanguage(next);
    if (next !== 'auto') setResolvedLang(next);
    setVoiceNotice(null);
  };

  return (
    <>
      <button
        type="button"
        className="chat-fab"
        onClick={() => setIsOpen(!isOpen)}
        title="Open health assistant"
        aria-label="Open AI health assistant"
      >
        <i className={isOpen ? 'fa-solid fa-xmark' : 'fa-solid fa-user-doctor'} />
      </button>

      {isOpen && (
        <div className="chat-window" aria-label="AI health assistant">
          {/* Header */}
          <div className="chat-header">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-teal-400 flex items-center justify-center font-bold text-white text-xs shadow-md">
                  <i className="fa-solid fa-stethoscope" />
                </div>
                <div>
                  <h3 className="font-bold text-sm tracking-tight text-white leading-tight flex items-center gap-2">
                    <span>Dr. Nevrossa AI</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  </h3>
                  <p className="text-[10px] text-teal-300 font-medium">
                    Gemini health information assistant
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {isSpeaking && (
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    className="text-amber-300 hover:text-white p-1 text-xs"
                    title="Stop voice playback"
                  >
                    <i className="fa-solid fa-circle-stop" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearChat}
                  className="text-white/70 hover:text-white p-1"
                  title="Clear chat"
                >
                  <i className="fa-solid fa-rotate-right text-xs" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="text-white/70 hover:text-white p-1"
                  aria-label="Close chat"
                >
                  <i className="fa-solid fa-xmark text-sm" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 bg-black/25 px-2.5 py-2 rounded-xl border border-white/10">
              <label htmlFor="chat-language" className="text-[11px] text-slate-300 font-medium">
                Reply language
              </label>
              <select
                id="chat-language"
                value={language}
                onChange={handleLanguageChange}
                className="chat-select"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                    {lang.code !== 'auto' ? ` — ${lang.native}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {language === 'auto' && (
              <p className="mt-2 text-[10px] text-teal-200/90 font-medium flex items-center gap-1.5">
                <i className="fa-solid fa-language" />
                Auto-detected: {activeMeta.label}
              </p>
            )}
          </div>

          {/* Messages */}
          <div className="chat-messages" aria-live="polite">
            {messages.map((m) => {
              const msgMeta = languageMeta(m.lang || activeLang);
              const msgIsRtl = msgMeta.dir === 'rtl';
              // Only offer to read a reply aloud when the OS really has a voice
              // for its language; otherwise the bubble is text only.
              const canSpeakHere = Boolean(m.canSpeak && m.text) && hasVoice(msgMeta.speech);
              return (
                <div key={m.id} className={`message ${m.sender}`}>
                  {m.sender === 'ai' && (
                    <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 to-teal-400 text-white flex items-center justify-center text-xs flex-shrink-0 mt-1 shadow-sm">
                      <i className="fa-solid fa-user-doctor" />
                    </div>
                  )}
                  <div
                    className={`message-bubble${m.redFlag ? ' emergency' : ''}`}
                    dir={msgIsRtl ? 'rtl' : 'ltr'}
                  >
                    <div className="whitespace-pre-wrap break-words">{m.text}</div>

                    {m.redFlag && (
                      <p className="mt-2 text-[11px] font-semibold text-rose-700">
                        Emergency guidance — contact local emergency services now.
                      </p>
                    )}

                    {canSpeakHere && (
                      <div className="flex items-center gap-2 mt-2 pt-1 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => speakText(m.text, m.lang || activeLang, { force: true })}
                          className="inline-flex items-center gap-1.5 text-[11px] text-teal-700 hover:text-teal-800 font-bold hover:underline"
                        >
                          <i className="fa-solid fa-volume-high text-xs" />
                          <span>Speak ({msgMeta.label})</span>
                        </button>
                        {isSpeaking && (
                          <span className="text-[10px] text-teal-600 font-medium flex items-center gap-1">
                            <i className="fa-solid fa-waveform" /> Playing
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {pending && (
              <div className="message ai" aria-label="Assistant is typing">
                <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 to-teal-400 text-white flex items-center justify-center text-xs flex-shrink-0 mt-1 shadow-sm">
                  <i className="fa-solid fa-user-doctor" />
                </div>
                <div className="message-bubble flex items-center gap-1.5">
                  <span className="typing-dot" />
                  <span className="typing-dot" style={{ animationDelay: '0.15s' }} />
                  <span className="typing-dot" style={{ animationDelay: '0.3s' }} />
                  <span className="text-[11px] text-slate-500 ml-1">Assistant is typing…</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {isListening && (
            <div className="bg-gradient-to-r from-rose-500/10 via-teal-500/10 to-blue-500/10 border-t border-rose-300/40 p-2 text-center text-xs text-rose-700 font-bold flex items-center justify-center gap-2 animate-pulse">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
              <span>Listening… speak now</span>
            </div>
          )}

          {/* Input */}
          <div className="chat-input-area">
            {error && (
              <div className="mb-2 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">
                <i className="fa-solid fa-circle-exclamation mt-0.5" />
                <span className="flex-1">{error}</span>
                {isAiBusyMessage(error) && (
                  <button type="button" onClick={retryLastReply} className={tryAgainButtonClass}>
                    <i className="fa-solid fa-rotate-right mr-1" aria-hidden="true" />
                    Try again
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="text-rose-500 hover:text-rose-700"
                  aria-label="Dismiss error"
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              </div>
            )}

            {voiceNotice && (
              <div className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
                {voiceNotice}
              </div>
            )}

            <div className="flex items-end gap-2 bg-slate-100 rounded-xl px-2.5 py-1.5 border border-slate-200 focus-within:border-blue-500 focus-within:bg-white transition">
              <button
                type="button"
                onClick={toggleSpeechRecognition}
                className={`voice-btn ${isListening ? 'listening' : ''}`}
                title={isListening ? 'Stop listening' : 'Speak your question'}
                aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
              >
                <i className={`fa-solid ${isListening ? 'fa-microphone-slash' : 'fa-microphone'}`} />
              </button>

              <textarea
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                rows={1}
                maxLength={MAX_MESSAGE_LENGTH}
                placeholder="Type your health question…"
                className="bg-transparent flex-1 text-xs focus:outline-none py-2 resize-none max-h-24"
                dir={isRtl ? 'rtl' : 'ltr'}
                aria-label="Your message"
              />

              <button
                type="button"
                onClick={toggleVoiceSpeech}
                className="voice-btn"
                title={voiceEnabled ? 'Read replies aloud' : 'Read-aloud muted'}
                aria-label={voiceEnabled ? 'Mute read-aloud' : 'Enable read-aloud'}
              >
                <i className={voiceEnabled ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark'} />
              </button>

              <button
                type="button"
                onClick={() => sendMessage()}
                disabled={pending || !inputVal.trim()}
                className="w-8 h-8 rounded-lg bg-gradient-to-r from-blue-600 to-teal-500 text-white flex items-center justify-center hover:opacity-90 transition flex-shrink-0 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Send message"
              >
                <i className="fa-solid fa-paper-plane text-xs" />
              </button>
            </div>

            <p className="mt-2 text-[10px] leading-snug text-slate-500">{DISCLAIMER}</p>
          </div>
        </div>
      )}
    </>
  );
}
