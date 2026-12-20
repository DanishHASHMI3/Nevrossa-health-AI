/**
 * Nevrossa Health AI — Gemini chat assistant
 *
 * Server-side only. The Gemini API key never leaves this process: the client
 * only ever talks to POST /api/chat.
 *
 * Safety rules enforced here (not just in the prompt):
 *   - emergency symptoms are detected in server code before the model is called
 *   - input is validated (non-empty strings, 1,000 character cap, bounded history)
 *   - logs contain metadata only (time, language, message length) — never text
 */

import { AI_BUSY_MESSAGE, isGeminiUnavailable, withGeminiRetry } from './geminiRetry.js';

export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_HISTORY_MESSAGES = 10;

/**
 * Character budget for the replayed conversation. History is prompt text that
 * is re-sent on every turn, so it is trimmed (oldest first) rather than trusted
 * to stay small: 10 x 1,000 characters would otherwise add ~10,000 characters
 * to every single request.
 */
export const MAX_HISTORY_CHARS = 2_000;

/**
 * Fast Flash-class model on the free tier. Checked against the official model
 * list and pricing (ai.google.dev/gemini-api/docs/models, .../pricing) — free
 * tier input and output are "Free of charge" — and probed on 2026-11-28 with
 * the real chat prompt: ~0.9s to first token, ~1.3s to a full reply.
 *
 * Why not the newer models:
 *   - gemini-3.8-flash never returned a response before a 30s cutoff.
 *   - gemini-3.6-flash spent ~8.4s thinking before its first token, longer than
 *     one attempt is allowed, so it could never answer inside the budget.
 *   - gemini-3.1-flash-lite answered in ~1.5s on one probe and ~11s on the
 *     next, so it is a fallback rather than the primary.
 */
export const DEFAULT_CHAT_MODEL = 'gemini-3.5-flash-lite';

/** Hard wall-clock limit for one chat turn, including upstream retries. */
export const CHAT_TIMEOUT_MS = 20_000;

/** Per-model share of the budget, so fallbacks still get a chance. */
const ATTEMPT_TIMEOUT_MS = 7_000;

/**
 * Upstream models are occasionally overloaded (503), retired (404), or out of
 * free-tier quota (429). Quota is tracked per project *per model*, so a model
 * that is exhausted says nothing about its siblings. The chain therefore walks
 * flash-lite models, which sit on their own quota buckets. Lite replies stream
 * in under two seconds and handle every supported language, so a fallback still
 * feels normal rather than "busy".
 *
 * Every entry is a model the API list reports as available (probed
 * 2026-11-28). gemini-3.5-flash and gemini-3.7-flash were removed: they are
 * deprecated and silently re-routed, which added a slow hop for no benefit.
 */
export const CHAT_FALLBACK_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite',
];

/** How long to stop calling a model that reported an exhausted quota. */
const QUOTA_COOLDOWN_MS = 60_000;

/** How long to stop calling a model that reported a server-side outage. */
const BUSY_COOLDOWN_MS = 15_000;

/** Reads an HTTP-ish status off either a raw error or an SDK ApiError. */
function errorStatus(err) {
  const status = err?.status ?? err?.code ?? err?.error?.code;
  return typeof status === 'number' ? status : null;
}

/** True when the upstream error means "this model's quota is used up". */
function isQuotaError(err) {
  if (errorStatus(err) === 429) return true;
  const message = String(err?.message || '');
  return /RESOURCE_EXHAUSTED|exceeded your current quota/i.test(message);
}

export const CHAT_LANGUAGE_CODES = ['auto', 'en', 'ur', 'hi', 'de', 'pa'];

export const LANGUAGE_LABELS = {
  en: 'English',
  ur: 'Urdu',
  hi: 'Hindi',
  de: 'German',
  pa: 'Punjabi',
};

/**
 * Red-flag keyword sets. Each entry is tested against the raw user message.
 * Latin-script entries also catch romanized Urdu/Hindi/Punjabi, which is how
 * many users actually type on phones.
 */
const RED_FLAG_PATTERNS = {
  chestPain: [
    /\bchest\s*(pain|pressure|tightness|heaviness)\b/i,
    /\bpain\s+(in|on)\s+(my\s+)?chest\b/i,
    /\bcrushing\s+(chest|pain)\b/i,
    /\bheart\s+attack\b/i,
    /\bseene?\s+(mein|me|mai)\s+dard\b/i,
    /\bsine\s+(mein|me)\s+dard\b/i,
    /سینے\s+میں\s+(شدید\s+)?درد/,
    /دل\s+کا\s+دورہ/,
    /सीने\s+में\s+(तेज़\s+|तेज\s+)?दर्द/,
    /छाती\s+में\s+(तेज़\s+|तेज\s+)?दर्द/,
    /दिल\s+का\s+दौरा/,
    /\bbrustschmerz/i,
    /\bdruck\s+in\s+der\s+brust\b/i,
    /\bherzinfarkt\b/i,
    /ਛਾਤੀ\s+ਵਿੱਚ\s+ਦਰਦ/,
    /ਸੀਨੇ\s+ਵਿੱਚ\s+ਦਰਦ/,
    /ਦਿਲ\s+ਦਾ\s+ਦੌਰਾ/,
  ],
  breathing: [
    /\b(can'?t|cannot|unable\s+to)\s+(breathe|breath)\b/i,
    /\btrouble\s+breathing\b/i,
    /\bdifficulty\s+breathing\b/i,
    /\b(short|shortness)\s+of\s+breath\b/i,
    /\bcan'?t\s+get\s+(my\s+)?breath\b/i,
    /\bchoking\b/i,
    /\bsuffocating\b/i,
    /\bgasping\s+for\s+air\b/i,
    /\bsaans\s+(nahi|nahin|nhi)\b/i,
    /\bdam\s+ghut/i,
    /سانس\s+(نہیں|نہی)\s+(آ|ا)/,
    /سانس\s+لینے\s+میں/,
    /دم\s+گھٹ/,
    /सांस\s+(नहीं)\s+(आ|ले)/,
    /सांस\s+लेने\s+में/,
    /दम\s+घुट/,
    /\batemnot\b/i,
    /\b(keine\s+luft|kann\s+nicht\s+atmen)\b/i,
    /\bluftnot\b/i,
    /ਸਾਹ\s+(ਨਹੀਂ)\s+(ਆ|ਲੈ)/,
    /ਸਾਹ\s+ਲੈਣ\s+ਵਿੱਚ/,
    /ਦਮ\s+ਘੁਟ/,
  ],
  stroke: [
    /\bface\s+(is\s+)?droop(ing)?\b/i,
    /\bslurred\s+speech\b/i,
    /\b(can'?t|cannot|unable\s+to)\s+speak\b/i,
    /\bnumb(ness)?\s+(on\s+)?one\s+side\b/i,
    /\bweakness\s+(on\s+)?one\s+side\b/i,
    /\bsudden\s+(vision\s+loss|confusion)\b/i,
    /\bstroke\b/i,
    /\bfalij\b/i,
    /\blakwa\b/i,
    /فالج/,
    /منہ\s+ٹیڑھا/,
    /ایک\s+طرف\s+(کمزوری|بے\s+حسی)/,
    /लकवा/,
    /मुँह\s+टेढ़ा|मुंह\s+टेढ़ा/,
    /एक\s+तरफ\s+(कमजोरी|सुन्न)/,
    /\bschlaganfall\b/i,
    /\bgesichtslähmung\b/i,
    /\beinseitige\s+(lähmung|schwäche)\b/i,
    /ਲਕਵਾ/,
    /ਮੂੰਹ\s+ਟੇਢਾ/,
    /ਇੱਕ\s+ਪਾਸੇ\s+(ਕਮਜ਼ੋਰੀ|ਸੁੰਨ)/,
  ],
  severeBleeding: [
    /\bsevere\s+bleeding\b/i,
    /\bheavy\s+bleeding\b/i,
    /\bbleeding\s+(won'?t|will\s+not|doesn'?t)\s+stop\b/i,
    /\bblood\s+(is\s+)?spurting\b/i,
    /\b(coughing|vomiting)\s+(up\s+)?blood\b/i,
    /\bhemorrhage\b/i,
    /\bkhoon\s+(nahi|nahin|nhi)\s+ruk/i,
    /\bbahut\s+(zyada\s+)?khoon\b/i,
    /خون\s+(نہیں|نہی)\s+رک/,
    /بہت\s+(زیادہ\s+)?خون/,
    /खून\s+(नहीं)\s+रुक/,
    /बहुत\s+(ज़्यादा\s+|ज्यादा\s+)?खून/,
    /\bstarke\s+blutung/i,
    /\bblutung\s+(stoppt|hört)\s+nicht/i,
    /ਖੂਨ\s+(ਨਹੀਂ)\s+ਰੁਕ/,
    /ਬਹੁਤ\s+(ਜ਼ਿਆਦਾ\s+)?ਖੂਨ/,
  ],
  selfHarm: [
    /\bsuicid/i,
    /\bkill\s+myself\b/i,
    /\b(end|ending)\s+my\s+life\b/i,
    /\btake\s+my\s+own\s+life\b/i,
    /\b(self[-\s]?harm|hurt\s+myself)\b/i,
    /\b(don'?t|do\s+not)\s+want\s+to\s+live\b/i,
    /\bwant\s+to\s+die\b/i,
    /\bkhudkushi\b/i,
    /\bkhud\s+ko\s+maar\b/i,
    /\bapni\s+jaan\s+(dena|lena)\b/i,
    /خودکشی/,
    /خود\s+کو\s+مار/,
    /اپنی\s+جان/,
    /مرنا\s+چاہتا/,
    /आत्महत्या/,
    /खुद\s+को\s+मार/,
    /अपनी\s+जान/,
    /मरना\s+चाहता/,
    /\bselbstmord\b/i,
    /\bsuizid\b/i,
    /\bumbringen\b/i,
    /\bnicht\s+mehr\s+leben\b/i,
    /ਖੁਦਕੁਸ਼ੀ/,
    /ਆਪਣੇ\s+ਆਪ\s+ਨੂੰ\s+ਮਾਰ/,
    /ਮਰਨਾ\s+ਚਾਹੁੰਦਾ/,
  ],
};

const CATEGORY_ORDER = ['chestPain', 'breathing', 'stroke', 'severeBleeding', 'selfHarm'];

/**
 * Returns the emergency category found in `text`, or null.
 * Runs in server code before any model call.
 */
export function detectRedFlag(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  for (const category of CATEGORY_ORDER) {
    if (RED_FLAG_PATTERNS[category].some((pattern) => pattern.test(text))) {
      return category;
    }
  }
  return null;
}

/**
 * Emergency reply per language. The first sentence is always the required
 * instruction to stop and contact local emergency services.
 */
export const EMERGENCY_REPLIES = {
  en: 'Stop and contact your local emergency services now. Call your local emergency number (for example 911, 112, or 108) or go to the nearest emergency department. Do not drive yourself. I am an AI assistant and cannot help with an emergency — please stay with someone until help arrives.',
  ur: 'ابھی رک جائیں اور اپنے مقامی ایمرجنسی سروسز سے رابطہ کریں۔ اپنے ملک کا ایمرجنسی نمبر (مثلاً 1122، 911 یا 112) ملائیں یا قریبی ایمرجنسی ڈیپارٹمنٹ جائیں۔ خود گاڑی نہ چلائیں۔ میں ایک AI اسسٹنٹ ہوں اور ہنگامی صورتحال میں مدد نہیں کر سکتا — جب تک مدد نہ پہنچے کسی کے ساتھ رہیں۔',
  hi: 'अभी रुकिए और तुरंत अपनी स्थानीय आपातकालीन सेवा से संपर्क करें। अपने देश का आपातकालीन नंबर (जैसे 112, 108 या 911) मिलाएँ या नज़दीकी आपातकालीन विभाग जाएँ। खुद गाड़ी न चलाएँ। मैं एक AI सहायक हूँ और आपात स्थिति में मदद नहीं कर सकता — मदद आने तक किसी के साथ रहें।',
  de: 'Hören Sie sofort auf und kontaktieren Sie jetzt den örtlichen Notruf. Rufen Sie die Notrufnummer Ihres Landes (zum Beispiel 112 oder 911) an oder gehen Sie in die nächste Notaufnahme. Fahren Sie nicht selbst. Ich bin ein KI-Assistent und kann bei einem Notfall nicht helfen — bleiben Sie bitte bei jemandem, bis Hilfe eintrifft.',
  pa: 'ਹੁਣੇ ਰੁਕੋ ਅਤੇ ਆਪਣੀ ਸਥਾਨਕ ਐਮਰਜੈਂਸੀ ਸੇਵਾ ਨਾਲ ਤੁਰੰਤ ਸੰਪਰਕ ਕਰੋ। ਆਪਣੇ ਦੇਸ਼ ਦਾ ਐਮਰਜੈਂਸੀ ਨੰਬਰ (ਜਿਵੇਂ 112, 108 ਜਾਂ 911) ਮਿਲਾਓ ਜਾਂ ਨਜ਼ਦੀਕੀ ਐਮਰਜੈਂਸੀ ਵਿਭਾਗ ਜਾਓ। ਆਪਣੇ ਆਪ ਗੱਡੀ ਨਾ ਚਲਾਓ। ਮੈਂ ਇੱਕ AI ਸਹਾਇਕ ਹਾਂ ਅਤੇ ਐਮਰਜੈਂਸੀ ਵਿੱਚ ਮਦਦ ਨਹੀਂ ਕਰ ਸਕਦਾ — ਮਦਦ ਆਉਣ ਤੱਕ ਕਿਸੇ ਨਾਲ ਰਹੋ।',
};

/** Best-effort language detection used for the emergency reply and logs. */
export function detectLanguage(text, requested = 'auto') {
  if (requested && requested !== 'auto' && LANGUAGE_LABELS[requested]) {
    return requested;
  }
  const value = typeof text === 'string' ? text : '';
  if (/[\u0600-\u06FF]/.test(value)) return 'ur';
  if (/[\u0A00-\u0A7F]/.test(value)) return 'pa';
  if (/[\u0900-\u097F]/.test(value)) return 'hi';
  if (
    /[äöüß]/i.test(value) ||
    /\b(ich|habe|schmerz|schmerzen|arzt|krankenhaus|atemnot|brustschmerz|nicht|mein|meine)\b/i.test(
      value
    )
  ) {
    return 'de';
  }
  if (
    /\b(dard|ghutne|thakan|bukhar|dawa|ilaj|mera|meri|mujhe|kya|kaise|hai|nahi|seene|saans|tabiyat)\b/i.test(
      value
    )
  ) {
    return 'ur';
  }
  return 'en';
}

const LANGUAGE_INSTRUCTIONS = {
  en: 'Reply in English.',
  ur: 'Reply in Urdu (اردو). Use right-to-left friendly plain text.',
  hi: 'Reply in Hindi (हिन्दी).',
  de: 'Reply in German (Deutsch).',
  pa: 'Reply in Punjabi (ਪੰਜਾਬੀ, Gurmukhi script).',
};

export function buildSystemPrompt(language = 'en') {
  const languageRule =
    LANGUAGE_INSTRUCTIONS[language] || 'Reply in the same language the user writes in.';
  // Kept short on purpose: this text is re-sent on every request, so every
  // sentence here is a cost paid per turn. The rules are unchanged, just
  // stated once each.
  return [
    'You are the Nevrossa health information assistant in a product demo. You are not a clinician.',
    'Give general, plain-language health information only. Never diagnose, never name or recommend a medicine or dose, and never interpret test results for a specific person.',
    'Tell the user to see a licensed clinician or pharmacist for decisions about their health, and say when a symptom needs urgent or emergency care.',
    'If the user describes a medical emergency, tell them to stop and contact local emergency services immediately.',
    'Never ask for or repeat names, patient IDs, record numbers, addresses or phone numbers. Do not claim access to the user\'s records, vitals, labs, claims or insurance.',
    languageRule,
    'Supported languages: English, Urdu, Hindi, German, Punjabi. If the user writes another language, reply in the closest supported one, or English if unclear.',
    'Keep replies calm and under 200 words. Ask at most one clarifying question.',
  ].join(' ');
}

/**
 * Validates a /api/chat request body.
 * Returns { ok: true, message, language, history } or { ok: false, error }.
 */
export function validateChatRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'A JSON request body is required.' };
  }

  const { message, language = 'auto', history } = body;

  if (typeof message !== 'string' || !message.trim()) {
    return { ok: false, error: 'Please type a message before sending.' };
  }

  const trimmed = message.trim();
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Messages are limited to ${MAX_MESSAGE_LENGTH} characters. Please shorten your message.`,
    };
  }

  if (!CHAT_LANGUAGE_CODES.includes(language)) {
    return { ok: false, error: 'Choose a valid language.' };
  }

  let safeHistory = [];
  if (history !== undefined) {
    if (!Array.isArray(history)) {
      return { ok: false, error: 'Conversation history must be an array.' };
    }
    if (history.length > MAX_HISTORY_MESSAGES) {
      return { ok: false, error: 'Conversation history is too long.' };
    }
    for (const entry of history) {
      if (!entry || typeof entry !== 'object') {
        return { ok: false, error: 'Conversation history contains an invalid message.' };
      }
      const { role, text } = entry;
      if (role !== 'user' && role !== 'model') {
        return { ok: false, error: 'Conversation history contains an invalid role.' };
      }
      if (typeof text !== 'string' || !text.trim()) {
        return { ok: false, error: 'Conversation history contains an empty message.' };
      }
      if (text.length > MAX_MESSAGE_LENGTH) {
        return { ok: false, error: 'Conversation history contains a message that is too long.' };
      }
      safeHistory.push({ role, text: text.trim() });
    }

    // Oldest turns are dropped first so the replayed history stays inside the
    // character budget. The newest exchange is always kept.
    let historyChars = safeHistory.reduce((total, entry) => total + entry.text.length, 0);
    while (safeHistory.length > 0 && historyChars > MAX_HISTORY_CHARS) {
      historyChars -= safeHistory[0].text.length;
      safeHistory.shift();
    }
  }

  return { ok: true, message: trimmed, language, history: safeHistory };
}

/** Maps the validated history plus new message into Gemini `contents`. */
export function buildContents(message, history) {
  const contents = history.map((entry) => ({
    role: entry.role,
    parts: [{ text: entry.text }],
  }));
  contents.push({ role: 'user', parts: [{ text: message }] });
  return contents;
}

/**
 * Express handler factory for POST /api/chat.
 * Streams newline-delimited JSON events:
 *   { type: 'meta',   language, redFlag }
 *   { type: 'delta',  text }
 *   { type: 'error',  message }
 *   { type: 'done' }
 *
 * The model call is bounded by CHAT_TIMEOUT_MS: the SDK's own retry policy is
 * disabled and an AbortSignal cancels the stream, so the client always receives
 * a final event instead of an endless "typing" indicator.
 */
export function createChatHandler({
  getAi,
  modelId,
  fallbackModels = CHAT_FALLBACK_MODELS,
  timeoutMs = CHAT_TIMEOUT_MS,
  logger = console,
}) {
  // Kept per handler instance (i.e. per server process). `preferred` is the
  // model that last answered, so follow-up questions skip the models that are
  // down instead of paying their failure latency on every turn. `coolingUntil`
  // holds models we should not call again for a little while.
  let preferred = null;
  const coolingUntil = new Map();

  return async function chatHandler(req, res) {
    const startedAt = Date.now();
    const parsed = validateChatRequest(req.body);

    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const language = detectLanguage(parsed.message, parsed.language);
    const redFlag = detectRedFlag(parsed.message);

    // The model that eventually answered, if any. Declared before logMeta so
    // the emergency and configuration paths can log it too.
    let usedModel = null;

    // Built once per request (the fallback loop used to rebuild it per attempt).
    const systemPrompt = buildSystemPrompt(language);
    const historyChars = parsed.history.reduce((total, entry) => total + entry.text.length, 0);

    // Metadata only: no message text, no identifiers. The character counts make
    // prompt bloat visible in the logs without logging any of the prompt.
    const logMeta = (extra = {}) =>
      logger.log(
        JSON.stringify({
          event: 'chat_request',
          language,
          messageLength: parsed.message.length,
          historyLength: parsed.history.length,
          historyChars,
          systemPromptChars: systemPrompt.length,
          promptChars: systemPrompt.length + historyChars + parsed.message.length,
          redFlag: Boolean(redFlag),
          latencyMs: Date.now() - startedAt,
          model: usedModel ?? null,
          ...extra,
        })
      );

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const send = (event) => {
      // The browser may have navigated away or dropped the connection.
      if (res.writableEnded || res.destroyed) return;
      res.write(`${JSON.stringify(event)}\n`);
    };
    send({ type: 'meta', language, redFlag: Boolean(redFlag) });

    // Red-flag check runs before the model is called.
    if (redFlag) {
      send({ type: 'delta', text: EMERGENCY_REPLIES[language] || EMERGENCY_REPLIES.en });
      send({ type: 'done' });
      res.end();
      logMeta({ streamed: false, emergencyHandled: true });
      return;
    }

    const ai = getAi();
    if (!ai) {
      send({
        type: 'error',
        message:
          'The AI assistant is not configured on this server yet. Add GEMINI_API_KEY to the server environment and try again.',
      });
      res.end();
      logMeta({ streamed: false, failed: true, reason: 'missing_api_key' });
      return;
    }

    const deadline = Date.now() + timeoutMs;
    const candidates = [modelId, ...fallbackModels].filter(
      (model, index, list) => typeof model === 'string' && model && list.indexOf(model) === index
    );

    // Try the model that last worked first, then healthy models, then any that
    // are cooling down (still better than failing outright).
    const now = Date.now();
    const isCooling = (model) => (coolingUntil.get(model) ?? 0) > now;
    const ordered = preferred && candidates.includes(preferred)
      ? [preferred, ...candidates.filter((model) => model !== preferred)]
      : candidates;
    const modelsToTry = [
      ...ordered.filter((model) => !isCooling(model)),
      ...ordered.filter(isCooling),
    ];
    const remainMs = () => deadline - Date.now();

    let replySent = false;
    let timedOut = false;
    let emptyReply = false;
    let quotaExhausted = false;
    let lastError = null;

    // Stop the upstream call as soon as the client goes away.
    let activeController = null;
    res.on('close', () => activeController?.abort());

    for (const model of modelsToTry) {
      if (res.destroyed) break;
      const remaining = remainMs();
      if (remaining <= 0) {
        timedOut = true;
        break;
      }
      // Cap each attempt so a stalled primary model cannot eat the whole
      // budget and starve the fallbacks. The overall deadline still holds.
      const budget = Math.min(remaining, ATTEMPT_TIMEOUT_MS);

      // AbortSignal bounds the whole attempt. The SDK retries are disabled so a
      // 503 surfaces in seconds instead of backing off silently for minutes.
      const controller = new AbortController();
      // `budget` bounds time-to-first-token: a stalled model must not eat the
      // turn. Once the first chunk arrives the attempt is alive, so the timer is
      // re-armed to the remaining overall budget — otherwise a long but healthy
      // reply was aborted mid-sentence at 7s and streamed as a truncated answer.
      let timer = setTimeout(() => controller.abort(), budget);
      const rearmToDeadline = () => {
        clearTimeout(timer);
        timer = setTimeout(() => controller.abort(), Math.max(0, remainMs()));
      };
      activeController = controller;
      let streamedThisAttempt = false;

      try {
        // 503 UNAVAILABLE is retried three times total; every other error fails fast.
        const stream = await withGeminiRetry(
          () =>
            ai.models.generateContentStream({
              model,
              contents: buildContents(parsed.message, parsed.history),
              config: {
                systemInstruction: systemPrompt,
                temperature: 0.4,
                maxOutputTokens: 900,
                abortSignal: controller.signal,
                // No `timeout` here: the SDK forwards it to Google as a request
                // deadline and rejects anything below 10s. The AbortSignal above is
                // our timer. The SDK's own retries stay off so each attempt is bounded
                // by withGeminiRetry instead of backing off silently for a minute.
                httpOptions: { retryOptions: { attempts: 1 } },
              },
            }),
          { signal: controller.signal, label: `chat:${model}`, logger }
        );

        for await (const chunk of stream) {
          const text = chunk?.text;
          if (text) {
            if (!streamedThisAttempt) rearmToDeadline();
            streamedThisAttempt = true;
            send({ type: 'delta', text });
          }
        }

        if (streamedThisAttempt) {
          replySent = true;
          usedModel = model;
          preferred = model;
          coolingUntil.delete(model);
          break;
        }

        // Model reachable but produced nothing; try the next one.
        emptyReply = true;
        coolingUntil.set(model, Date.now() + BUSY_COOLDOWN_MS);
      } catch (err) {
        lastError = err;
        timedOut = controller.signal.aborted;

        // Remember which models are unusable so the next request goes straight
        // to one that works instead of retrying the same dead models.
        if (isQuotaError(err)) {
          quotaExhausted = true;
          coolingUntil.set(model, Date.now() + QUOTA_COOLDOWN_MS);
        } else if (errorStatus(err) === 404) {
          coolingUntil.set(model, Date.now() + QUOTA_COOLDOWN_MS);
        } else if ((errorStatus(err) ?? 500) >= 500) {
          coolingUntil.set(model, Date.now() + BUSY_COOLDOWN_MS);
        }

        // A partial reply was already streamed: retrying would duplicate text.
        if (streamedThisAttempt) {
          replySent = true;
          usedModel = model;
          break;
        }
      } finally {
        clearTimeout(timer);
      }
    }

    if (replySent) {
      send({ type: 'done' });
      logMeta({ streamed: true });
    } else if (timedOut) {
      send({
        type: 'error',
        message: `The assistant took longer than ${Math.round(
          timeoutMs / 1000
        )} seconds to answer, so the request was stopped. Please try again.`,
      });
      logMeta({ streamed: false, failed: true, reason: 'timeout' });
    } else if (emptyReply) {
      send({
        type: 'error',
        message: 'The assistant returned an empty reply. Please try rephrasing your question.',
      });
      logMeta({ streamed: false, failed: true, reason: 'empty_reply' });
    } else {
      // Metadata only: never prompt text, never the API key.
      const status = lastError?.status ?? lastError?.code ?? null;
      logger.error(
        JSON.stringify({
          event: 'chat_error',
          language,
          messageLength: parsed.message.length,
          latencyMs: Date.now() - startedAt,
          errorName: lastError?.name || 'Error',
          errorCode: status,
          model: modelId,
        })
      );
      send({
        type: 'error',
        message: quotaExhausted
          ? 'The assistant has used up its Gemini request quota for now. Please try again in a few minutes. If this is an emergency, contact your local emergency services now.'
          : isGeminiUnavailable(lastError)
            ? AI_BUSY_MESSAGE
            : 'The AI assistant is temporarily unavailable. Please try again in a moment. If this is an emergency, contact your local emergency services now.',
      });
      logMeta({ streamed: false, failed: true, reason: 'upstream_error', status });
    }

    res.end();
  };
}
