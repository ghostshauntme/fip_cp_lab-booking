import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scrypt);
const sessionDurationMs = 8 * 60 * 60 * 1000;
const dummyHash = '0'.repeat(32) + ':' + '0'.repeat(128);

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function validEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await deriveKey(password, salt, 64);
  return salt + ':' + key.toString('hex');
}

function sessionHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function validToken(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}

export function createAuth(queries) {
  async function issueSession(userId) {
    const token = randomBytes(32).toString('hex');
    await queries.insertSession(sessionHash(token), userId, new Date(Date.now() + sessionDurationMs));
    return { token, sessionDurationMs };
  }

  return {
    async signIn(emailInput, password) {
      const email = normalizeEmail(emailInput);
      if (!validEmail(email) || typeof password !== 'string' || password.length < 1 || password.length > 128) {
        return null;
      }
      const user = await queries.findUser(email);
      const [salt, expected] = (user?.password_hash ?? dummyHash).split(':');
      const actual = await deriveKey(password, salt, 64);
      if (!timingSafeEqual(actual, Buffer.from(expected, 'hex')) || !user?.password_hash) return null;
      return issueSession(user.id);
    },
    async signInWithGoogle(identity) {
      const email = normalizeEmail(identity?.email);
      if (identity?.email_verified !== true || !validEmail(email)
        || typeof identity.sub !== 'string' || !identity.sub) return null;
      const user = await queries.linkGoogle(email, identity.sub);
      return user ? issueSession(user.id) : null;
    },
    async getSession(token) {
      return validToken(token) ? queries.findSession(sessionHash(token)) : null;
    },
    async signOut(token) {
      if (validToken(token)) await queries.deleteSession(sessionHash(token));
    }
  };
}
