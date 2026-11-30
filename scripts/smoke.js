import assert from 'node:assert/strict';
import { test } from 'node:test';

const { SMOKE_URL, SMOKE_EMAIL, SMOKE_PASSWORD } = process.env;
if (!SMOKE_URL || !SMOKE_EMAIL || !SMOKE_PASSWORD) {
  throw new Error('Set SMOKE_URL, SMOKE_EMAIL and SMOKE_PASSWORD.');
}

test('AC-15 the live deployment signs in and reads seeded labs', async () => {
  const health = await fetch(new URL('/health', SMOKE_URL), { signal: AbortSignal.timeout(90_000) });
  assert.equal(health.status, 200);
  const response = await fetch(new URL('/api/session', SMOKE_URL), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: SMOKE_EMAIL, password: SMOKE_PASSWORD }),
    signal: AbortSignal.timeout(90_000)
  });
  assert.equal(response.status, 204);
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie);
  const headers = { Cookie: cookie };
  try {
    const labs = await fetch(new URL('/api/labs', SMOKE_URL), { headers, signal: AbortSignal.timeout(10_000) });
    assert.equal(labs.status, 200);
    const names = (await labs.json()).map(lab => lab.name);
    assert.ok(names.includes('Lab A') && names.includes('Lab B'));
  } finally {
    await fetch(new URL('/api/session', SMOKE_URL), {
      method: 'DELETE', headers, signal: AbortSignal.timeout(10_000)
    });
  }
});
