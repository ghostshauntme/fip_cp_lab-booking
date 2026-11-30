import { ServiceError } from './bookings.js';

export function geminiClient({ key, model }) {
  if (!key || !model) return null;
  return async (input, signal) => {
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
    if (!response.ok) throw new Error('Gemini request failed.');
    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text;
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
        const selected = typeof reply === 'string' ? reply.trim() : '';
        if (/^[1-9]\d*$/.test(selected)) picked = candidates[Number(selected) - 1];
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
