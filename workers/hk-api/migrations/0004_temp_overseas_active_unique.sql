-- FINAL-001 / FINAL-021: at most one active (non-voided) submission per student_no.
-- If production already has duplicate active rows, void older ones BEFORE applying
-- (see scripts/temp-overseas-encrypt-legacy.mjs and SECURITY_DEPLOYMENT_CHECKLIST.md).

CREATE UNIQUE INDEX IF NOT EXISTS idx_temp_overseas_one_active
  ON temp_overseas_submissions (student_no)
  WHERE voided_at IS NULL;

-- Rate-limit cleanup helper (HMAC bucket keys; no plaintext identifiers).
CREATE INDEX IF NOT EXISTS idx_temp_overseas_rate_limits_reset
  ON temp_overseas_rate_limits (reset_at);
