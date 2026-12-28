/**
 * /api/reviews: a business adds a customer after a finished job. No password: the business's private link
 * (/portal/reviews.html#c=<token>) carries the key, sent as X-Review-Link.
 *   GET   { business, asked, opened, asks }
 *   POST  JSON { name?, email, ref? }   start the thank-you, review ask and follow-up for that customer
 * Zapier, Make or a booking tool can POST here too, with the same header. `ref` is the job or invoice number,
 * so the same job sent twice asks once.
 */
import { json, str } from "../../_lib/portal-auth.js";
import { requireDb } from "../../_lib/portal-db.js";
import { askList, businessByToken, missing, startAsk } from "../../_lib/reviews.js";

const noStore = { "Cache-Control": "no-store" };
const fail = (error, status) => json({ ok: false, error }, status, noStore);
const BAD_LINK = "This link doesn't work anymore. Ask SWFT Studios for a new one.";

async function view(db, biz) {
  return { ok: true, business: biz.name, ready: !missing(biz).length && !!biz.active, thanks: !!biz.thanks_on, askMinutes: biz.ask_minutes, remindDays: biz.remind_days, ...(await askList(db, biz.id, 20)) };
}

export async function onRequestGet({ request, env }) {
  const db = requireDb(env);
  if (!db) return fail("Not available right now.", 503);
  try {
    const biz = await businessByToken(db, request.headers.get("X-Review-Link"));
    return biz ? json(await view(db, biz), 200, noStore) : fail(BAD_LINK, 404);
  } catch (err) {
    console.error("reviews get failed", err);
    return fail("Not available right now.", 500);
  }
}

export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return fail("Not available right now.", 503);
  try {
    const biz = await businessByToken(db, request.headers.get("X-Review-Link"));
    if (!biz) return fail(BAD_LINK, 404);
    let b;
    try { b = await request.json(); } catch { b = null; }
    if (!b || typeof b !== "object") return fail("Invalid JSON.", 400);
    const email = str(b.email, 200).toLowerCase();
    const r = await startAsk(env, db, biz, { name: str(b.name, 80), email, source: "link", ref: `link:${str(b.ref, 80) || crypto.randomUUID()}` });
    if (r.error) return fail(r.error, r.status);
    return json(await view(db, biz), 200, noStore);
  } catch (err) {
    console.error("review ask failed", err);
    return fail("That didn't send. Please try again.", 500);
  }
}
