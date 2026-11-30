import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OAuth2Client } from 'google-auth-library';
import { createAuth } from '../src/services/auth.js';
import { createBookingService } from '../src/services/bookings.js';
import { createGoogleProvider } from '../src/services/google.js';
import { createSuggestionService } from '../src/services/suggestions.js';

test('Booking services reject invalid input, races and inventory conflicts', async () => {
  const student = { user_id: 1, role: 'student' };
  const staff = { user_id: 2, role: 'staff' };
  const dbFailure = code => { throw Object.assign(new Error('Database error'), { code }); };
  const service = createBookingService({
    insertBooking: async () => undefined,
    bookingOwner: async id => id === 1 ? student.user_id : undefined,
    deleteBooking: async () => 0,
    addLab: async () => dbFailure('23505'),
    addWorkstation: async (id, label) => dbFailure(label === 'exists' ? '23505' : '23503')
  });

  assert.throws(() => service.listFreeSlots(student, 'abc', '2099-06-01'), { status: 400 });
  assert.throws(() => service.listFreeSlots(student, 0, '2099-06-01'), { status: 400 });
  assert.throws(() => service.listMyBookings(null), { status: 401 });
  await assert.rejects(service.bookSlot(student, { workstationId: 1, slotStart: 'invalid' }), { status: 400 });
  await assert.rejects(service.bookSlot(student, { workstationId: 1, slotStart: '2099-06-01T06:00:00Z' }), { status: 400 });
  await assert.rejects(service.cancelBooking(student, 99), { status: 404 });
  await assert.rejects(service.cancelBooking(student, 1), { status: 404 });
  await assert.rejects(service.addLab(staff, { name: '', location: 'Here' }), { status: 400 });
  await assert.rejects(service.addLab(staff, { name: 'Lab', location: 'Here' }), { status: 409 });
  await assert.rejects(service.addWorkstation(staff, 1, { label: 'exists' }), { status: 409 });
  await assert.rejects(service.addWorkstation(staff, 1, { label: 'new' }), { status: 404 });
  await assert.rejects(service.addWorkstation(staff, 1, { label: '' }), { status: 400 });
});

test('Sign-in and suggestions reject malformed input before using dependencies', async () => {
  const auth = createAuth({ findUser: () => assert.fail('Invalid credentials must be rejected before lookup.') });
  assert.equal(await auth.signIn('invalid', 'password'), null);
  const suggest = createSuggestionService({ listFreeSlots: () => assert.fail('Invalid prompt must be rejected.') }, null);
  await assert.rejects(suggest({ user_id: 1 }, { request: '' }), { status: 400 });
});

test('The Google code exchange verifies the ID token against the application audience', async t => {
  t.mock.method(OAuth2Client.prototype, 'getToken', async options => {
    assert.deepEqual(options, { code: 'test-code', codeVerifier: 'test-verifier' });
    return { tokens: { id_token: 'test-id-token' } };
  });
  const identity = { email: 'student@example.test', sub: 'provider-id', email_verified: true };
  t.mock.method(OAuth2Client.prototype, 'verifyIdToken', async options => {
    assert.deepEqual(options, { audience: 'test-client', idToken: 'test-id-token' });
    return { getPayload: () => identity };
  });
  const provider = createGoogleProvider({
    baseUrl: 'https://app.example.test', clientId: 'test-client', clientSecret: 'test-secret'
  });
  assert.deepEqual(await provider.verifyCode('test-code', 'test-verifier'), identity);
});
