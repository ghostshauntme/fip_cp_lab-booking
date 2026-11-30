import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { createQueries } from './db/queries.js';
import { createAuth } from './services/auth.js';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const viewsDir = fileURLToPath(new URL('../views/', import.meta.url));
const sessionCookie = 'lab_session';

export function createApp(pool, { production = false } = {}) {
  const app = express();
  const queries = createQueries(pool);
  const auth = createAuth(queries);
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' };
  if (production) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(cookieParser());
  app.use('/assets', express.static(publicDir));
  app.use((request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/', (request, response) => response.redirect('/labs'));
  app.get('/login', (request, response) => response.sendFile(viewsDir + 'login.html'));
  app.get('/labs', async (request, response) => {
    const session = await auth.getSession(request.cookies[sessionCookie]);
    if (!session) return response.redirect('/login');
    return response.sendFile(viewsDir + 'labs.html');
  });

  const requireJson = (request, response, next) => {
    if (!request.is('application/json')) {
      return response.status(415).json({ message: 'Send the request as JSON.' });
    }
    return next();
  };
  const json = express.json({ limit: '4kb' });
  const signInLimit = rateLimit({
    windowMs: 60_000,
    limit: 10,
    message: { message: 'Too many sign-in attempts. Try again in a minute.' }
  });

  app.post('/api/session', requireJson, signInLimit, json, async (request, response) => {
    const { email, password } = request.body ?? {};
    const session = await auth.signIn(email, password);
    if (!session) return response.status(401).json({ message: 'The email or password is incorrect.' });
    await auth.signOut(request.cookies[sessionCookie]);
    return response.cookie(sessionCookie, session.token, {
      ...cookieOptions, maxAge: session.sessionDurationMs
    }).status(204).end();
  });

  app.delete('/api/session', async (request, response) => {
    await auth.signOut(request.cookies[sessionCookie]);
    return response.clearCookie(sessionCookie, cookieOptions).status(204).end();
  });

  app.get('/api/labs', async (request, response) => {
    const session = await auth.getSession(request.cookies[sessionCookie]);
    if (!session) return response.status(401).json({ message: 'Please sign in to view the labs.' });
    return response.json(await queries.listLabs());
  });

  app.use((error, request, response, next) => {
    if (response.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') {
      return response.status(400).json({ message: 'The request contains invalid JSON.' });
    }
    if (error.type === 'entity.too.large') {
      return response.status(413).json({ message: 'The request is too large.' });
    }
    return response.status(500).json({ message: 'Lab Booking is temporarily unavailable. Please try again.' });
  });

  return app;
}
