/**
 * /api/admin/reviews: Google review requests (admin only; writes need same-origin). See docs/REVIEWS.md
 *   GET                        { businesses }
 *   GET  ?business=<id>        { business, asked, opened, asks }
 *   GET  ?project=<id>         { paid, ask } for the Paid button on a project
 *   POST { action, ... }
 *     paid   { projectId, name }     final payment is in: tick the step, start the thank-you and review ask
 *     add    { name }                a new business
 *     save   { id, ...settings }     only the fields sent change
 *     fresh_link { id }              replace the business's private link
 *     test   { id, email, name }     the whole sequence, minutes apart, to one address
 *     stop   { askId }               no more emails to this customer for this job
 */
import { requireAdmin } from "../../_lib/admin-auth.js";
import { isValidEmail, json, randomId, str } from "../../_lib/portal-auth.js";
import { origin } from "../../_lib/email-prefs.js";
import { askList, canSendFrom, cleanReviewUrl, copyOf, DEFAULT_COPY, getBusiness, missing, OWN, projectPaid, SENDER_DOMAINS, startAsk, stopAsk } from "../../_lib/reviews.js";

const noStore = { "Cache-Control": "no-store" };
const ok = (data = {}) => json({ ok: true, ...data }, 200, noStore);
const fail = (error, status = 400) => json({ ok: false, error }, status, noStore);

function shown(env, b) {
  return {
    id: b.id, name: b.name, own: b.id === OWN, reviewUrl: b.review_url || "", fromName: b.from_name, fromEmail: b.from_email, replyTo: b.reply_to || "",
    signoff: b.signoff || "", address: b.address || "", thanksOn: !!b.thanks_on, askMinutes: b.ask_minutes, remindDays: b.remind_days,
    active: !!b.active, copy: copyOf(b), missing: missing(b), link: `${origin(env)}/portal/reviews.html#c=${b.token}`,
  };
}

const FINAL = "project_id = ? AND title = 'Final payment' COLLATE NOCASE";

export async function onRequestGet(context) {
  const gate = await requireAdmin(context);
  if (gate.response) return gate.response;
  const { env } = context, db = gate.db;
  const q = new URL(context.request.url).searchParams;
  try {
    if (q.get("project")) {
      const id = str(q.get("project"), 64);
      const step = await db.prepare(`SELECT status FROM project_milestones WHERE ${FINAL}`).bind(id).first();
      const ask = await db.prepare("SELECT id, step, stop_reason, thanked_at, asked_at FROM review_asks WHERE business_id = ? AND source_ref = ?").bind(OWN, `project:${id}`).first();
      const own = await getBusiness(db, OWN);
      return ok({ paid: step?.status === "done", ask: ask || null, missing: missing(own), paused: !own.active, askMinutes: own.ask_minutes, thanksOn: !!own.thanks_on });
    }
    if (q.get("business")) {
      const b = await getBusiness(db, str(q.get("business"), 64));
      return b ? ok({ business: shown(env, b), ...(await askList(db, b.id)) }) : fail("Business not found.", 404);
    }
    const { results } = await db.prepare(
      `SELECT b.*, (SELECT COUNT(asked_at) FROM review_asks a WHERE a.business_id = b.id AND a.source != 'test') asked,
        (SELECT COUNT(opened_at) FROM review_asks a WHERE a.business_id = b.id AND a.source != 'test') opened
       FROM review_businesses b ORDER BY b.id != ?, b.name COLLATE NOCASE`
    ).bind(OWN).all();
    // Nothing should wait this long. If it does, the timer (workers/reviews) isn't running.
    const late = await db.prepare(
      `SELECT COUNT(*) n FROM review_asks a JOIN review_businesses b ON b.id = a.business_id
       WHERE a.step IN ('thanks', 'ask', 'remind') AND a.tries = 0 AND a.due_at < datetime('now', '-20 minutes') AND (b.active = 1 OR a.source = 'test')`
    ).first();
    return ok({ late: late.n, businesses: results.map((b) => ({ ...shown(env, b), asked: b.asked, opened: b.opened })) });
  } catch (err) {
    console.error("admin reviews failed", err);
    return fail("Could not load reviews. Has migration 0015 been applied?", 500);
  }
}

const whole = (v, min, max) => (Number.isInteger(Number(v)) && String(v).trim() !== "" && Number(v) >= min && Number(v) <= max ? Number(v) : null);

/** Turn the settings form into columns, or return { error }. */
function settings(b, body) {
  const set = {};
  const has = (k) => body[k] !== undefined;
  if (has("name")) { set.name = str(body.name, 80); if (!set.name) return { error: "Add the business name." }; }
  if (has("reviewUrl")) {
    const raw = str(body.reviewUrl, 500);
    set.review_url = raw ? cleanReviewUrl(raw) : null;
    if (raw && !set.review_url) return { error: "That isn't a Google link. Copy it from Google Business Profile > Read reviews > Get more reviews." };
  }
  if (has("fromName")) set.from_name = str(body.fromName, 80) || set.name || b.name;
  if (has("fromEmail")) {
    set.from_email = str(body.fromEmail, 200).toLowerCase();
    if (!canSendFrom(set.from_email)) return { error: `The sending address has to end in @${SENDER_DOMAINS.join(" or @")}.` };
  }
  if (has("replyTo")) {
    set.reply_to = str(body.replyTo, 200).toLowerCase() || null;
    if (set.reply_to && !isValidEmail(set.reply_to)) return { error: "Check the address for replies." };
  }
  if (has("signoff")) set.signoff = str(body.signoff, 300) || null;
  if (has("address")) set.address = str(body.address, 200) || null;
  if (has("thanksOn")) set.thanks_on = body.thanksOn ? 1 : 0;
  if (has("active")) set.active = body.active ? 1 : 0;
  if (has("askMinutes")) { set.ask_minutes = whole(body.askMinutes, 0, 10080); if (set.ask_minutes === null) return { error: "Minutes before the review ask: 0 to 10080 (a week)." }; }
  if (has("remindDays")) { set.remind_days = whole(body.remindDays, 0, 30); if (set.remind_days === null) return { error: "Days before the follow-up: 0 to 30. 0 turns it off." }; }
  if (has("copy") && body.copy && typeof body.copy === "object") {
    const own = {};
    for (const k of Object.keys(DEFAULT_COPY)) {
      const v = str(body.copy[k], k.endsWith("subject") ? 150 : 2000);
      if (v && v !== DEFAULT_COPY[k]) own[k] = v;
    }
    set.copy = JSON.stringify(own);
  }
  return { set };
}

export async function onRequestPost(context) {
  const gate = await requireAdmin(context, { write: true });
  if (gate.response) return gate.response;
  const { request, env } = context, db = gate.db;
  let b;
  try { b = await request.json(); } catch { b = null; }
  if (!b || typeof b !== "object") return fail("Invalid JSON");
  try {
    if (b.action === "paid") {
      const id = str(b.projectId, 64);
      if (!(await db.prepare("SELECT 1 FROM projects WHERE id = ?").bind(id).first())) return fail("Project not found.", 404);
      await db.prepare(`UPDATE project_milestones SET status = 'done', completed_at = datetime('now') WHERE ${FINAL} AND status <> 'done'`).bind(id).run();
      const r = await projectPaid(env, db, id, { name: str(b.name, 80), source: "admin" });
      // The project is paid either way; say plainly when no email went out.
      return ok({ started: !!r.ok && !r.repeat, sent: !!r.sent, note: r.error || (r.repeat ? "This client was already asked." : "") });
    }
    if (b.action === "add") {
      const name = str(b.name, 80);
      if (!name) return fail("Add the business name.");
      const id = randomId(8);
      await db.prepare("INSERT INTO review_businesses (id, name, from_name, from_email, token) VALUES (?, ?, ?, ?, ?)")
        .bind(id, name, name, `reviews@${SENDER_DOMAINS[0]}`, randomId(16)).run();
      return ok({ id });
    }
    if (b.action === "stop") {
      const r = await stopAsk(db, str(b.askId, 64), "stopped by you");
      return r.meta?.changes ? ok() : fail("Nothing left to stop.", 409);
    }
    const biz = await getBusiness(db, str(b.id, 64));
    if (!biz) return fail("Business not found.", 404);
    if (b.action === "save") {
      const { set, error } = settings(biz, b);
      if (error) return fail(error);
      const cols = Object.keys(set);
      if (cols.length) await db.prepare(`UPDATE review_businesses SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`).bind(...cols.map((c) => set[c]), biz.id).run();
      return ok({ business: shown(env, await getBusiness(db, biz.id)) });
    }
    if (b.action === "fresh_link") {
      await db.prepare("UPDATE review_businesses SET token = ? WHERE id = ?").bind(randomId(16), biz.id).run();
      return ok({ business: shown(env, await getBusiness(db, biz.id)) });
    }
    if (b.action === "test") {
      const r = await startAsk(env, db, biz, { name: str(b.name, 80), email: str(b.email, 200), source: "test" });
      if (r.error) return fail(r.error, r.status);
      return r.sent ? ok() : fail("The email didn't go out. It will be tried again in a few minutes.", 502);
    }
    return fail("Unknown action.");
  } catch (err) {
    console.error("admin reviews write failed", err);
    return fail("Could not save.", 500);
  }
}
