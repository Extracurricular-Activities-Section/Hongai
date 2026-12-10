CREATE TABLE IF NOT EXISTS temp_overseas_submissions (
  id TEXT PRIMARY KEY NOT NULL,
  student_no TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  student_confirmed INTEGER NOT NULL,
  submitted_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  client_ip_hash TEXT,
  user_agent TEXT,
  voided_at TEXT,
  voided_by_staff_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_temp_overseas_updated_at
  ON temp_overseas_submissions (updated_at);
