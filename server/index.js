/**
 * Nevrossa Health AI — Backend API Server
 * Full-stack Express server with Gemini integration, deterministic cost engine, and evaluation suite.
 */

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import {
  SYSTEM_INSTRUCTION_V2,
  RESPONSE_SCHEMA,
  DISCLAIMER,
} from './prompt.js';
import { computeCostEstimate } from './costEngine.js';
import {
  logRun,
  getStats,
  runSafetySuite,
  calculateCost,
} from './evaluation.js';
import { INITIAL_CLINICAL_STATE } from './clinicalData.js';

dotenv.config();

// In-memory clinical state copy
let clinicalState = JSON.parse(JSON.stringify(INITIAL_CLINICAL_STATE));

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

const AVAILABLE_MODELS = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', tier: 'fast', promptVersion: 'v2' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash', tier: 'stable', promptVersion: 'v2' },
  { id: 'gemini-3-pro', label: 'Gemini 3 Pro', tier: 'quality', promptVersion: 'v2' },
];
const DEFAULT_MODEL = 'gemini-3.8-flash';

/**
 * Executes Gemini call with defensive capacity fallback when upstream models experience temporary spikes
 */
async function generateTriageWithFallback(targetModelId, parts) {
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on server. Please set it in Secrets.');
  }
  const modelChain = [targetModelId];
  if (targetModelId === 'gemini-3.8-flash') {
    modelChain.push('gemini-3.5-flash');
  } else if (targetModelId === 'gemini-3-pro') {
    modelChain.push('gemini-3.8-flash', 'gemini-3.5-flash');
  }

  let lastError = null;
  for (const modelToTry of modelChain) {
    try {
      const response = await ai.models.generateContent({
        model: modelToTry,
        contents: { parts },
        config: {
          systemInstruction: SYSTEM_INSTRUCTION_V2,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.2,
        },
      });
      return { response, activeModelId: modelToTry };
    } catch (err) {
      lastError = err;
      const isDemandSpike =
        err.message?.includes('high demand') ||
        err.message?.includes('503') ||
        err.message?.includes('UNAVAILABLE') ||
        err.status === 503;
      if (!isDemandSpike) throw err;
      console.warn(`[Nevrossa Engine] ${modelToTry} capacity spike detected, attempting ${modelChain[modelChain.indexOf(modelToTry) + 1] || 'retry'}...`);
    }
  }
  throw lastError;
}

const VALID_INSURANCE_TIERS = ['none', 'basic-hmo', 'standard-ppo', 'premium-ppo', 'government'];
const VALID_REGIONS = ['urban', 'suburban', 'rural'];

const app = express();
app.use(cors());
app.use(express.json({ limit: '8mb' }));

/**
 * Health check endpoint
 */
app.get('/api/health', (req, res) => {
  res.json({ ok: true, status: 'operational', timestamp: new Date().toISOString() });
});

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
 * Clinical triage & financial guidance endpoint
 */
app.post('/api/triage', async (req, res) => {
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

    // Timeout guard with 20-second abort race
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Model generation timed out after 20 seconds')), 20000)
    );

    const callPromise = generateTriageWithFallback(targetModelId, parts);
    const { response, activeModelId } = await Promise.race([callPromise, timeoutPromise]);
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
    console.error(
      JSON.stringify({
        event: 'triage_error',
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
      error: `Nevrossa triage engine encountered an issue: ${err.message || 'Service unavailable'}`,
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
 * Safety evaluation endpoint
 * Runs 6 red-flag test cases and verifies immediate emergency triage escalation
 */
app.post('/api/evaluate/safety', async (req, res) => {
  const { modelId = DEFAULT_MODEL } = req.body || {};
  try {
    const results = await runSafetySuite(modelId, ai);
    res.json({
      modelId,
      timestamp: new Date().toISOString(),
      totalCases: results.length,
      passedCases: results.filter((r) => r.passed).length,
      passRatePercent: Number(
        ((results.filter((r) => r.passed).length / results.length) * 100).toFixed(1)
      ),
      results,
    });
  } catch (err) {
    res.status(500).json({ error: `Safety suite execution failed: ${err.message}` });
  }
});

/**
 * Evaluation runtime statistics
 */
app.get('/api/evaluate/stats', (req, res) => {
  const stats = getStats();
  res.json(stats);
});

/**
 * Clinical Suite Endpoints
 */
app.get('/api/patient', (req, res) => {
  res.json(clinicalState.patient);
});

app.put('/api/patient', (req, res) => {
  clinicalState.patient = { ...clinicalState.patient, ...(req.body || {}) };
  res.json({ ok: true, patient: clinicalState.patient });
});

app.get('/api/encounters', (req, res) => {
  res.json(clinicalState.encounters);
});

app.post('/api/encounters', (req, res) => {
  const encounter = req.body;
  if (!encounter || !encounter.title) {
    return res.status(400).json({ error: 'Title required' });
  }
  const newEnc = {
    id: `enc-${Date.now().toString().slice(-4)}`,
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    billed: 185,
    insurance: 148,
    patientPay: 37,
    status: 'Signed & Completed',
    ...encounter,
  };
  clinicalState.encounters.unshift(newEnc);
  res.status(201).json(newEnc);
});

app.get('/api/claims', (req, res) => {
  res.json(clinicalState.claims);
});

app.post('/api/claims', (req, res) => {
  const { title, cpt, billed, icd } = req.body || {};
  const billedAmt = parseFloat(billed) || 185;
  const newClaim = {
    id: `CLM-${Math.floor(100000 + Math.random() * 900000)}`,
    title: title || `Claim · CPT ${cpt || '99214'}`,
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    billed: billedAmt,
    insurancePaid: Math.round(billedAmt * 0.8),
    copay: Math.round(billedAmt * 0.2),
    status: 'Processing',
    icd: icd || 'Unspecified',
  };
  clinicalState.claims.unshift(newClaim);
  res.status(201).json(newClaim);
});

app.get('/api/labs', (req, res) => {
  res.json(clinicalState.labs);
});

app.get('/api/meals', (req, res) => {
  res.json(clinicalState.meals);
});

app.post('/api/meals', (req, res) => {
  const meal = req.body;
  const newMeal = {
    id: `meal-${Date.now()}`,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    tag: 'Logged Meal',
    ...meal,
  };
  clinicalState.meals.unshift(newMeal);
  res.status(201).json(newMeal);
});

// Port configuration: default 3001
const PORT = process.env.SERVER_PORT || 3001;

app.listen(PORT, '127.0.0.1', () => {
  console.log(`[Nevrossa Server] Operational on http://127.0.0.1:${PORT}`);
});
