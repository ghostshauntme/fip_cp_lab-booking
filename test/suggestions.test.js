import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSuggestionService } from '../src/services/suggestions.js';

const first = { workstation_id: 1, label: 'PC-1', slot_start: '2099-06-01T06:00:00.000Z' };
const second = { workstation_id: 2, label: 'PC-2', slot_start: first.slot_start };
const user = { user_id: 1 };
const input = { labId: 1, date: '2099-06-01', request: 'A morning slot' };

test('AC-9 A valid model selection returns trusted data', async () => {
  const service = createSuggestionService({ listFreeSlots: async () => [first, second] }, async data => {
    assert.equal(data.candidates[1].id, 2);
    assert.deepEqual(Object.keys(data).sort(), ['candidates', 'request']);
    return '2';
  });
  assert.deepEqual(await service(user, input), { slot: second, fallback: false });
});

test('AC-10 Missing, invalid, failed, timed-out and stale picks use available fallback', async () => {
  const rateLimit = Object.assign(new Error('429'), { status: 429 });
  const cases = [
    null, async () => '99', async () => { throw rateLimit; },
    async () => { throw new Error('Unavailable'); },
    () => new Promise(() => {}), async () => '2'
  ];
  for (const choose of cases) {
    let calls = 0;
    const service = createSuggestionService({
      listFreeSlots: async () => ++calls === 1 ? [first, second] : [first]
    }, choose, 5);
    assert.deepEqual(await service(user, input), { slot: first, fallback: true });
  }
  const empty = createSuggestionService({ listFreeSlots: async () => [] },
    async () => assert.fail('No model call for an empty list.'));
  assert.deepEqual(await empty(user, input), { slot: null, fallback: false });
});

test('The Gemini HTTP client logs safe outcomes and returns its choice without changing fallback', async t => {
  const { geminiClient } = await import('../src/services/suggestions.js');
  const model = 'gemini-test';
  const key = 'private-test-key';
  const request = { ...input, request: 'Private prompt', candidates: [{ id: 1 }] };
  const log = t.mock.method(console, 'warn', () => {});
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /generativelanguage\.googleapis\.com/);
    assert.deepEqual(JSON.parse(JSON.parse(options.body).contents[0].parts[0].text), request);
    return Response.json({ candidates: [{ content: { parts: [{ text: '1' }] } }] });
  });
  function checkLog(category, httpStatus, expectedModel = model) {
    const [label, payload] = log.mock.calls.at(-1).arguments;
    const { durationMs, ...entry } = JSON.parse(payload);
    assert.equal(label, 'Gemini:');
    assert.deepEqual(entry, { model: expectedModel, category, httpStatus });
    assert.ok(Number.isInteger(durationMs) && durationMs >= 0);
  }

  assert.equal(geminiClient({ model }), null);
  checkLog('missing_configuration', null);
  const choose = geminiClient({ key, model });
  assert.equal(await choose(request), '1');
  checkLog('success', 200);

  for (const [status, reason, category] of [
    [400, 'API_KEY_INVALID', 'invalid_credentials'],
    [403, 'OTHER', 'permission_denied'],
    [404, 'OTHER', 'model_unavailable'],
    [429, 'OTHER', 'quota_or_rate_limit'],
    [504, 'OTHER', 'timeout'],
    [503, 'OTHER', 'provider_error']
  ]) {
    fetch.mock.mockImplementation(async () => Response.json({
      error: { message: key, details: [{ reason }] }
    }, { status }));
    await assert.rejects(choose(request), /Gemini request failed/);
    checkLog(category, status);
  }

  const bookings = { listFreeSlots: async () => [first, second] };
  fetch.mock.mockImplementation(async () => Response.json({
    candidates: [{ content: { parts: [{ text: '99' }] } }]
  }));
  assert.deepEqual(await createSuggestionService(bookings, choose)(user, input),
    { slot: first, fallback: true });
  checkLog('invalid_response', 200);

  let finishTimeoutLog;
  const timeoutLogged = new Promise(resolve => { finishTimeoutLog = resolve; });
  log.mock.mockImplementation((label, entry) => {
    if (JSON.parse(entry).category === 'timeout') finishTimeoutLog();
  });
  fetch.mock.mockImplementation(async (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  assert.deepEqual(await createSuggestionService(bookings, choose, 5)(user, input),
    { slot: first, fallback: true });
  await timeoutLogged;
  checkLog('timeout', null);

  const entries = JSON.stringify(log.mock.calls.map(call => call.arguments));
  assert.ok(!entries.includes(key) && !entries.includes(request.request));
});

test('The Google provider requests email and uses S256 PKCE without exposing the secret', async () => {
  const { createGoogleProvider } = await import('../src/services/google.js');
  assert.equal(createGoogleProvider({}), null);
  const provider = createGoogleProvider({
    baseUrl: 'https://app.example.test', clientId: 'test-client', clientSecret: 'test-secret'
  });
  const url = new URL(provider.authorizationUrl({ state: 'test-state', challenge: 'test-challenge' }));
  assert.equal(url.searchParams.get('redirect_uri'), 'https://app.example.test/auth/google/callback');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('state'), 'test-state');
  assert.equal(url.searchParams.get('scope'), 'openid email');
  assert.ok(!url.href.includes('test-secret'));
});
