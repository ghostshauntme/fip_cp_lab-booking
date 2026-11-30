import pg from 'pg';
import { createApp } from './app.js';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before starting Lab Booking.');
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000
});
pool.on('error', () => console.error('An idle database connection failed.'));
const app = createApp(pool, { production: process.env.NODE_ENV === 'production' });
const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log('Lab Booking listening on port ' + port));
