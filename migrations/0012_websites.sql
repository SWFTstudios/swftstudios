-- Every website SWFT Studios looks after, shown in the admin Websites tab.
-- Apply to D1 swft-portal:  npx wrangler d1 migrations apply swft-portal --remote
-- The list itself is data, not code: add, hide and sort sites in the tab.
--
-- platform:   cloudflare | webflow | shopify | other (where the live site runs)
-- status:     shown | review (Elombe hasn't said if it belongs yet) | hidden
-- project_id: the client project whose click-to-edit editor opens (functions/_lib/site-editor.js)
-- webflow:    Webflow short name, for the Designer link
-- repo:       GitHub owner/name
-- thumb:      picture for the card, a path on this site or an https URL
CREATE TABLE IF NOT EXISTS websites (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL DEFAULT 'other' CHECK (platform IN ('cloudflare', 'webflow', 'shopify', 'other')),
  status TEXT NOT NULL DEFAULT 'shown' CHECK (status IN ('shown', 'review', 'hidden')),
  project_id TEXT,
  webflow TEXT,
  repo TEXT,
  thumb TEXT,
  sort INTEGER NOT NULL DEFAULT 100,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
);
