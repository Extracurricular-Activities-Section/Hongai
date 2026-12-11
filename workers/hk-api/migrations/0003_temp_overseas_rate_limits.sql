CREATE TABLE IF NOT EXISTS temp_overseas_rate_limits (
  bucket_key TEXT PRIMARY KEY NOT NULL,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_temp_overseas_rate_reset
  ON temp_overseas_rate_limits (reset_at);
