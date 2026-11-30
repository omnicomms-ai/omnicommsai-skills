-- worker/schema.sql. Safe to apply more than once.
-- Visitor submissions start as 'pending' and are shown only after the owner approves them.
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  ip_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS comments_slug_status ON comments (slug, status, created_at);
CREATE INDEX IF NOT EXISTS comments_ip_time ON comments (ip_hash, created_at);
