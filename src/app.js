import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { createQueries } from './db/queries.js';
import { bookingQueries } from './db/bookings.js';
import { createBookingService, ServiceError } from './services/bookings.js';
import { registerBookingRoutes } from './routes/bookings.js';
import { registerGoogleRoutes } from './routes/google.js';
import { createSuggestionService } from './services/suggestions.js';
import { createAuth } from './services/auth.js';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const viewsDir = fileURLToPath(new URL('../views/', import.meta.url));
const sessionCookie = 'lab_session';

export function createApp(pool, { production = false, google = null, chooseSlot = null } = {}) {
  const app = express();
  const queries = createQueries(pool);
  const auth = createAuth(queries);
  const getSession = request => auth.getSession(request.cookies[sessionCookie]);
  const bookings = createBookingService(bookingQueries(pool));
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' };
  async function sendSession(request, response, session) {
    await auth.signOut(request.cookies[sessionCookie]);
    response.cookie(sessionCookie, session.token, { ...cookieOptions, maxAge: session.sessionDurationMs });
  }
  if (production) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(cookieParser());
  app.use('/assets', express.static(publicDir));
  app.use((request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/health', async (request, response) => {
    try {
      await queries.checkDatabase();
      return response.json({ status: 'ok' });
    } catch {
      return response.status(503).json({ status: 'unavailable' });
    }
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
    skipSuccessfulRequests: true,
    message: { message: 'Too many sign-in attempts. Try again in a minute.' }
  });

  app.post('/api/session', requireJson, signInLimit, json, async (request, response) => {
    const { email, password } = request.body ?? {};
    const session = await auth.signIn(email, password);
    if (!session) return response.status(401).json({ message: 'The email or password is incorrect.' });
    await sendSession(request, response, session);
    return response.status(204).end();
  });

  app.delete('/api/session', async (request, response) => {
    await auth.signOut(request.cookies[sessionCookie]);
    return response.clearCookie(sessionCookie, cookieOptions).status(204).end();
  });

  app.get('/api/session', async (request, response) => {
    const session = await getSession(request);
    if (!session) return response.status(401).json({ message: 'Please sign in first.' });
    return response.json({ role: session.role });
  });

  app.get('/api/labs', async (request, response) => {
    const session = await auth.getSession(request.cookies[sessionCookie]);
    if (!session) return response.status(401).json({ message: 'Please sign in to view the labs.' });
    return response.json(await queries.listLabs());
  });

  registerGoogleRoutes(app, google, auth, cookieOptions, sendSession);
  const suggestSlot = createSuggestionService(bookings, chooseSlot);
  app.post('/api/suggestions', requireJson, json, async (request, response) => {
    response.json(await suggestSlot(await getSession(request), request.body));
  });

  registerBookingRoutes(app, bookings, getSession, requireJson, json);

  app.use((error, request, response, next) => {
    if (error instanceof ServiceError) return response.status(error.status).json({ message: error.message });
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
