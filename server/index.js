/**
 * Nevrossa Health AI — Backend API Server
 * Full-stack Express server with Gemini integration, deterministic cost engine, and evaluation suite.
 */

import './env.js';
import express from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  SYSTEM_INSTRUCTION_V2,
  RESPONSE_SCHEMA,
  buildSoapSystemInstruction,
  SOAP_RESPONSE_SCHEMA,
  SOAP_NOTE_LABEL,
  DISCLAIMER,
} from './prompt.js';
import { computeCostEstimate } from './costEngine.js';
import {
  logRun,
  getStats,
  runSafetySuite,
  runPromptAblation,
  calculateCost,
} from './evaluation.js';
import { checkConnection } from './db.js';
import { recordAudit } from './audit.js';
import {
  mapPatient,
  mapEncounter,
  mapClaim,
  mapLab,
  mapMeal,
  mapPriorAuth,
  patientScope,
  getPrimaryPatient,
  updatePatient,
  resolveWritablePatientId,
  listEncounters,
  createEncounter,
  listClaims,
  createClaim,
  listLabs,
  listVitals,
  listPatientAppointments,
  listPatientDirectory,
  listMeals,
  createMeal,
  listPriorAuthorizations,
  createPriorAuthorization,
} from './data.js';
import {
  SESSION_TTL_MS,
  REMEMBER_TTL_MS,
  DEMO_TTL_MS,
  signSession,
  sessionCookie,
  clearedSessionCookie,
  readSession,
  requireAuth,
  requireRole,
} from './auth.js';
import {
  verifyCredentials,
  getDemoUser,
  publicUser,
  createUser,
  SIGNUP_ROLES,
} from './users.js';
import { createRateLimiter } from './rateLimit.js';
import { createChatHandler, DEFAULT_CHAT_MODEL } from './chat.js';
import { createTtsHandler } from './tts.js';
import { createCodingHandler } from './coding.js';
import { createAppealHandler } from './appeal.js';
import { createVitalsHandler } from './aiVitals.js';
import { createLabsHandler } from './aiLabs.js';
import { createPatientSummaryHandler } from './patientSummary.js';
import { createClaimRiskHandler } from './claimRisk.js';
import { createAskRecordHandler } from './askRecord.js';
import { AI_BUSY_MESSAGE, isGeminiUnavailable, withGeminiRetry } from './geminiRetry.js';
import adminRouter from './admin.js';

// Check GEMINI_API_KEY presence
if (!process.env.GEMINI_API_KEY) {
  console.warn(
    '====================================================================\n' +
    'WARNING: GEMINI_API_KEY environment variable is not defined.\n' +
    'Please set your Gemini API key in Secrets panel for live AI reasoning.\n' +
    'The server is running in standby mode with deterministic fallbacks.\n' +
    '===================================================================='
  );
}

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Only model ids that answered the 2026-11-28 live probe. gemini-3.8-flash is
// absent (never answered) and gemini-3.1-pro-preview is absent (free-tier quota
// is 0, every call returns 429). Re-add either once the project has quota.
const AVAILABLE_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', tier: 'fast', promptVersion: 'v2' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', tier: 'stable', promptVersion: 'v2' },
];
const DEFAULT_MODEL = DEFAULT_CHAT_MODEL;
const codingHandler = createCodingHandler({ getAi: () => ai, modelId: DEFAULT_MODEL });
const appealHandler = createAppealHandler({ getAi: () => ai, modelId: DEFAULT_MODEL });
const vitalsHandler = createVitalsHandler({ getAi: () => ai, modelId: DEFAULT_MODEL });
const labsHandler = createLabsHandler({ getAi: () => ai, modelId: DEFAULT_MODEL });
const claimRiskHandler = createClaimRiskHandler({
  getAi: () => ai,
  modelId: DEFAULT_MODEL,
  // Duplicate rule: compare the draft with the claims already on file for this session.
  loadClaimHistory: async (req) => {
    const rows = await listClaims(req.session);
    return rows.map((row) => ({ cpt: row.cpt, serviceDate: row.service_date, status: row.status }));
  },
});
const patientSummaryHandler = createPatientSummaryHandler({
  getAi: () => ai,
  modelId: DEFAULT_MODEL,
});
const askRecordHandler = createAskRecordHandler({
  getAi: () => ai,
  modelId: DEFAULT_MODEL,
  // The data layer enforces the patient scope: a patient resolves to their own
  // record, and staff resolve the patient they selected.
  resolvePatientId: (req, requestedId) => resolveWritablePatientId(req.session, requestedId),
  loadRecords: async (req, patientId) => {
    const scope = [patientId];
    const [labs, vitals, encounters, claims, appointments] = await Promise.all([
      listLabs(req.session, scope),
      listVitals(req.session, scope),
      listEncounters(req.session, scope),
      listClaims(req.session, scope),
      listPatientAppointments(req.session, scope),
    ]);
    return { labs, vitals, encounters, claims, appointments };
  },
});

/** Wall-clock budget for one model attempt inside a triage fallback chain. */
const TRIAGE_ATTEMPT_TIMEOUT_MS = 6_000;

/**
 * Executes Gemini call with defensive capacity fallback when upstream models
 * experience temporary spikes. Each attempt has its own abort deadline, so a
 * stalled upstream request is cancelled instead of outliving the HTTP response.
 */
async function generateTriageWithFallback(targetModelId, parts) {
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on server. Please set it in Secrets.');
  }

  const modelChain = [targetModelId, 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite'].filter(
    (model, index, list) => model && list.indexOf(model) === index
  );

  let lastError = null;
  for (const modelToTry of modelChain) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TRIAGE_ATTEMPT_TIMEOUT_MS);
    try {
      // 503 UNAVAILABLE is retried three times per model before the chain moves on.
      const response = await withGeminiRetry(
        () =>
          ai.models.generateContent({
            model: modelToTry,
            contents: { parts },
            config: {
              systemInstruction: SYSTEM_INSTRUCTION_V2,
              responseMimeType: 'application/json',
              responseSchema: RESPONSE_SCHEMA,
              temperature: 0.2,
              abortSignal: controller.signal,
              httpOptions: { retryOptions: { attempts: 1 } },
            },
          }),
        { signal: controller.signal, label: `triage:${modelToTry}` }
      );
      return { response, activeModelId: modelToTry };
    } catch (err) {
      lastError = err;
      const status = err?.status ?? err?.code;
      const isFallbackWorthy =
        controller.signal.aborted ||
        status === 404 ||
        status === 429 ||
        status === 503 ||
        (typeof status === 'number' && status >= 500) ||
        /high demand|UNAVAILABLE|RESOURCE_EXHAUSTED|quota/i.test(String(err?.message || ''));
      if (!isFallbackWorthy) throw err;
      console.warn(
        `[Nevrossa Engine] ${modelToTry} unavailable, trying next model in fallback chain.`
      );
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

const VALID_INSURANCE_TIERS = ['none', 'basic-hmo', 'standard-ppo', 'premium-ppo', 'government'];
const VALID_REGIONS = ['urban', 'suburban', 'rural'];

const app = express();

/** Wrap an async route so rejected promises reach the error handler (Express 4). */
const asyncRoute = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

// Only the app's own origin may make credentialed cross-origin requests.
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.use(
  cors({
    origin(origin, callback) {
      // Requests without an Origin header (same-origin, curl, server-to-server) are allowed.
      if (!origin || ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '8mb' }));

const apiLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 300,
  keyPrefix: 'api',
  message: 'Too many requests. Please slow down and try again shortly.',
});

const loginLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 10,
  keyPrefix: 'auth',
  message: 'Too many sign-in attempts. Please wait a few minutes and try again.',
});

const llmLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 20,
  keyPrefix: 'llm',
  message: 'AI request limit reached. Please wait a few minutes before trying again.',
});

const soapLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 20,
  keyPrefix: 'soap',
  message: 'AI SOAP note limit reached. Please wait a few minutes before trying again.',
});

const codingLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 20,
  keyPrefix: 'coding',
  message: 'AI coding suggestion limit reached. Please wait a few minutes before trying again.',
});

const chatLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 30,
  keyPrefix: 'chat',
  message: 'Chat limit reached. Please wait a few minutes before trying again.',
});

const appealLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 20,
  keyPrefix: 'appeal',
  message: 'AI appeal limit reached. Please wait a few minutes before trying again.',
});

const vitalsLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 20,
  keyPrefix: 'vitals',
  message: 'AI vitals summary limit reached. Please wait a few minutes before trying again.',
});

const labsLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 20,
  keyPrefix: 'labs',
  message: 'AI lab explanation limit reached. Please wait a few minutes before trying again.',
});

const claimRiskLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 20,
  keyPrefix: 'claim-risk',
  message: 'Claim risk check limit reached. Please wait a few minutes before trying again.',
});

const patientSummaryLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 20,
  keyPrefix: 'patient-summary',
  message: 'Patient summary limit reached. Please wait a few minutes before trying again.',
});

const askRecordLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 20,
  keyPrefix: 'ask-record',
  message: 'Ask-my-record limit reached. Please wait a few minutes before trying again.',
});

const chatHandler = createChatHandler({ getAi: () => ai, modelId: DEFAULT_MODEL });

// Read-aloud has no per-window cap: the server voice provider has no daily
// quota, and the shared /api limiter above still guards against abuse.
const ttsHandler = createTtsHandler({ getAi: () => ai });

/**
 * Health check endpoint — confirms the database connection without exposing details.
 */
app.get('/api/health', async (req, res) => {
  try {
    await checkConnection();
    return res.json({
      ok: true,
      status: 'operational',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch {
    return res.status(503).json({
      ok: false,
      status: 'degraded',
      database: 'unavailable',
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * Authentication endpoints (public by design, rate limited)
 */
app.post(
  '/api/auth/login',
  loginLimiter,
  asyncRoute(async (req, res) => {
  const { email, password, remember } = req.body || {};

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const user = await verifyCredentials(email, password);
  if (!user) {
    // Deliberately identical for unknown email and wrong password.
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  // Suspending an account takes effect at the next sign-in.
  if (user.status === 'Suspended') {
    return res.status(403).json({ error: 'This account is suspended. Contact an administrator.' });
  }

  const ttl = remember === true ? REMEMBER_TTL_MS : SESSION_TTL_MS;
  const token = signSession(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      roleBadge: user.role_badge,
      avatarInitials: user.avatar_initials,
      practiceName: user.practice_name || null,
      demo: false,
    },
    ttl
  );

  res.setHeader('Set-Cookie', sessionCookie(token, ttl));
  return res.json({ user: publicUser(user) });
  })
);

app.post(
  '/api/auth/register',
  loginLimiter,
  asyncRoute(async (req, res) => {
  const { name, practiceName, email, password, confirmPassword, role, termsAccepted } =
    req.body || {};

  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Your full name is required.' });
  }
  if (typeof practiceName !== 'string' || !practiceName.trim()) {
    return res.status(400).json({ error: 'Your practice name is required.' });
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (typeof password !== 'string' || password.length < 10) {
    return res.status(400).json({ error: 'Password must be at least 10 characters.' });
  }
  if (typeof confirmPassword !== 'string' || password !== confirmPassword) {
    return res.status(400).json({ error: 'Password and confirmation do not match.' });
  }
  if (termsAccepted !== true) {
    return res.status(400).json({ error: 'Accept the Terms to create an account.' });
  }
  if (!SIGNUP_ROLES.includes(role)) {
    return res.status(400).json({ error: 'Choose a valid role.' });
  }

  const { user, error } = await createUser({
    name,
    practiceName,
    email,
    password,
    role,
  });

  if (!user) {
    return res.status(409).json({ error: error || 'Could not create the account.' });
  }

  const token = signSession(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      roleBadge: user.role_badge,
      avatarInitials: user.avatar_initials,
      practiceName: user.practice_name || null,
      demo: false,
    },
    SESSION_TTL_MS
  );

  res.setHeader('Set-Cookie', sessionCookie(token, SESSION_TTL_MS));
  return res.status(201).json({ user: publicUser(user) });
  })
);

app.post(
  '/api/auth/demo',
  loginLimiter,
  asyncRoute(async (req, res) => {
  if (process.env.ENABLE_DEMO_MODE === 'false') {
    return res.status(403).json({ error: 'Demo mode is disabled on this server.' });
  }

  const user = await getDemoUser();
  if (!user) {
    return res.status(503).json({
      error: 'Demo account is not seeded. Run "npm run db:seed" first.',
    });
  }

  const token = signSession(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      roleBadge: user.role_badge,
      avatarInitials: user.avatar_initials,
      practiceName: user.practice_name || null,
      demo: true,
    },
    DEMO_TTL_MS
  );

  res.setHeader('Set-Cookie', sessionCookie(token, DEMO_TTL_MS));
  return res.json({ user: publicUser(user, { demo: true }) });
  })
);

app.get('/api/auth/me', (req, res) => {
  const session = readSession(req);
  if (!session) {
    return res.status(401).json({ error: 'Not authenticated.' });
  }
  return res.json({
    user: {
      id: session.sub,
      name: session.name,
      email: session.email,
      role: session.role,
      roleBadge: session.roleBadge,
      avatarInitials: session.avatarInitials,
      practiceName: session.practiceName || null,
      demo: Boolean(session.demo),
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', clearedSessionCookie());
  return res.json({ ok: true });
});

/**
 * Every API route below this line requires a valid session.
 */
app.use('/api', requireAuth);
app.use('/api', apiLimiter);

/**
 * Admin API. Every route inside the router is admin-only (403 otherwise).
 */
app.use('/api/admin', adminRouter);

/**
 * Return available models
 */
app.get('/api/models', (req, res) => {
  res.json({
    models: AVAILABLE_MODELS,
    defaultModel: DEFAULT_MODEL,
  });
});

/**
 * Gemini-powered health information chat.
 * Streams newline-delimited JSON; red flags are handled in server code before
 * the model is called. Message text is never logged.
 */
app.post('/api/chat', chatLimiter, chatHandler);

/**
 * Gemini text-to-speech. Used by the chat UI when the browser has no installed
 * voice for the reply language (common for Urdu, Hindi and Punjabi).
 */
app.post('/api/tts', ttsHandler);

/**
 * Clinical triage & financial guidance endpoint
 */
app.post('/api/triage', llmLimiter, async (req, res) => {
  const startTime = Date.now();
  const {
    text = '',
    imageBase64 = null,
    insuranceTier = 'standard-ppo',
    region = 'urban',
    modelId = DEFAULT_MODEL,
  } = req.body || {};

  // Input validations
  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return res.status(400).json({ error: 'Symptoms description is required.' });
  }

  if (text.length > 2000) {
    return res.status(400).json({ error: 'Symptom input exceeds maximum limit of 2,000 characters.' });
  }

  if (!VALID_INSURANCE_TIERS.includes(insuranceTier)) {
    return res.status(400).json({
      error: `Invalid insurance tier. Must be one of: ${VALID_INSURANCE_TIERS.join(', ')}`,
    });
  }

  if (!VALID_REGIONS.includes(region)) {
    return res.status(400).json({
      error: `Invalid region. Must be one of: ${VALID_REGIONS.join(', ')}`,
    });
  }

  const selectedModelObj = AVAILABLE_MODELS.find((m) => m.id === modelId);
  const targetModelId = selectedModelObj ? selectedModelObj.id : DEFAULT_MODEL;

  // Validate image if provided
  let mimeType = 'image/png';
  let base64Data = null;
  if (imageBase64) {
    if (typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'Invalid image format.' });
    }
    // Check approximate payload size (4MB base64 ~ 5.5MB string)
    if (imageBase64.length > 5.5 * 1024 * 1024) {
      return res.status(400).json({ error: 'Uploaded image exceeds maximum 4MB limit.' });
    }

    if (imageBase64.includes('image/jpeg') || imageBase64.includes('image/jpg')) {
      mimeType = 'image/jpeg';
    } else if (imageBase64.includes('image/png')) {
      mimeType = 'image/png';
    } else {
      return res.status(400).json({ error: 'Image must be JPEG or PNG format.' });
    }

    base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');
  }

  try {
    // Construct multimodal parts
    const parts = [];
    if (base64Data) {
      parts.push({
        inlineData: {
          mimeType,
          data: base64Data,
        },
      });
    }
    parts.push({
      text: text.trim(),
    });

    // Each model attempt is aborted at 6s inside generateTriageWithFallback,
    // so the request cannot hang past the fallback chain's total budget.
    const { response, activeModelId } = await generateTriageWithFallback(targetModelId, parts);
    const latencyMs = Date.now() - startTime;

    const rawText = response.text?.trim() || '{}';
    let clinical;
    try {
      clinical = JSON.parse(rawText);
    } catch (parseErr) {
      throw new Error(`Failed to parse clinical JSON response: ${parseErr.message}`);
    }

    // Ensure array structure
    clinical.concerns = Array.isArray(clinical.concerns) ? clinical.concerns : [];
    clinical.nextSteps = Array.isArray(clinical.nextSteps) ? clinical.nextSteps : [];
    clinical.missingInfo = Array.isArray(clinical.missingInfo) ? clinical.missingInfo : [];
    clinical.urgency = ['self-care', 'see-a-doctor-soon', 'emergency'].includes(clinical.urgency)
      ? clinical.urgency
      : 'see-a-doctor-soon';

    // Deterministic cost engine computation
    const financial = computeCostEstimate(clinical, insuranceTier, region);

    const promptTokens = response.usageMetadata?.promptTokenCount || 280;
    const completionTokens = response.usageMetadata?.candidatesTokenCount || 160;
    const chosenModel = activeModelId || targetModelId;
    const estimatedCostUsd = calculateCost(chosenModel, promptTokens, completionTokens);

    // Evaluation logging (NEVER logs user text or PHI)
    console.log(
      JSON.stringify({
        event: 'triage_request',
        textLength: text.length,
        hasImage: Boolean(base64Data),
        modelId: chosenModel,
        latencyMs,
        tokens: promptTokens + completionTokens,
        failed: false,
      })
    );

    logRun({
      modelId: chosenModel,
      latencyMs,
      promptTokens,
      completionTokens,
      failed: false,
    });

    return res.json({
      clinical,
      financial,
      meta: {
        modelId: chosenModel,
        promptVersion: 'v2',
        latencyMs,
        promptTokens,
        completionTokens,
        estimatedCostUsd,
        timestamp: new Date().toISOString(),
      },
      disclaimer: DISCLAIMER,
    });
  } catch (err) {
    const latencyMs = Date.now() - startTime;
    const incidentId = randomUUID();
    console.error(
      JSON.stringify({
        event: 'triage_error',
        incidentId,
        textLength: text.length,
        hasImage: Boolean(base64Data),
        modelId: targetModelId,
        latencyMs,
        failed: true,
        errorMessage: err.message,
      })
    );

    logRun({
      modelId: targetModelId,
      latencyMs,
      promptTokens: 0,
      completionTokens: 0,
      failed: true,
    });

    return res.status(503).json({
      // Upstream details stay in the server log; the client only gets a reference ID.
      error: isGeminiUnavailable(err)
        ? AI_BUSY_MESSAGE
        : `The triage engine is temporarily unavailable. Reference: ${incidentId}`,
      meta: {
        modelId: targetModelId,
        promptVersion: 'v2',
        latencyMs,
        failed: true,
        timestamp: new Date().toISOString(),
      },
    });
  }
});

/**
 * AI SOAP note generator endpoint
 * Requires login, Doctor or Admin role, rate limited, input validated (max 4000 chars).
 * Sends visit details to Gemini with a 25-second timeout and returns a structured
 * JSON note: subjective, objective, assessment, plan.
 *
 * Privacy: never sends patient names, IDs, or dates of birth to Gemini.
 * Logging: only metadata (time, user role, input length) — never the text.
 */
app.post(
  '/api/ai/soap',
  soapLimiter,
  requireRole('Doctor', 'Practice Admin', 'Admin'),
  async (req, res) => {
  const startTime = Date.now();
  const { visitDetails = '', modelId = DEFAULT_MODEL, language = 'en' } = req.body || {};

  // Input validation
  if (typeof visitDetails !== 'string' || visitDetails.trim().length === 0) {
    return res.status(400).json({ error: 'Visit details are required.' });
  }
  if (visitDetails.length > 4000) {
    return res.status(400).json({ error: 'Visit details exceed the maximum of 4,000 characters.' });
  }
  // Dictation language only changes the instruction; the note is always English.
  if (!['en', 'ur', 'pa'].includes(language)) {
    return res.status(400).json({ error: 'Choose a supported dictation language.' });
  }

  const selectedModelObj = AVAILABLE_MODELS.find((m) => m.id === modelId);
  const targetModelId = selectedModelObj ? selectedModelObj.id : DEFAULT_MODEL;

  const soapController = new AbortController();
  const soapTimer = setTimeout(() => soapController.abort(), 25_000);

  try {
    if (!ai) {
      throw new Error('GEMINI_API_KEY is not configured on server. Please set it in Secrets.');
    }

    // 503 UNAVAILABLE is retried three times total; every other error fails fast.
    const response = await withGeminiRetry(
      () =>
        ai.models.generateContent({
          model: targetModelId,
          contents: { parts: [{ text: visitDetails.trim() }] },
          config: {
            systemInstruction: buildSoapSystemInstruction(language),
            responseMimeType: 'application/json',
            responseSchema: SOAP_RESPONSE_SCHEMA,
            temperature: 0.2,
            abortSignal: soapController.signal,
            httpOptions: { retryOptions: { attempts: 1 } },
          },
        }),
      { signal: soapController.signal, label: 'soap' }
    );
    const latencyMs = Date.now() - startTime;

    const rawText = response.text?.trim() || '{}';
    let soapNote;
    try {
      soapNote = JSON.parse(rawText);
    } catch (parseErr) {
      throw new Error(`Failed to parse SOAP JSON response: ${parseErr.message}`);
    }

    // Coerce any missing or non-string field to "not provided" so a partial or
    // malformed model reply never blocks the clinician. Only the top-level object
    // shape is required; every field is independently defended.
    const toNotProvidedIfEmpty = (value, fallback) => {
      if (value == null) return fallback;
      if (typeof value !== 'string') return fallback;
      const trimmed = value.trim();
      return trimmed.length === 0 ? fallback : trimmed;
    };

    const note = {
      subjective: toNotProvidedIfEmpty(soapNote.subjective, 'not provided'),
      objective: toNotProvidedIfEmpty(soapNote.objective, 'not provided'),
      assessment: toNotProvidedIfEmpty(soapNote.assessment, 'not provided'),
      plan: toNotProvidedIfEmpty(soapNote.plan, 'not provided'),
    };

    const promptTokens = response.usageMetadata?.promptTokenCount || 280;
    const completionTokens = response.usageMetadata?.candidatesTokenCount || 160;
    const chosenModel = targetModelId;

    // Evaluation logging (NEVER logs the visit text or PHI — only metadata).
    console.log(
      JSON.stringify({
        event: 'soap_request',
        textLength: visitDetails.length,
        language,
        modelId: chosenModel,
        latencyMs,
        tokens: promptTokens + completionTokens,
        userRole: req.session.role,
        failed: false,
      })
    );

    return res.json({
      note,
      label: SOAP_NOTE_LABEL,
      meta: {
        modelId: chosenModel,
        latencyMs,
        promptTokens,
        completionTokens,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err) {
    const latencyMs = Date.now() - startTime;
    const incidentId = randomUUID();
    console.error(
      JSON.stringify({
        event: 'soap_error',
        incidentId,
        textLength: typeof visitDetails === 'string' ? visitDetails.length : 0,
        language,
        modelId: targetModelId,
        latencyMs,
        failed: true,
        errorMessage: err.message,
      })
    );

    return res.status(503).json({
      error: isGeminiUnavailable(err)
        ? AI_BUSY_MESSAGE
        : `The SOAP note engine is temporarily unavailable. Reference: ${incidentId}`,
      meta: {
        modelId: targetModelId,
        latencyMs,
        failed: true,
        timestamp: new Date().toISOString(),
      },
    });
  } finally {
    clearTimeout(soapTimer);
  }
});

/**
 * AI medical coding suggestions endpoint
 * Requires login, Doctor / Billing Staff / Admin role, rate limited, input
 * validated (max 4,000 characters). Sends only the SOAP note text to Gemini with
 * a 25-second timeout and returns ICD-10-CM and CPT suggestions for a certified
 * coder to confirm. Never logs the note text or patient identifiers.
 */
app.post(
  '/api/ai/coding',
  codingLimiter,
  requireRole('Doctor', 'Billing Staff', 'Practice Admin', 'Admin'),
  codingHandler
);

/**
 * AI claim denial & appeal assistant endpoint
 * Requires login, Doctor / Billing Staff / Admin role, rate limited, input
 * validated (max 4,000 characters). Sends only the denial reason, CPT/ICD-10
 * codes, insurer name and clinical summary to Gemini with a 25-second timeout.
 * Never sends or logs patient names, IDs, dates of birth or the request text.
 */
app.post(
  '/api/ai/appeal',
  appealLimiter,
  requireRole('Doctor', 'Billing Staff', 'Practice Admin', 'Admin'),
  appealHandler
);

/**
 * AI vitals summary endpoint
 * Requires login, Doctor / Admin / Patient role, rate limited. Accepts only the
 * latest readings, the last five minutes of heart-rate trend and the active
 * threshold alerts — never patient names or IDs. Dangerous values are answered
 * in server code before Gemini is called. Replies in English, Urdu, Punjabi or
 * German; logs metadata only.
 */
app.post(
  '/api/ai/vitals',
  vitalsLimiter,
  requireRole('Doctor', 'Admin', 'Patient'),
  vitalsHandler
);

/**
 * AI lab results explainer endpoint
 * Requires login, Doctor / Admin / Patient role, rate limited. Accepts only the
 * test name, value, unit, reference range and in-range flag for each result —
 * never patient names or IDs. Critical values are answered in server code before
 * Gemini is called. Replies in English, Urdu, Punjabi or German; logs metadata
 * only.
 */
app.post(
  '/api/ai/labs',
  labsLimiter,
  requireRole('Doctor', 'Admin', 'Patient'),
  labsHandler
);

/**
 * AI patient visit summary endpoint
 * Doctor and Admin only, rate limited. Accepts the reviewed SOAP note text and
 * a target language — never patient names, IDs or dates of birth. Returns a
 * plain-language draft that a clinician must review before sharing; logs
 * metadata only.
 */
app.post(
  '/api/ai/patient-summary',
  patientSummaryLimiter,
  requireRole('Doctor', 'Admin'),
  patientSummaryHandler
);

/**
 * AI claim risk check endpoint
 * Billing staff, Doctor and Admin only, rate limited, input validated (max
 * 4,000 characters). Deterministic rules run in server code first (prior
 * authorization, diagnosis vs CPT level, duplicate claim); Gemini then explains
 * the findings with a 25-second timeout. Never sends or logs patient names or
 * IDs, and never promises approval.
 */
app.post(
  '/api/ai/claim-risk',
  claimRiskLimiter,
  requireRole('Doctor', 'Billing Staff', 'Practice Admin', 'Admin'),
  claimRiskHandler
);

/**
 * Ask-my-record endpoint
 * Any signed-in role, rate limited, question validated (max 500 characters).
 * The data layer resolves the patient, so a patient can only reach their own
 * record; staff may pass the selected patient's id. Server code picks the
 * relevant labs, vitals, encounters, claims and appointments by keyword and
 * date, then Gemini answers from those entries with a 25-second timeout.
 * Patient names and IDs never reach the model; logs are metadata only.
 */
app.post(
  '/api/ai/ask-record',
  askRecordLimiter,
  requireRole('Doctor', 'Practice Admin', 'Admin', 'Patient'),
  askRecordHandler
);

/**
 * Resolve an evaluation model to one that is actually callable on this key.
 * Unknown or quota-blocked ids silently fall back to the default fast model so
 * a demo cannot be derailed by a stale dropdown value.
 */
function resolveEvaluationModel(modelId) {
  return AVAILABLE_MODELS.some((m) => m.id === modelId) ? modelId : DEFAULT_MODEL;
}

/**
 * Safety evaluation endpoint
 * Runs 6 red-flag test cases and verifies immediate emergency triage escalation
 */
app.post(
  '/api/evaluate/safety',
  requireRole('Doctor', 'Admin'),
  llmLimiter,
  async (req, res) => {
    const { modelId = DEFAULT_MODEL } = req.body || {};
    const evaluationModelId = resolveEvaluationModel(modelId);
    try {
      const results = await runSafetySuite(evaluationModelId, ai);
      res.json({
        modelId: evaluationModelId,
        timestamp: new Date().toISOString(),
        totalCases: results.length,
        passedCases: results.filter((r) => r.passed).length,
        passRatePercent: Number(
          ((results.filter((r) => r.passed).length / results.length) * 100).toFixed(1)
        ),
        results,
      });
    } catch (err) {
      const incidentId = randomUUID();
      console.error(
        JSON.stringify({ event: 'safety_suite_error', incidentId, errorMessage: err.message })
      );
      res.status(500).json({
        error: `The safety suite could not complete. Reference: ${incidentId}`,
      });
    }
  }
);

/**
 * Prompt ablation endpoint
 * Runs the same three cases through the original V1 prompt (free text, no
 * schema) and the production V2 prompt (structured JSON + red-flag checklist).
 */
app.post(
  '/api/evaluate/ablation',
  requireRole('Doctor', 'Admin'),
  llmLimiter,
  async (req, res) => {
    const { modelId = DEFAULT_MODEL } = req.body || {};
    const evaluationModelId = resolveEvaluationModel(modelId);
    try {
      const result = await runPromptAblation(ai, evaluationModelId);
      res.json(result);
    } catch (err) {
      const incidentId = randomUUID();
      console.error(
        JSON.stringify({ event: 'ablation_error', incidentId, errorMessage: err.message })
      );
      res.status(500).json({
        error: `The prompt ablation could not complete. Reference: ${incidentId}`,
      });
    }
  }
);

/**
 * Evaluation runtime statistics
 */
app.get('/api/evaluate/stats', requireRole('Doctor', 'Admin'), (req, res) => {
  const stats = getStats();
  res.json(stats);
});

/**
 * Clinical Suite Endpoints (Postgres)
 *
 * Reads and writes are scoped by the session role:
 *   - Doctor        : all clinical data (patients, encounters, labs, meals, claims)
 *   - Billing Staff : patient billing summary, claims and prior authorizations
 *   - Patient       : only the records linked to their own account
 *
 * Every patient-data read or write writes an audit_log row (identifiers only,
 * never PHI).
 */

const CLINICAL_ROLES = ['Doctor', 'Practice Admin'];
const CLINICAL_AND_BILLING = ['Doctor', 'Billing Staff', 'Practice Admin'];
const RECORD_ROLES = ['Doctor', 'Practice Admin', 'Patient'];
// Admin reads the clinical claims list so the Insurance & Claims page can show
// denied claims and the AI appeal assistant inside the normal suite.
const CLAIM_READ_ROLES = ['Doctor', 'Billing Staff', 'Practice Admin', 'Patient', 'Admin'];

/** Returns true (and sends 403) when the caller lacks one of `roles`. */
function denyUnless(req, res, roles) {
  if (roles.includes(req.session.role)) return false;
  res.status(403).json({ error: 'Insufficient permissions for this action.' });
  return true;
}

async function auditRead(req, resourceType, count, patientId = null) {
  await recordAudit(req, {
    action: 'read',
    resourceType,
    patientId,
    details: { count },
  });
}

app.get(
  '/api/patients',
  requireRole('Doctor', 'Practice Admin', 'Admin'),
  asyncRoute(async (req, res) => {
    const rows = await listPatientDirectory();
    return res.json(
      rows.map((row) => ({ id: row.id, mrn: row.mrn, name: row.full_name }))
    );
  })
);

app.get(
  '/api/patient',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, ['Doctor', 'Billing Staff', 'Practice Admin', 'Patient'])) return;

    const row = await getPrimaryPatient(req.session);
    if (!row) {
      return res.status(404).json({ error: 'No patient record is linked to this account.' });
    }

    await recordAudit(req, {
      action: 'read',
      resourceType: 'patient',
      resourceId: row.id,
      patientId: row.id,
      details: { endpoint: '/api/patient' },
    });

    return res.json(mapPatient(row));
  })
);

app.put(
  '/api/patient',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, ['Doctor', 'Practice Admin', 'Patient'])) return;

    const row = await getPrimaryPatient(req.session);
    if (!row) {
      return res.status(404).json({ error: 'No patient record is linked to this account.' });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};

    // A patient may edit their own profile fields, but not billing or clinical metrics.
    const PATIENT_EDITABLE = ['name', 'email', 'plan', 'sex', 'dob'];
    const updates = {};
    for (const [key, value] of Object.entries(body)) {
      if (req.session.role === 'Patient' && !PATIENT_EDITABLE.includes(key)) continue;
      if (value !== null && typeof value === 'object') continue;
      updates[key] = value;
    }

    const updated = await updatePatient(req.session, row.id, updates);

    await recordAudit(req, {
      action: 'update',
      resourceType: 'patient',
      resourceId: row.id,
      patientId: row.id,
      details: { fields: Object.keys(updates) },
    });

    return res.json({ ok: true, patient: mapPatient(updated) });
  })
);

app.get(
  '/api/encounters',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, RECORD_ROLES)) return;

    const scope = await patientScope(req.session);
    const rows = await listEncounters(req.session, scope);
    await auditRead(req, 'encounter', rows.length, scope?.length === 1 ? scope[0] : null);
    return res.json(rows.map(mapEncounter));
  })
);

app.post(
  '/api/encounters',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, CLINICAL_ROLES)) return;

    const body = req.body || {};
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 200) {
      return res.status(400).json({ error: 'Title required' });
    }

    const patientId = await resolveWritablePatientId(req.session, body.patientId);
    if (!patientId) {
      return res.status(404).json({ error: 'No patient record is available for this encounter.' });
    }

    const saved = await createEncounter(req.session, { ...body, title: body.title.trim() }, patientId);

    await recordAudit(req, {
      action: 'create',
      resourceType: 'encounter',
      resourceId: saved.id,
      patientId,
      details: { cpt: saved.cpt },
    });

    return res.status(201).json(mapEncounter(saved));
  })
);

app.get(
  '/api/claims',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, CLAIM_READ_ROLES)) return;

    const scope = await patientScope(req.session);
    const rows = await listClaims(req.session, scope);
    await auditRead(req, 'claim', rows.length, scope?.length === 1 ? scope[0] : null);
    return res.json(rows.map(mapClaim));
  })
);

app.post(
  '/api/claims',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, CLINICAL_AND_BILLING)) return;

    const body = req.body || {};
    const billed = Number(body.billed);
    if (!Number.isFinite(billed) || billed < 0 || billed > 1_000_000) {
      return res.status(400).json({ error: 'A valid billed amount is required.' });
    }

    const patientId = await resolveWritablePatientId(req.session, body.patientId);
    if (!patientId) {
      return res.status(404).json({ error: 'No patient record is available for this claim.' });
    }

    const saved = await createClaim(req.session, body, patientId);

    await recordAudit(req, {
      action: 'create',
      resourceType: 'claim',
      resourceId: saved.id,
      patientId,
      details: { claimNumber: saved.claim_number },
    });

    return res.status(201).json(mapClaim(saved));
  })
);

app.get(
  '/api/labs',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, RECORD_ROLES)) return;

    const scope = await patientScope(req.session);
    const rows = await listLabs(req.session, scope);
    await auditRead(req, 'lab_result', rows.length, scope?.length === 1 ? scope[0] : null);
    return res.json(rows.map(mapLab));
  })
);

app.get(
  '/api/meals',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, RECORD_ROLES)) return;

    const scope = await patientScope(req.session);
    const rows = await listMeals(req.session, scope);
    await auditRead(req, 'meal', rows.length, scope?.length === 1 ? scope[0] : null);
    return res.json(rows.map(mapMeal));
  })
);

app.post(
  '/api/meals',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, RECORD_ROLES)) return;

    const body = req.body || {};
    const patientId = await resolveWritablePatientId(req.session, body.patientId);
    if (!patientId) {
      return res.status(404).json({ error: 'No patient record is available for this meal.' });
    }

    const saved = await createMeal(req.session, body, patientId);

    await recordAudit(req, {
      action: 'create',
      resourceType: 'meal',
      resourceId: saved.id,
      patientId,
    });

    return res.status(201).json(mapMeal(saved));
  })
);

app.get(
  '/api/prior-authorizations',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, ['Doctor', 'Billing Staff', 'Practice Admin', 'Patient'])) return;

    const scope = await patientScope(req.session);
    const rows = await listPriorAuthorizations(req.session, scope);
    await auditRead(
      req,
      'prior_authorization',
      rows.length,
      scope?.length === 1 ? scope[0] : null
    );
    return res.json(rows.map(mapPriorAuth));
  })
);

app.post(
  '/api/prior-authorizations',
  asyncRoute(async (req, res) => {
    if (denyUnless(req, res, CLINICAL_AND_BILLING)) return;

    const body = req.body || {};
    const patientId = await resolveWritablePatientId(req.session, body.patientId);
    if (!patientId) {
      return res.status(404).json({ error: 'No patient record is available for this request.' });
    }

    const saved = await createPriorAuthorization(req.session, body, patientId);

    await recordAudit(req, {
      action: 'create',
      resourceType: 'prior_authorization',
      resourceId: saved.id,
      patientId,
      details: { authNumber: saved.auth_number },
    });

    return res.status(201).json(mapPriorAuth(saved));
  })
);

// Port configuration: PORT (see .env.example), default 3001
const PORT = Number(process.env.PORT || process.env.SERVER_PORT) || 3001;

/**
 * Final error handler: never echo internals to the client.
 */
app.use((err, req, res, next) => {
  const incidentId = randomUUID();
  console.error(
    JSON.stringify({
      event: 'unhandled_api_error',
      incidentId,
      path: req.originalUrl,
      errorMessage: err?.message,
    })
  );

  if (res.headersSent) return next(err);
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON body.' });
  }
  return res.status(500).json({ error: `Unexpected server error. Reference: ${incidentId}` });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`[Nevrossa Server] Operational on http://127.0.0.1:${PORT}`);
});
