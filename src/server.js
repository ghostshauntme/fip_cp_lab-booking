import pg from 'pg';
import { createGoogleProvider } from './services/google.js';
import { geminiClient } from './services/suggestions.js';
import { createApp } from './app.js';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before starting Lab Booking.');
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000
});
pool.on('error', () => console.error('An idle database connection failed.'));
const app = createApp(pool, {
  production: process.env.NODE_ENV === 'production',
  google: createGoogleProvider({
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    baseUrl: process.env.APP_BASE_URL
  }),
  chooseSlot: geminiClient({ key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL })
});
const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => console.log('Lab Booking listening on port ' + server.address().port));
process.once('SIGTERM', () => server.close(() => pool.end()));
