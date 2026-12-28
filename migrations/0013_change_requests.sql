-- Client change requests: a private link per website, what the client asked for, the proof
-- that goes back to them, and where the owner gets the alert.
-- Apply to D1 swft-portal:  npx wrangler d1 migrations apply swft-portal --remote
-- How it all works: docs/CHANGE_REQUESTS.md
CREATE TABLE IF NOT EXISTS request_links (
  website_id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- status: new > working > ready (Elombe checks the preview) > published > sent (client has the proof)
--         closed = not doing it, or handled another way
-- summary: what changed, in plain words. This is the text of the client's update email.
CREATE TABLE IF NOT EXISTS change_requests (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  page TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'working', 'ready', 'published', 'sent', 'closed')),
  summary TEXT,
  preview_url TEXT,
  thread_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_change_requests_site ON change_requests(website_id, created_at);
CREATE INDEX IF NOT EXISTS idx_change_requests_status ON change_requests(status);

-- kind: client = sent with the request; before / after = proof pictures
CREATE TABLE IF NOT EXISTS change_request_files (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('client', 'before', 'after')),
  name TEXT NOT NULL,
  mime TEXT,
  size INTEGER NOT NULL DEFAULT 0,
  r2_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_change_request_files ON change_request_files(request_id);

-- One row: the Slack incoming webhook that new requests are posted to (pasted into the Requests tab).
-- It can only post to the one channel it was made for.
CREATE TABLE IF NOT EXISTS request_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  slack_webhook TEXT
);
