import pg from 'pg';
import { hashPassword, normalizeEmail, validEmail } from '../services/auth.js';

const email = normalizeEmail(process.env.SEED_EMAIL);
const password = process.env.SEED_PASSWORD;
const role = process.env.SEED_ROLE || 'student';
if (!['student', 'staff'].includes(role)) throw new Error('SEED_ROLE must be student or staff.');
if (!process.env.DATABASE_URL || !validEmail(email) || !password || password.length < 12 || password.length > 128) {
  throw new Error('Set DATABASE_URL, a valid SEED_EMAIL and a 12–128 character SEED_PASSWORD.');
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  const hash = await hashPassword(password);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING',
      [email, hash, role]
    );
    await client.query(
      'INSERT INTO labs (name, location) VALUES ($1, $2), ($3, $4) ON CONFLICT DO NOTHING',
      ['Lab A', 'Building 1, room 101', 'Lab B', 'Building 1, room 102']
    );
    await client.query(`
      INSERT INTO workstations (lab_id, label)
      SELECT id, 'PC-' || n FROM labs CROSS JOIN generate_series(1, 3) AS n
      WHERE location IN ('Building 1, room 101', 'Building 1, room 102')
        AND name IN ('Lab A', 'Lab B')
      ON CONFLICT DO NOTHING
    `);
    await client.query('COMMIT');
    console.log('Demo data prepared. Existing credentials were preserved.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
