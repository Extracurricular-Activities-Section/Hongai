-- Allow multiple rows per student_no: resubmit inserts a new row and voids older ones.
-- SQLite cannot DROP UNIQUE in-place; rebuild the table.

CREATE TABLE temp_overseas_submissions_v2 (
  id TEXT PRIMARY KEY NOT NULL,
  student_no TEXT NOT NULL,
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

INSERT INTO temp_overseas_submissions_v2 (
  id, student_no, payload_json, schema_version, student_confirmed,
  submitted_at, updated_at, client_ip_hash, user_agent, voided_at, voided_by_staff_id
)
SELECT
  id, student_no, payload_json, schema_version, student_confirmed,
  submitted_at, updated_at, client_ip_hash, user_agent, voided_at, voided_by_staff_id
FROM temp_overseas_submissions;

DROP TABLE temp_overseas_submissions;

ALTER TABLE temp_overseas_submissions_v2 RENAME TO temp_overseas_submissions;

CREATE INDEX IF NOT EXISTS idx_temp_overseas_updated_at
  ON temp_overseas_submissions (updated_at);

CREATE INDEX IF NOT EXISTS idx_temp_overseas_student_no
  ON temp_overseas_submissions (student_no);

CREATE INDEX IF NOT EXISTS idx_temp_overseas_student_active
  ON temp_overseas_submissions (student_no, voided_at);
