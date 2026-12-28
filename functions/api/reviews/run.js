/**
 * POST /api/reviews/run: send the review emails that have come due. Called every 2 minutes by workers/reviews.
 * Open on purpose: it takes no input, only sends what was already scheduled for now, and never sends anything twice.
 */
import { json } from "../../_lib/portal-auth.js";
import { requireDb } from "../../_lib/portal-db.js";
import { runDue } from "../../_lib/reviews.js";

export async function onRequestPost({ env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false }, 503);
  try {
    await runDue(env, db);
    return json({ ok: true }, 200, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error("review run failed", err);
    return json({ ok: false }, 500);
  }
}
