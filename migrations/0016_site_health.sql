-- Site health checks for the admin Site health tab. How it works: docs/SITE_HEALTH.md
-- Apply to D1 swft-portal before deploying the code that uses it.
CREATE TABLE IF NOT EXISTS site_health (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  report TEXT NOT NULL,          -- JSON from functions/_lib/site-health.js
  checked_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_health_site ON site_health(website_id, id);

-- Websites whose client may see their own report. Empty = no client sees anything.
CREATE TABLE IF NOT EXISTS site_health_shared (
  website_id TEXT PRIMARY KEY,
  shared_at TEXT NOT NULL DEFAULT (datetime('now'))
);
