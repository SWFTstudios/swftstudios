-- Later payments on a project that already exists (the final 50%, for example).
-- The first payment stays on projects.stripe_checkout_id. One row per Stripe checkout, so a repeated
-- webhook can't be counted twice.
-- Apply to D1 swft-portal before deploying the code that uses it.
CREATE TABLE IF NOT EXISTS project_payments (
  checkout_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  amount INTEGER,                -- cents
  currency TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_payments_project ON project_payments(project_id);
