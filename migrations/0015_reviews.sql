-- Google review requests: a thank-you, the review ask a few minutes later, and one follow-up.
-- One row in review_businesses per business that uses it (SWFT Studios first). How it works: docs/REVIEWS.md
-- Apply to D1 swft-portal before deploying the code that uses it.
CREATE TABLE IF NOT EXISTS review_businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  review_url TEXT,                       -- the Google "Get more reviews" link; nothing sends without it
  from_name TEXT NOT NULL,
  from_email TEXT NOT NULL,              -- must be on a domain Resend can send from
  reply_to TEXT,
  signoff TEXT,
  address TEXT,                          -- postal address for the footer
  thanks_on INTEGER NOT NULL DEFAULT 1,
  ask_minutes INTEGER NOT NULL DEFAULT 10,
  remind_days INTEGER NOT NULL DEFAULT 7, -- 0 = no follow-up
  copy TEXT NOT NULL DEFAULT '{}',       -- JSON: only the wording that differs from the defaults in reviews.js
  token TEXT NOT NULL UNIQUE,            -- the business's private link
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per customer asked. `step` is the next email to send, `due_at` is when.
CREATE TABLE IF NOT EXISTS review_asks (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  name TEXT,
  email TEXT NOT NULL COLLATE NOCASE,
  source TEXT NOT NULL,                  -- admin | stripe | link | test
  source_ref TEXT NOT NULL,              -- the same job sent twice is one ask
  token TEXT NOT NULL UNIQUE,            -- in this customer's email links
  step TEXT NOT NULL CHECK (step IN ('thanks', 'ask', 'remind', 'done', 'stopped')),
  due_at TEXT,
  tries INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  stop_reason TEXT,
  thanked_at TEXT,
  asked_at TEXT,
  reminded_at TEXT,
  opened_at TEXT,                        -- they opened the Google review page
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (business_id, source_ref),
  FOREIGN KEY (business_id) REFERENCES review_businesses(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_review_asks_due ON review_asks(step, due_at);
CREATE INDEX IF NOT EXISTS idx_review_asks_person ON review_asks(business_id, email);

CREATE TABLE IF NOT EXISTS review_optouts (
  business_id TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (business_id, email)
);

INSERT OR IGNORE INTO review_businesses (id, name, from_name, from_email, reply_to, signoff, ask_minutes, copy, token) VALUES (
  'swft', 'SWFT Studios', 'Elombe at SWFT Studios', 'elombe@swftstudios.com', 'elombe@swftstudios.com', 'Elombe' || char(10) || 'SWFT Studios', 5,
  json_object(
    'thanks_body', 'Hi {first_name},' || char(10) || char(10) || 'Your payment came through. Thank you! It was great working with you.' || char(10) || char(10) || 'If anything comes up, just reply to this email.',
    'ask_subject', 'Do you mind leaving a review?',
    'ask_body', 'Hey {first_name},' || char(10) || char(10) || 'Do you mind leaving me a Google review? It takes about a minute, and it helps other people decide if SWFT Studios is right for them.'
  ),
  lower(hex(randomblob(16)))
);
