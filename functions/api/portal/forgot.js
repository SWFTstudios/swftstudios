/**
 * POST /api/portal/forgot  { email }
 * "Forgot password?" Emails a one-time link to set a new password, or a first one. The answer is the same
 * whether or not the account exists, so this can't be used to find out who SWFT's clients are.
 */
import { sameOrigin } from "../../_lib/admin-auth.js";
import { recentlySent, sendLoginLink } from "../../_lib/login-links.js";
import { isValidEmail, json, str } from "../../_lib/portal-auth.js";
import { findUserByEmail, requireDb } from "../../_lib/portal-db.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = requireDb(env);
  if (!db) return json({ ok: false, error: "Portal storage is not configured." }, 503);
  if (!sameOrigin(request)) return json({ ok: false, error: "Bad origin." }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid JSON" }, 400); }
  const email = str(body?.email, 320).toLowerCase();
  if (!isValidEmail(email)) return json({ ok: false, error: "Enter your email address." }, 400);

  const job = (async () => {
    const user = await findUserByEmail(db, email);
    if (!user || (await recentlySent(db, user.id))) return;
    const { sent } = await sendLoginLink(env, db, user, { asked: true });
    if (!sent) console.error("password link not sent for user", user.id);
  })().catch((err) => console.error("portal forgot failed", err));
  // Answer first: waiting for the email would make real accounts measurably slower than made-up ones.
  if (context.waitUntil) context.waitUntil(job); else await job;
  return json({ ok: true });
}

export function onRequestOptions() {
  return new Response(null, { status: 204 });
}
