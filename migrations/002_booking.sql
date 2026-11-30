ALTER TABLE users ADD COLUMN role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'staff'));
ALTER TABLE users ADD COLUMN google_subject text UNIQUE;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

CREATE TABLE workstations (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lab_id integer NOT NULL REFERENCES labs (id),
  label text NOT NULL,
  UNIQUE (lab_id, label)
);

CREATE TABLE bookings (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users (id),
  workstation_id integer NOT NULL REFERENCES workstations (id),
  slot_start timestamptz NOT NULL,
  UNIQUE (workstation_id, slot_start)
);
