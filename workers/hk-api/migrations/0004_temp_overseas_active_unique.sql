-- Rate-limit cleanup helper (HMAC bucket keys; no plaintext identifiers).
-- Note: multiple submissions per student_no are allowed (Google Forms–style history).
-- Do NOT add a unique active index on student_no.

CREATE INDEX IF NOT EXISTS idx_temp_overseas_rate_limits_reset
  ON temp_overseas_rate_limits (reset_at);
