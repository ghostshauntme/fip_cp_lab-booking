const localStart = "slot_start AT TIME ZONE 'Europe/Sofia'";

export function bookingQueries(pool) {
  return {
    async listSlots(labId, date) {
      const { rows } = await pool.query(`
        SELECT w.id AS workstation_id, w.label, s.slot_start
        FROM workstations w
        CROSS JOIN LATERAL (
          SELECT ($2::date + make_time(h, 0, 0)) AT TIME ZONE 'Europe/Sofia' AS slot_start
          FROM generate_series(9, 16) AS h
          WHERE extract(isodow FROM $2::date) <= 5
        ) s
        WHERE w.lab_id = $1 AND s.slot_start > now()
          AND NOT EXISTS (
            SELECT 1 FROM bookings b WHERE b.workstation_id = w.id AND b.slot_start = s.slot_start
          )
        ORDER BY s.slot_start, w.label, w.id`, [labId, date]);
      return rows;
    },
    async insertBooking(userId, workstationId, start) {
      const { rows } = await pool.query(`
        INSERT INTO bookings (user_id, workstation_id, slot_start)
        SELECT $1, w.id, slot_start
        FROM workstations w CROSS JOIN (SELECT $3::timestamptz AS slot_start) s
        WHERE w.id = $2 AND slot_start > now()
          AND extract(isodow FROM ${localStart}) <= 5
          AND extract(hour FROM ${localStart}) BETWEEN 9 AND 16
          AND date_trunc('hour', ${localStart}) = ${localStart}
        RETURNING id, workstation_id, slot_start`, [userId, workstationId, start]);
      return rows[0];
    },
    async bookingOwner(id) {
      const { rows } = await pool.query('SELECT user_id FROM bookings WHERE id = $1', [id]);
      return rows[0]?.user_id;
    },
    async deleteBooking(id, userId) {
      const result = await pool.query('DELETE FROM bookings WHERE id = $1 AND user_id = $2', [id, userId]);
      return result.rowCount;
    },
    async listBookings(userId = null) {
      const { rows } = await pool.query(`
        SELECT b.id, b.slot_start, w.label, l.name AS lab_name, u.email
        FROM bookings b JOIN workstations w ON w.id = b.workstation_id
        JOIN labs l ON l.id = w.lab_id JOIN users u ON u.id = b.user_id
        WHERE $1::integer IS NULL OR b.user_id = $1
        ORDER BY b.slot_start, b.id`, [userId]);
      return rows;
    },
    async addLab(name, location) {
      const { rows } = await pool.query(
        'INSERT INTO labs (name, location) VALUES ($1, $2) RETURNING id, name, location', [name, location]
      );
      return rows[0];
    },
    async addWorkstation(labId, label) {
      const { rows } = await pool.query(
        'INSERT INTO workstations (lab_id, label) VALUES ($1, $2) RETURNING id, lab_id, label', [labId, label]
      );
      return rows[0];
    }
  };
}
