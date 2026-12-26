-- Retention Desk write-back. One row per action a visitor takes.
-- Rows older than 7 days are deleted by the Worker's daily cron.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vid TEXT NOT NULL,            -- anonymous visitor id (random UUID made in the browser)
  client_id INTEGER NOT NULL,   -- dataset client id, 8700000001 to 8700005001
  kind TEXT NOT NULL,           -- call | review | assign | contacted | uncontacted
  outcome TEXT,                 -- one of 4 fixed outcomes (call only)
  follow_up TEXT,               -- YYYY-MM-DD or NULL (call only)
  note TEXT,                    -- one of 4 fixed notes or NULL (call only)
  assign INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,  -- epoch ms
  ip_hash TEXT NOT NULL         -- salted SHA-256 of the IP, for rate limits only
);
CREATE INDEX IF NOT EXISTS events_vid ON events (vid, created_at);
CREATE INDEX IF NOT EXISTS events_ip ON events (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS events_time ON events (created_at);
-- Running totals per UTC day, so the live count and the storage cap never scan the events table.
CREATE TABLE IF NOT EXISTS daily (
  day TEXT PRIMARY KEY,
  rows INTEGER NOT NULL DEFAULT 0,
  calls INTEGER NOT NULL DEFAULT 0
);
