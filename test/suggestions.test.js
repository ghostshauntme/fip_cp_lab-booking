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

test('The Gemini HTTP client sends only the selected inputs and reads the returned choice', async t => {
  const { geminiClient } = await import('../src/services/suggestions.js');
  const fetch = t.mock.method(globalThis, 'fetch', async (url, request) => {
    assert.match(url, /generativelanguage\.googleapis\.com/);
    assert.deepEqual(JSON.parse(JSON.parse(request.body).contents[0].parts[0].text), input);
    return Response.json({ candidates: [{ content: { parts: [{ text: '1' }] } }] });
  });
  assert.equal(geminiClient({}), null);
  const choose = geminiClient({ key: 'test-key', model: 'test-model' });
  assert.equal(await choose(input), '1');
  fetch.mock.mockImplementation(async () => new Response(null, { status: 429 }));
  await assert.rejects(choose(input), /Gemini request failed/);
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
