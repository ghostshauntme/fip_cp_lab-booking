import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { chromium } from 'playwright';
import { createApp } from '../src/app.js';
import { migrate } from '../src/db/migrate.js';
import { createToolHandler, tools } from '../src/mcp/tools.js';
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
let googleIdentity;
let workstationId;
const date = '2099-06-01';
const google = {
  authorizationUrl({ state, challenge }) {
    assert.match(challenge, /^[\w-]{43}$/);
    return 'https://google.example.test/?state=' + state;
  },
  async verifyCode(code, verifier) {
    assert.equal(code, 'fake-code');
    assert.match(verifier, /^[\w-]{43}$/);
    return googleIdentity;
  }
};

before(async () => {
  await admin.query('CREATE SCHEMA ' + schema);
  await migrate(pool);
  await migrate(pool);
  await pool.query('INSERT INTO users (email, password_hash) VALUES ($1, $2)', [email, await hashPassword(password)]);
  for (const lab of labs) {
    await pool.query('INSERT INTO labs (name, location) VALUES ($1, $2)', [lab.name, lab.location]);
  }
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3), ($4, $2, $5)',
    ['other@example.test', await hashPassword(password), 'student', 'staff@example.test', 'staff']);
  const station = await pool.query("INSERT INTO workstations (lab_id, label) VALUES (1, 'PC-1') RETURNING id");
  workstationId = station.rows[0].id;
  server = createApp(pool, { google }).listen(0, '127.0.0.1');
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

function signIn(attempt = password, account = email) {
  return request('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: '  ' + account.toUpperCase() + '  ', password: attempt })
  });
}

test('Health reports database readiness without returning database error details', async () => {
  const ready = await request('/health');
  assert.equal(ready.status, 200);
  assert.deepEqual(await ready.json(), { status: 'ok' });

  const unavailableApp = createApp({
    async query() {
      throw new Error('test database connection failed');
    }
  });
  const unavailableServer = unavailableApp.listen(0, '127.0.0.1');
  await once(unavailableServer, 'listening');
  try {
    const response = await fetch('http://127.0.0.1:' + unavailableServer.address().port + '/health');
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: 'unavailable' });
  } finally {
    await new Promise(resolve => unavailableServer.close(resolve));
  }
});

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

async function accountHeaders(account = email) {
  const loggedIn = await signIn(password, account);
  assert.equal(loggedIn.status, 204);
  return { Cookie: loggedIn.headers.get('set-cookie').split(';')[0] };
}

function post(path, headers, body) {
  return request(path, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

async function freeSlots(headers, selectedDate = date) {
  const response = await request('/api/labs/1/slots?date=' + selectedDate, { headers });
  assert.equal(response.status, 200);
  return response.json();
}

test('AC-1, AC-2, AC-3, AC-4 and AC-14 PostgreSQL protects slots and ownership', async () => {
  const firstUser = await accountHeaders();
  const secondUser = await accountHeaders('other@example.test');
  const slots = await freeSlots(firstUser);
  assert.equal(slots.length, 8);
  assert.equal(slots[0].workstation_id, workstationId);
  assert.equal(slots[0].slot_start, date + 'T06:00:00.000Z');
  assert.deepEqual(await freeSlots(firstUser, '2099-06-06'), []);
  assert.equal((await request('/api/labs/1/slots?date=2099-02-31', { headers: firstUser })).status, 400);

  const input = { workstationId, slotStart: slots[0].slot_start };
  const callers = [firstUser, secondUser];
  const responses = await Promise.all(callers.map(headers => post('/api/bookings', headers, input)));
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  const winner = responses.findIndex(response => response.status === 201);
  const booking = await responses[winner].json();
  assert.equal((await pool.query('SELECT id FROM bookings')).rowCount, 1);
  assert.equal((await freeSlots(firstUser)).length, 7);
  await assert.rejects(pool.query('INSERT INTO bookings (user_id, workstation_id, slot_start) VALUES (1, 9999, $1)',
    [input.slotStart]), { code: '23503' });

  const path = '/api/bookings/' + booking.id;
  assert.equal((await request(path, { method: 'DELETE', headers: callers[1 - winner] })).status, 403);
  assert.equal((await pool.query('SELECT id FROM bookings')).rowCount, 1);
  assert.equal((await request(path, { method: 'DELETE', headers: callers[winner] })).status, 204);
  assert.equal((await freeSlots(firstUser)).length, 8);
});

test('AC-5 Only staff can add inventory and see bookings across labs', async () => {
  const student = await accountHeaders();
  const staff = await accountHeaders('staff@example.test');
  const input = { name: 'Lab C', location: 'Level 2' };
  const fields = { label: 'PC-3' };
  assert.equal((await post('/api/labs', student, input)).status, 403);
  assert.equal((await post('/api/labs/1/workstations', student, fields)).status, 403);
  assert.equal((await request('/api/staff/bookings', { headers: student })).status, 403);
  const created = await post('/api/labs', staff, input);
  assert.equal(created.status, 201);
  const lab = await created.json();
  const workstation = await post('/api/labs/' + lab.id + '/workstations', staff, fields);
  assert.equal(workstation.status, 201);
  const row = await workstation.json();
  const slot = (await freeSlots(student))[0];
  const book = await post('/api/bookings', student, { workstationId: row.id, slotStart: slot.slot_start });
  assert.equal(book.status, 201);
  const booked = await book.json();
  const overview = await request('/api/staff/bookings', { headers: staff });
  assert.equal(overview.status, 200);
  assert.ok((await overview.json()).some(item => item.lab_name === 'Lab C' && item.email === email));
  assert.equal((await request('/api/bookings/' + booked.id, { method: 'DELETE', headers: student })).status, 204);
});

test('AC-7 Google verifies state, links an existing account and provisions a new student', async () => {
  async function callback(identity, wrongState = false) {
    googleIdentity = identity;
    const start = await request('/auth/google', { redirect: 'manual' });
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    return request('/auth/google/callback?code=fake-code&state=' + (wrongState ? 'wrong' : state), {
      redirect: 'manual', headers: { Cookie: start.headers.get('set-cookie').split(';')[0] }
    });
  }
  const identity = { email, sub: 'provider-user', email_verified: true };
  for (const [claims, state] of [[identity, true], [{ ...identity, email_verified: false }, false]]) {
    assert.equal((await callback(claims, state)).headers.get('location'), '/login?google=failed');
  }
  const success = await callback(identity);
  assert.equal(success.headers.get('location'), '/labs');
  const sessionCookie = success.headers.getSetCookie().find(value => value.startsWith('lab_session='));
  const session = await request('/api/session', { headers: { Cookie: sessionCookie.split(';')[0] } });
  assert.equal(session.status, 200);
  assert.deepEqual((await pool.query('SELECT email, google_subject FROM users WHERE google_subject IS NOT NULL')).rows,
    [{ email, google_subject: identity.sub }]);
  assert.equal((await callback({ ...identity, sub: 'other-provider-user' })).headers.get('location'), '/login?google=failed');
  const newIdentity = { email: 'google-student@example.test', sub: 'new-provider-user', email_verified: true };
  const registration = await callback(newIdentity);
  assert.equal(registration.headers.get('location'), '/labs');
  const newSession = registration.headers.getSetCookie().find(value => value.startsWith('lab_session='));
  const student = await request('/api/session', { headers: { Cookie: newSession.split(';')[0] } });
  assert.equal(student.status, 200);
  assert.deepEqual(await student.json(), { role: 'student' });
  assert.deepEqual((await pool.query(
    'SELECT email, role, password_hash FROM users WHERE google_subject = $1', [newIdentity.sub]
  )).rows, [{ email: newIdentity.email, role: 'student', password_hash: null }]);
});

test('AC-8 and AC-11 MCP tool calls share the student session and booking rules', async () => {
  assert.ok(tools.every(tool => tool.description.length >= 20));
  const owner = await accountHeaders();
  const other = await accountHeaders('other@example.test');
  const token = headers => headers.Cookie.split('=')[1];
  const agent = createToolHandler(pool, token(owner));
  const otherAgent = createToolHandler(pool, token(other));
  const result = result => JSON.parse(result.content[0].text);
  const slots = result(await agent('list_free_slots', { labId: 1, date }));
  const slot = slots[0];
  const booking = result(await agent('book_slot', { workstationId, slotStart: slot.slot_start }));
  const records = result(await agent('my_bookings'));
  assert.ok(records.some(row => row.id === booking.id));
  assert.equal((await otherAgent('cancel_booking', { bookingId: booking.id })).isError, true);
  assert.equal((await agent('suggest_slot', { labId: 1, date, request: 'Morning' })).isError, undefined);
  assert.deepEqual(result(await agent('cancel_booking', { bookingId: booking.id })), { cancelled: true });
  assert.equal((await request('/api/session', { method: 'DELETE', headers: owner })).status, 204);
  assert.equal((await agent('my_bookings')).isError, true);
  await assert.rejects(agent('unknown'), RangeError);
});

test('AC-12 and AC-13 Chromium checks keyboard flow, width, contrast and status messages', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 380, height: 800 } });
    async function checkLayout() {
      for (const width of [380, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await page.setViewportSize({ width: 380, height: 800 });
    }
    if (process.env.NODE_V8_COVERAGE) await page.coverage.startJSCoverage({ resetOnNavigation: false });
    await page.goto(baseUrl + '/labs');
    await page.waitForURL('**/login');
    await checkLayout();
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('id'), 'email');
    assert.equal(await page.locator(':focus').evaluate(element => getComputedStyle(element).outlineStyle), 'solid');
    await page.keyboard.type(email);
    await page.keyboard.press('Tab');
    await page.keyboard.type('incorrect-password');
    await page.keyboard.press('Enter');
    await page.getByText('The email or password is incorrect.').waitFor();
    const signInRoute = '**/api/session';
    await page.route(signInRoute, route => route.fulfill({
      status: 502, contentType: 'text/html', body: '<h1>Bad Gateway</h1>'
    }));
    await page.getByRole('button', { name: 'Sign in' }).press('Enter');
    await page.getByText('Sign-in is temporarily unavailable. Try again.').waitFor();
    await page.unroute(signInRoute);
    const loginCoverage = process.env.NODE_V8_COVERAGE ? await page.coverage.stopJSCoverage() : [];
    if (process.env.NODE_V8_COVERAGE) await page.coverage.startJSCoverage({ resetOnNavigation: false });
    await page.getByLabel('Password').fill(password);
    await page.keyboard.press('Enter');
    await page.getByText('Available laboratories').waitFor();
    await checkLayout();

    const controls = page.locator('#availability-form');
    await controls.getByLabel('Laboratory').selectOption('1');
    await controls.getByLabel('Date in Sofia').fill('2099-06-06');
    await controls.getByRole('button').press('Enter');
    await page.getByText('No slots are free on this day.').waitFor();
    await controls.getByLabel('Date in Sofia').fill(date);
    await controls.getByRole('button').press('Enter');
    await page.getByRole('button', { name: /^Book / }).first().press('Enter');
    await page.getByText('Your booking was saved.').waitFor();
    await page.getByRole('button', { name: /^Cancel / }).press('Enter');
    await page.getByText('Your booking was cancelled.').waitFor();

    await page.route('**/api/suggestions', async route => {
      await page.getByText('Finding a suggestion…').waitFor();
      await route.continue();
    });
    await page.getByLabel('What time would suit you?').fill('A morning slot');
    await page.getByRole('button', { name: 'Suggest a slot' }).press('Enter');
    await page.getByText('Gemini could not suggest a slot. Showing the earliest available option.').waitFor();
    await page.route('**/api/labs/1/slots?*', route => route.fulfill({
      status: 503, json: { message: 'Availability is temporarily unavailable.' }
    }));
    await controls.getByRole('button').press('Enter');
    await page.getByText('Availability is temporarily unavailable.').waitFor();

    await page.unroute('**/api/labs/1/slots?*');
    await page.route('**/api/labs/1/slots?*', route => route.fulfill({
      status: 503, contentType: 'text/html', body: '<h1>Service Unavailable</h1>'
    }));
    await controls.getByRole('button').press('Enter');
    await page.getByText('The service is temporarily unavailable. Try again.').waitFor();

    const contrast = await page.evaluate(() => {
      function luminance(value) {
        const [r, g, b] = value.match(/\d+/g).map(Number).map(raw => {
          const s = raw / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      function ratio(foreground, background) {
        const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
        return (values[0] + 0.05) / (values[1] + 0.05);
      }
      const main = getComputedStyle(document.querySelector('main'));
      const button = getComputedStyle(document.querySelector('#logout'));
      const link = getComputedStyle(document.querySelector('nav a'));
      return Math.min(ratio(main.color, main.backgroundColor), ratio(button.color, button.backgroundColor),
        ratio(link.color, main.backgroundColor));
    });
    assert.ok(contrast >= 4.5, 'Text contrast must be at least 4.5:1.');
    await page.getByRole('button', { name: 'Sign out' }).press('Enter');
    await page.waitForURL('**/login');
    await page.getByLabel('Email').fill('staff@example.test');
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).press('Enter');
    await page.getByRole('heading', { name: 'Lab staff' }).waitFor();
    await page.getByLabel('Lab name').fill('Browser lab');
    await page.getByLabel('Location').fill('North campus');
    await page.getByRole('button', { name: 'Add lab' }).press('Enter');
    await page.getByText('Lab added.').waitFor();
    await page.locator('#workstation-lab').selectOption({ label: 'Browser lab' });
    await page.getByLabel('Workstation label').fill('PC-1');
    await page.getByRole('button', { name: 'Add workstation' }).press('Enter');
    await page.getByText('Workstation added.').waitFor();

    if (process.env.NODE_V8_COVERAGE) {
      const entries = [...loginCoverage, ...await page.coverage.stopJSCoverage()];
      const result = entries.filter(entry => entry.url.startsWith(baseUrl + '/assets/')).map(entry => ({
        ...entry,
        url: fileURLToPath(new URL('../public/' + new URL(entry.url).pathname.split('/').pop(), import.meta.url))
      }));
      await writeFile(join(process.env.NODE_V8_COVERAGE, 'coverage-browser.json'), JSON.stringify({ result }));
    }
  } finally {
    await browser.close();
  }
});

test('The migration, seed and start commands work against a fresh database schema', async () => {
  const demo = schema + '_demo';
  await admin.query('CREATE SCHEMA ' + demo);
  const env = {
    ...process.env,
    DATABASE_URL: connectionString,
    PGOPTIONS: '-c search_path=' + demo,
    SEED_EMAIL: email,
    SEED_PASSWORD: password,
    SEED_ROLE: 'student',
    APP_BASE_URL: '',
    PORT: '0',
    NODE_ENV: 'test'
  };
  delete env.NODE_TEST_CONTEXT;
  const exec = promisify(execFile);
  let processServer;
  try {
    await exec(process.execPath, ['src/db/migrate.js'], { env });
    await exec(process.execPath, ['src/db/seed.js'], { env });
    await exec(process.execPath, ['src/db/seed.js'], { env: { ...env, SEED_PASSWORD: 'different-password' } });
    assert.equal((await admin.query('SELECT id FROM ' + demo + '.workstations')).rowCount, 6);
    processServer = spawn(process.execPath, ['src/server.js'], { env });
    const port = await new Promise((resolve, reject) => {
      processServer.once('error', reject);
      processServer.once('exit', code => reject(new Error('Server exited with code ' + code)));
      processServer.stdout.on('data', chunk => {
        const match = /listening on port (\d+)/.exec(chunk.toString());
        if (match) resolve(match[1]);
      });
    });
    const smoke = await exec(process.execPath, ['--test', 'scripts/smoke.js'], {
      env: {
        ...env,
        SMOKE_URL: 'http://127.0.0.1:' + port,
        SMOKE_EMAIL: email,
        SMOKE_PASSWORD: password
      }
    });
    assert.match(smoke.stdout, /AC-15/);
  } finally {
    if (processServer && processServer.exitCode === null) {
      const stopped = once(processServer, 'exit');
      processServer.kill();
      await stopped;
    }
    await admin.query('DROP SCHEMA ' + demo + ' CASCADE');
  }
});

test('AC-11 The Exercise 1 process serves booking tools over JSON-RPC stdio', async () => {
  const loggedIn = await accountHeaders();
  const inputs = [
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } },
    { method: 'notifications/initialized' },
    { id: 2, method: 'tools/list' },
    { id: 3, method: 'tools/call', params: { name: 'list_free_slots', arguments: { labId: 1, date } } },
    { id: 4, method: 'tools/call', params: { name: 'not_a_tool' } },
    { id: 5, method: 'tools/call', params: { name: 'suggest_slot', arguments: { labId: 1, date, request: 'Morning' } } },
    { id: 6, method: 'tools/call', params: { name: 'find_lecture', arguments: { number: 5 } } },
    { id: 7, method: 'tools/call', params: { name: 'search_lectures', arguments: { keyword: 'REST' } } },
    { id: 8, method: 'tools/call', params: { name: 'find_lecture', arguments: { number: 99 } } },
    { id: 9, method: 'not_a_method' }
  ];
  const child = spawn(process.execPath, ['mcp-server/server.js'], {
    env: {
      ...process.env,
      DATABASE_URL: connectionString,
      PGOPTIONS: '-c search_path=' + schema,
      MCP_SESSION_TOKEN: loggedIn.Cookie.split('=')[1],
      GEMINI_API_KEY: ''
    },
    stdio: ['pipe', 'pipe', 'inherit']
  });
  const closed = once(child, 'close');
  child.stdin.end(inputs.map(message => JSON.stringify({ jsonrpc: '2.0', ...message })).join('\n') + '\n{\n');
  let output = '';
  for await (const chunk of child.stdout) output += chunk;
  assert.deepEqual(await closed, [0, null]);
  const replies = output.trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(replies.map(reply => reply.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, null]);
  assert.equal(replies[0].result.protocolVersion, '2025-11-25');
  const names = replies[1].result.tools.map(tool => tool.name);
  for (const name of ['find_lecture', 'search_lectures', ...tools.map(tool => tool.name)]) assert.ok(names.includes(name));
  assert.equal(JSON.parse(replies[2].result.content[0].text).length, 8);
  assert.equal(replies[3].error.code, -32602);
  assert.equal(JSON.parse(replies[4].result.content[0].text).fallback, true);
  assert.match(replies[5].result.content[0].text, /Lecture 5/);
  assert.match(replies[6].result.content[0].text, /REST/);
  assert.equal(replies[7].result.isError, true);
  assert.equal(replies[8].error.code, -32601);
  assert.equal(replies[9].error.code, -32700);
});
