import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { migrate } from '../src/db/migrate.js';
import { hashPassword } from '../src/services/auth.js';

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString || connectionString === process.env.DATABASE_URL) {
  throw new Error('Set TEST_DATABASE_URL to a separate PostgreSQL database.');
}

const schema = 'lab_test_' + randomBytes(8).toString('hex');
const admin = new pg.Pool({ connectionString });
const pool = new pg.Pool({ connectionString, options: '-c search_path=' + schema });
const email = 'student@example.test';
const password = 'test-only-password';
const labs = [
  { name: 'Lab A', location: 'Building 1, room 101' },
  { name: 'Lab B', location: 'Building 1, room 102' }
];
let server;
let baseUrl;

before(async () => {
  await admin.query('CREATE SCHEMA ' + schema);
  await migrate(pool);
  await migrate(pool);
  await pool.query('INSERT INTO users (email, password_hash) VALUES ($1, $2)', [email, await hashPassword(password)]);
  for (const lab of labs) {
    await pool.query('INSERT INTO labs (name, location) VALUES ($1, $2)', [lab.name, lab.location]);
  }
  server = createApp(pool).listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  try {
    if (server) await new Promise(resolve => server.close(resolve));
    await pool.end();
    await admin.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
  } finally {
    await admin.end();
  }
});

function request(path, options) {
  return fetch(baseUrl + path, options);
}

function signIn(attempt = password) {
  return request('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: '  ' + email.toUpperCase() + '  ', password: attempt })
  });
}

test('AC-16 Anonymous visitors are redirected and cannot read the labs API', async () => {
  const page = await request('/labs', { redirect: 'manual' });
  assert.equal(page.status, 302);
  assert.equal(page.headers.get('location'), '/login');
  assert.equal((await request('/api/labs')).status, 401);
  assert.equal((await request('/assets/labs.html')).status, 404);
});

test('AC-6 A wrong password issues no session and stored credentials are salted hashes', async () => {
  const response = await signIn('wrong-password');
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
  const { rows: [user] } = await pool.query('SELECT password_hash FROM users WHERE email = $1', [email]);
  assert.match(user.password_hash, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  assert.notEqual(user.password_hash, await hashPassword(password));
  assert.equal((await signIn()).status, 204);
});

test('AC-17 A seeded student signs in and receives the lab names and locations', async () => {
  const signedIn = await signIn();
  assert.equal(signedIn.status, 204);
  const cookie = signedIn.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  const headers = { Cookie: cookie.split(';')[0] };
  const page = await request('/labs', { headers });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /University laboratories/);
  const response = await request('/api/labs', { headers });
  assert.equal(response.status, 200);
  const actual = (await response.json()).map(({ name, location }) => ({ name, location }));
  assert.deepEqual(actual, labs);
});

test('AC-18 A fresh request reflects a lab name changed in PostgreSQL', async () => {
  const signedIn = await signIn();
  const headers = { Cookie: signedIn.headers.get('set-cookie').split(';')[0] };
  await pool.query('UPDATE labs SET name = $1 WHERE name = $2', ['Lab A updated', labs[0].name]);
  assert.equal((await request('/labs', { headers })).status, 200);
  const response = await request('/api/labs', { headers });
  const actual = await response.json();
  assert.ok(actual.some(lab => lab.name === 'Lab A updated'));
  assert.ok(actual.every(lab => lab.name !== labs[0].name));
});

test('Logging out revokes a browser session and an expired session cannot read data', async () => {
  const signedIn = await signIn();
  const headers = { Cookie: signedIn.headers.get('set-cookie').split(';')[0] };
  assert.equal((await request('/api/session', { method: 'DELETE', headers })).status, 204);
  assert.equal((await request('/api/labs', { headers })).status, 401);

  const fresh = await signIn();
  const freshHeaders = { Cookie: fresh.headers.get('set-cookie').split(';')[0] };
  assert.equal((await request('/api/labs', { headers: freshHeaders })).status, 200);
  await pool.query("UPDATE sessions SET expires_at = now() - interval '1 minute'");
  assert.equal((await request('/api/labs', { headers: freshHeaders })).status, 401);
});
