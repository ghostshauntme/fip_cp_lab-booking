export function createQueries(pool) {
  return {
    async checkDatabase() {
      await pool.query({ text: 'SELECT 1', query_timeout: 3000 });
    },
    async findUser(email) {
      const { rows } = await pool.query(
        'SELECT id, password_hash FROM users WHERE email = $1', [email]
      );
      return rows[0];
    },
    async linkGoogle(email, subject) {
      const linked = await pool.query('SELECT id FROM users WHERE google_subject = $1', [subject]);
      if (linked.rows[0]) return linked.rows[0];
      try {
        const { rows } = await pool.query(`
          INSERT INTO users (email, google_subject) VALUES ($1, $2)
          ON CONFLICT (email) DO UPDATE SET google_subject = EXCLUDED.google_subject
            WHERE users.google_subject IS NULL OR users.google_subject = EXCLUDED.google_subject
          RETURNING id`, [email, subject]);
        return rows[0];
      } catch (error) {
        if (error.code !== '23505') throw error;
        const { rows } = await pool.query('SELECT id FROM users WHERE google_subject = $1', [subject]);
        return rows[0];
      }
    },
    async insertSession(tokenHash, userId, expiresAt) {
      await pool.query(
        'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [tokenHash, userId, expiresAt]
      );
    },
    async findSession(tokenHash) {
      const { rows } = await pool.query(
        'SELECT user_id, role FROM sessions JOIN users ON users.id = user_id WHERE token_hash = $1 AND expires_at > now()', [tokenHash]
      );
      return rows[0];
    },
    async deleteSession(tokenHash) {
      await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
    },
    async listLabs() {
      const { rows } = await pool.query('SELECT id, name, location FROM labs ORDER BY name, id');
      return rows;
    }
  };
}
