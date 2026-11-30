export function createQueries(pool) {
  return {
    async findUser(email) {
      const { rows } = await pool.query(
        'SELECT id, password_hash FROM users WHERE email = $1', [email]
      );
      return rows[0];
    },
    async insertSession(tokenHash, userId, expiresAt) {
      await pool.query(
        'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [tokenHash, userId, expiresAt]
      );
    },
    async findSession(tokenHash) {
      const { rows } = await pool.query(
        'SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > now()', [tokenHash]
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
