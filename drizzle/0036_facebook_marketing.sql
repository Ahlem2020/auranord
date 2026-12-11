-- Organic Facebook publishing. Access tokens are server secrets, never rows.
CREATE TABLE IF NOT EXISTS social_settings (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS social_posts (
 id TEXT PRIMARY KEY, caption TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '',
 video TEXT NOT NULL DEFAULT '', job TEXT,
 status TEXT NOT NULL DEFAULT 'draft', scheduled_at TEXT, facebook_id TEXT, error TEXT,
 source TEXT NOT NULL DEFAULT 'manual', created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS social_due ON social_posts(status,scheduled_at);
CREATE TABLE IF NOT EXISTS social_ai_usage (month TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS social_runtime (id INTEGER PRIMARY KEY CHECK(id=1), last_run TEXT NOT NULL, error TEXT);
-- D1 caps one blob near 2 MB: media over 1 MB keeps its first MB in media.data and continues here (n = 1, 2, ...).
CREATE TABLE IF NOT EXISTS media_chunks (id TEXT NOT NULL, n INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(id,n));
