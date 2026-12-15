import { ServiceError } from './bookings.js';

function candidateIndex(reply) {
  const selected = typeof reply === 'string' ? reply.trim() : '';
  return /^[1-9]\d*$/.test(selected) ? Number(selected) - 1 : -1;
}

function providerError(status, body) {
  const details = body?.error?.details;
  const invalidKey = Array.isArray(details) && details.some(detail => detail?.reason === 'API_KEY_INVALID');
  if (status === 401 || invalidKey) return 'invalid_credentials';
  if (status === 404) return 'model_unavailable';
  if (status === 429) return 'quota_or_rate_limit';
  if (status === 504) return 'timeout';
  if (status === 403) return 'permission_denied';
  return 'provider_error';
}

function logGemini(model, category, httpStatus, durationMs) {
  console.warn('Gemini:', JSON.stringify({ model, category, httpStatus, durationMs }));
}

export function geminiClient({ key, model }) {
  const loggedModel = model !== key && /^gemini-[a-z0-9][a-z0-9.-]{0,62}$/.test(model) ? model : null;
  if (!key || !model) {
    logGemini(loggedModel, 'missing_configuration', null, 0);
    return null;
  }

  return async (input, signal) => {
    const started = performance.now();
    let httpStatus = null;
    let category = 'network_error';
    try {
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/'
        + encodeURIComponent(model) + ':generateContent';
      const response = await fetch(url, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: 'Choose one candidate matching the request. Return only its numeric id.' }] },
          contents: [{ parts: [{ text: JSON.stringify(input) }] }],
          generationConfig: { maxOutputTokens: 32, temperature: 0 }
        })
      });
      httpStatus = response.status;
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        category = providerError(httpStatus, body);
        throw new Error('Gemini request failed.');
      }
      category = 'invalid_response';
      const data = await response.json();
      const reply = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (input.candidates?.[candidateIndex(reply)]) category = 'success';
      return reply;
    } catch (error) {
      if (signal?.aborted) category = 'timeout';
      throw error;
    } finally {
      logGemini(loggedModel, category, httpStatus, Math.round(performance.now() - started));
    }
  };
}

export function createSuggestionService(bookings, choose, timeoutMs = 5000) {
  return async function suggestSlot(user, input = {}) {
    const { labId, date, request } = input;
    if (typeof request !== 'string' || request.trim().length === 0 || request.length > 240) {
      throw new ServiceError(400, 'Enter a request of up to 240 characters.');
    }
    const available = await bookings.listFreeSlots(user, labId, date);
    if (!available.length) return { slot: null, fallback: false };
    const candidates = available.slice(0, 40);
    let picked;
    if (choose) {
      const abort = new AbortController();
      let timer;
      try {
        const deadline = new Promise((resolve, reject) => {
          timer = setTimeout(() => {
            abort.abort();
            reject(new Error('Suggestion timed out.'));
          }, timeoutMs);
        });
        const reply = await Promise.race([choose({
          request: request.trim(),
          candidates: candidates.map((slot, index) => ({ id: index + 1, start: slot.slot_start, label: slot.label }))
        }, abort.signal), deadline]);
        picked = candidates[candidateIndex(reply)];
      } catch {
        // The deterministic choice below keeps availability usable during provider failures.
      } finally {
        clearTimeout(timer);
      }
    }
    const current = await bookings.listFreeSlots(user, labId, date);
    const match = picked && current.find(slot => slot.workstation_id === picked.workstation_id
      && String(slot.slot_start) === String(picked.slot_start));
    return match
      ? { slot: match, fallback: false }
      : { slot: current[0] ?? null, fallback: true };
  };
}
