/**
 * "Speak the visit" helpers.
 *
 * Dictation uses the browser's speech recognition; the three AI steps reuse the
 * existing /api/ai/soap, /api/ai/coding and /api/ai/patient-summary endpoints in
 * order. Everything here is plain JavaScript with injectable browser objects and
 * fetch so the chaining, retry and microphone fallback can be unit tested without
 * a DOM.
 */

export const SPEAK_VISIT_LANGUAGES = [
  { code: 'en', label: 'English', native: 'English', speech: 'en-US' },
  { code: 'ur', label: 'Urdu', native: 'اردو', speech: 'ur-PK' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ', speech: 'pa-IN' },
];

export const SPEAK_VISIT_LANGUAGE_CODES = SPEAK_VISIT_LANGUAGES.map((lang) => lang.code);

export function speakLanguageMeta(code) {
  return (
    SPEAK_VISIT_LANGUAGES.find((lang) => lang.code === code) || SPEAK_VISIT_LANGUAGES[0]
  );
}

export const MIC_UNAVAILABLE =
  'Speech recognition is not available in this browser. You can type the transcript instead.';

export function languageUnavailableMessage(code) {
  const meta = speakLanguageMeta(code);
  return `Speech recognition is not available for ${meta.label} on this device. You can type the transcript instead.`;
}

/** Returns the browser SpeechRecognition constructor, or null when unsupported. */
export function speechRecognitionCtor(win) {
  if (!win) return null;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/**
 * Starts one dictation session. The microphone is only requested here, when the
 * user presses Start. Every failure path reports a short message and never
 * touches the transcript, so typing keeps working.
 *
 * Returns { ok: true, stop } or { ok: false, reason, message }.
 */
export function startDictation({
  win,
  language = 'en',
  onStart,
  onTranscript,
  onEnd,
  onError,
} = {}) {
  const Recognition = speechRecognitionCtor(win);
  if (!Recognition) {
    onError?.(MIC_UNAVAILABLE, 'unavailable');
    return { ok: false, reason: 'unavailable', message: MIC_UNAVAILABLE };
  }

  const meta = speakLanguageMeta(language);
  let recognition;
  try {
    recognition = new Recognition();
    recognition.lang = meta.speech;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
  } catch {
    onError?.(MIC_UNAVAILABLE, 'unavailable');
    return { ok: false, reason: 'unavailable', message: MIC_UNAVAILABLE };
  }

  recognition.onstart = () => onStart?.();

  recognition.onresult = (event) => {
    let finalText = '';
    let interimText = '';
    const results = event?.results || [];
    for (let i = event?.resultIndex || 0; i < results.length; i += 1) {
      const transcript = results[i]?.[0]?.transcript || '';
      if (results[i]?.isFinal) finalText += transcript;
      else interimText += transcript;
    }
    onTranscript?.({ finalText, interimText });
  };

  recognition.onerror = (event) => {
    const code = event?.error;
    if (code === 'no-speech' || code === 'aborted') {
      onEnd?.({ error: null });
      return;
    }
    if (code === 'language-not-supported') {
      onError?.(languageUnavailableMessage(language), 'language_not_supported');
    } else {
      onError?.(MIC_UNAVAILABLE, 'unavailable');
    }
    onEnd?.({ error: code || 'error' });
  };

  recognition.onend = () => onEnd?.({ error: null });

  try {
    recognition.start();
  } catch {
    onError?.(MIC_UNAVAILABLE, 'unavailable');
    return { ok: false, reason: 'unavailable', message: MIC_UNAVAILABLE };
  }

  return { ok: true, stop: () => recognition.stop?.() };
}

// ---------------------------------------------------------------------------
// Full flow: SOAP note -> code suggestions -> patient summary
// ---------------------------------------------------------------------------

export const SPEAK_VISIT_STEPS = [
  { id: 'soap', label: 'SOAP note' },
  { id: 'coding', label: 'Code suggestions' },
  { id: 'summary', label: 'Patient summary' },
];

export function createSpeakVisitFlow() {
  const steps = {};
  for (const step of SPEAK_VISIT_STEPS) {
    steps[step.id] = { status: 'idle', error: null, data: null };
  }
  return { steps };
}

function updateStep(flow, id, patch) {
  return {
    ...flow,
    steps: { ...flow.steps, [id]: { ...flow.steps[id], ...patch } },
  };
}

export function setStepRunning(flow, id) {
  return updateStep(flow, id, { status: 'running', error: null });
}

export function setStepResult(flow, id, result) {
  return updateStep(flow, id, {
    status: result?.status || 'error',
    error: result?.error || null,
    data: result?.data ?? null,
  });
}

/** SOAP text handed to the coding and patient-summary steps. */
export function soapNoteText(note) {
  const value = (field) => (typeof field === 'string' && field.trim() ? field.trim() : 'not provided');
  return [
    `Subjective: ${value(note?.subjective)}`,
    `Objective: ${value(note?.objective)}`,
    `Assessment: ${value(note?.assessment)}`,
    `Plan: ${value(note?.plan)}`,
  ].join('\n\n');
}

async function postJson(fetchImpl, url, body, signal) {
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (res.status === 403) {
      throw new Error('You do not have permission to run this step.');
    }
    if (res.status === 429) {
      throw new Error(data?.error || 'The AI limit was reached. Please wait a few minutes.');
    }
    throw new Error(data?.error || 'This AI step could not finish. Please try again.');
  }

  return data;
}

/**
 * Runs one step. `soapNote` is required by the coding and patient-summary steps.
 * Returns { status: 'done' | 'error' | 'blocked', data?, error? } and never
 * throws, so one failure cannot stop the rest of the flow.
 */
export async function runSpeakVisitStep(
  step,
  { transcript = '', language = 'en', soapNote = null, fetchImpl = fetch, signal } = {}
) {
  try {
    if (step === 'soap') {
      const visitDetails = String(transcript || '').trim();
      if (!visitDetails) {
        return { status: 'error', error: 'The transcript is empty. Dictate or type the visit first.' };
      }
      const data = await postJson(
        fetchImpl,
        '/api/ai/soap',
        { visitDetails, language },
        signal
      );
      if (!data?.note || typeof data.note !== 'object') {
        return { status: 'error', error: 'The SOAP note step returned no note. Please retry.' };
      }
      return { status: 'done', data };
    }

    if (step === 'coding') {
      if (!soapNote) {
        return { status: 'blocked', error: 'The SOAP note is needed before code suggestions.' };
      }
      const data = await postJson(fetchImpl, '/api/ai/coding', { note: soapNoteText(soapNote) }, signal);
      return { status: 'done', data };
    }

    if (step === 'summary') {
      if (!soapNote) {
        return { status: 'blocked', error: 'The SOAP note is needed before the patient summary.' };
      }
      const data = await postJson(
        fetchImpl,
        '/api/ai/patient-summary',
        { note: soapNoteText(soapNote), language },
        signal
      );
      return { status: 'done', data };
    }

    return { status: 'error', error: 'Unknown step.' };
  } catch (err) {
    return { status: 'error', error: err?.message || 'This AI step could not finish.' };
  }
}

/**
 * Runs the three steps in order, calling onStepStart(id) when a step begins and
 * onStep(id, result) as each finishes.
 * A failed coding or summary step does not stop the remaining steps; dependent
 * steps are blocked while no SOAP note exists.
 */
export async function runSpeakVisitFlow({
  transcript = '',
  language = 'en',
  fetchImpl = fetch,
  signal,
  onStep,
  onStepStart,
} = {}) {
  const results = {};
  let soapNote = null;

  for (const { id } of SPEAK_VISIT_STEPS) {
    if (signal?.aborted) break;
    onStepStart?.(id);
    const result = await runSpeakVisitStep(id, {
      transcript,
      language,
      soapNote,
      fetchImpl,
      signal,
    });
    results[id] = result;
    if (id === 'soap' && result.status === 'done') {
      soapNote = result.data?.note || null;
    }
    onStep?.(id, result);
  }

  return results;
}
