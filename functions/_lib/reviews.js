/**
 * Google review requests for SWFT Studios and for clients' businesses (migration 0015). See docs/REVIEWS.md
 *
 * Each customer moves through: thanks -> ask -> remind -> done. `step` is the next email, `due_at` is when.
 * startAsk() adds a customer and sends the first email; runDue() sends whatever has come due (called every
 * couple of minutes by workers/reviews).
 *
 * Google's rules, which this is built around: nothing in return for a review, never only happy customers,
 * never telling people what to write. https://support.google.com/business/answer/7400114
 */
import { isValidEmail, randomId, sha256Hex } from "./portal-auth.js";
import { origin } from "./email-prefs.js";
import { escapeHtml, sendResendEmail } from "./resend.js";

export const OWN = "swft";
export const SENDER_DOMAINS = ["swftstudios.com"]; // domains verified in Resend
export const REPEAT_DAYS = 180; // a returning customer isn't asked again before this
export const DAILY_LIMIT = 50; // per business link, so a leaked link can't send much
const MAX_TRIES = 5;
const EXPIRE_DAYS = 14; // something that couldn't go out for this long is dropped, not sent late
const TEST_MINUTES = 2;

export const DEFAULT_COPY = {
  thanks_subject: "Thank you from {business}",
  thanks_body: "Hi {first_name},\n\nThank you for choosing {business}. If you need anything, just reply to this email.",
  ask_subject: "Do you mind leaving {business} a review?",
  ask_body: "Hi {first_name},\n\nDo you mind leaving {business} a Google review? It takes about a minute, and it helps other people decide who to go with.",
  remind_subject: "A quick reminder about your review",
  remind_body: "Hi {first_name},\n\nJust one reminder in case this got buried. If you have a minute, a Google review would mean a lot.\n\nIf you already left one, thank you! This is the last time we'll ask.",
};

const stamp = (d) => d.toISOString().replace("T", " ").slice(0, 19);
const later = (now, minutes) => stamp(new Date(now.getTime() + minutes * 60000));

export function copyOf(biz) {
  let own = {};
  try { own = JSON.parse(biz.copy || "{}") || {}; } catch { /* use the defaults */ }
  return { ...DEFAULT_COPY, ...Object.fromEntries(Object.entries(own).filter(([k, v]) => DEFAULT_COPY[k] && typeof v === "string" && v.trim())) };
}

/** Only a real Google link, so the button in the email can't be pointed anywhere else. */
export function cleanReviewUrl(value) {
  let u;
  try { u = new URL(String(value || "").trim()); } catch { return null; }
  const h = u.hostname.toLowerCase();
  const ok = ["g.page", "share.google", "goo.gl", "maps.app.goo.gl", "google.com"].includes(h) || h.endsWith(".google.com");
  return u.protocol === "https:" && !u.username && !u.port && ok ? u.toString() : null;
}

export function canSendFrom(email) {
  return isValidEmail(email) && SENDER_DOMAINS.includes(String(email).split("@")[1].toLowerCase());
}

/** What still has to be filled in before this business can send. */
export function missing(biz) {
  const out = [];
  if (!cleanReviewUrl(biz.review_url)) out.push("the Google review link");
  if (!isValidEmail(biz.reply_to)) out.push("an email address for replies");
  return out;
}

/** "Maria Lopez" -> "Maria". Anything that isn't plainly a name becomes "there" (names can come from a public form). */
export function firstName(name) {
  const first = String(name || "").trim().split(/\s+/)[0] || "";
  return /^[\p{L}\p{M}'’.-]{1,30}$/u.test(first) && !/\p{L}\.\p{L}/u.test(first) ? first : "there";
}

const oneLine = (s) => String(s || "").replace(/[\r\n]+/g, " ").trim();
const mailbox = (biz) => `"${oneLine(biz.from_name || biz.name).replace(/["\\<>]/g, "")}" <${biz.from_email}>`;

/** One email of the sequence: { subject, html, text, headers }. */
export function buildEmail(env, biz, ask, step) {
  const copy = copyOf(biz);
  const fill = (s) => s.replace(/\{(first_name|business)\}/g, (_, k) => (k === "business" ? biz.name : firstName(ask.name)));
  const subject = oneLine(fill(copy[`${step}_subject`])).slice(0, 150);
  const body = fill(copy[`${step}_body`]);
  const signoff = biz.signoff || biz.name;
  const go = `${origin(env)}/api/reviews/go?t=${ask.token}`;
  const stop = `${origin(env)}/api/reviews/stop?t=${ask.token}`;
  const paras = (s) => s.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("\n");
  const button = step === "thanks" ? "" : `<p style="margin:24px 0"><a href="${go}" style="display:inline-block;background:#111;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Leave a Google review</a></p>`;
  const why = `You're getting this because you're a customer of ${biz.name}.`;
  return {
    subject,
    html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.55;color:#111;max-width:560px">
${paras(body)}
${button}
${paras(signoff)}
<p style="font-size:12px;line-height:1.5;color:#777;margin:28px 0 0;padding-top:12px;border-top:1px solid #e5e5e5">${escapeHtml(why)} <a href="${stop}" style="color:#555">Don't email me again</a>${biz.address ? `<br>${escapeHtml(biz.name)} · ${escapeHtml(oneLine(biz.address))}` : ""}</p>
</div>`,
    text: `${body}\n\n${step === "thanks" ? "" : `Leave a Google review: ${go}\n\n`}${signoff}\n\n--\n${why} Don't email me again: ${stop}${biz.address ? `\n${biz.name} · ${oneLine(biz.address)}` : ""}`,
    headers: { "List-Unsubscribe": `<${stop}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

export const getBusiness = (db, id) => db.prepare("SELECT * FROM review_businesses WHERE id = ?").bind(id).first();
const isToken = (t) => /^[a-f0-9]{32}$/.test(String(t || ""));
export const businessByToken = async (db, t) => (isToken(t) ? db.prepare("SELECT * FROM review_businesses WHERE token = ?").bind(t).first() : null);
export const askByToken = async (db, t) => (isToken(t) ? db.prepare("SELECT * FROM review_asks WHERE token = ?").bind(t).first() : null);

async function optedOut(db, businessId, email) {
  if (await db.prepare("SELECT 1 FROM review_optouts WHERE business_id = ? AND email = ?").bind(businessId, email).first()) return true;
  if (businessId !== OWN) return false;
  // SWFT's own clients can also turn off every SWFT email on the preferences page.
  const p = await db.prepare("SELECT all_off FROM email_prefs WHERE email = ?").bind(email).first().catch(() => null);
  return !!p?.all_off;
}

/**
 * Start the sequence for one customer and send the first email if it's due now.
 * `ref` names the job, so the same job twice is one ask. Returns { ok, id, sent } or { error, status }.
 * test: sends to the address whatever its history, with minutes between emails instead of days.
 */
export async function startAsk(env, db, biz, { name = "", email, source, ref, now = new Date() }) {
  const test = source === "test";
  const to = String(email || "").trim().toLowerCase();
  if (!isValidEmail(to)) return { error: "Add a real email address.", status: 400 };
  const need = missing(biz);
  if (need.length) return { error: `Not sent. First add ${need.join(" and ")} in Admin > Reviews.`, status: 409 };
  if (!biz.active && !test) return { error: `Review requests are paused for ${biz.name}.`, status: 409 };
  if (!test) {
    const same = await db.prepare("SELECT id FROM review_asks WHERE business_id = ? AND source_ref = ?").bind(biz.id, ref).first();
    if (same) return { ok: true, id: same.id, sent: false, repeat: true };
    if (await optedOut(db, biz.id, to)) return { error: "This person asked not to get these emails.", status: 409 };
    const before = await db.prepare("SELECT 1 FROM review_asks WHERE business_id = ? AND email = ? AND source != 'test' AND created_at > ?")
      .bind(biz.id, to, later(now, -REPEAT_DAYS * 1440)).first();
    if (before) return { error: `This person was already asked in the last ${REPEAT_DAYS / 30} months.`, status: 409 };
    if (source === "link") {
      const today = await db.prepare("SELECT COUNT(*) n FROM review_asks WHERE business_id = ? AND source = 'link' AND created_at > ?").bind(biz.id, later(now, -1440)).first();
      if (today.n >= DAILY_LIMIT) return { error: "That's the limit for one day. Add the rest tomorrow.", status: 429 };
    }
  }
  const id = randomId(12);
  const added = await db.prepare(
    "INSERT OR IGNORE INTO review_asks (id, business_id, name, email, source, source_ref, token, step, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(id, biz.id, oneLine(name).slice(0, 80), to, source, test ? `test:${id}` : ref, randomId(16), biz.thanks_on ? "thanks" : "ask",
    biz.thanks_on ? stamp(now) : later(now, test ? 0 : biz.ask_minutes), stamp(now)).run();
  if (!added.meta?.changes) return { ok: true, id: null, sent: false, repeat: true };
  const first = await db.prepare("SELECT * FROM review_asks WHERE id = ?").bind(id).first();
  const sent = first.due_at <= stamp(now) ? await sendStep(env, db, biz, first, now) : false;
  return { ok: true, id, sent };
}

const stopAsk = (db, id, reason) => db.prepare("UPDATE review_asks SET step = 'stopped', stop_reason = ?, due_at = NULL, locked_until = NULL WHERE id = ? AND step NOT IN ('done', 'stopped')").bind(reason, id).run();
export { stopAsk };

/** Send the row's next email and move it on. Claims the row first, so two runs can't both send it. */
async function sendStep(env, db, biz, ask, now) {
  const claim = await db.prepare("UPDATE review_asks SET locked_until = ? WHERE id = ? AND step = ? AND due_at = ? AND (locked_until IS NULL OR locked_until < ?)")
    .bind(later(now, 5), ask.id, ask.step, ask.due_at, stamp(now)).run();
  if (!claim.meta?.changes) return false;
  const test = ask.source === "test";
  if (ask.due_at < later(now, -EXPIRE_DAYS * 1440)) { await stopAsk(db, ask.id, "too late"); return false; }
  if (!test && (await optedOut(db, biz.id, ask.email))) { await stopAsk(db, ask.id, "opted out"); return false; }

  const mail = buildEmail(env, biz, ask, ask.step);
  const ok = await sendResendEmail(env, {
    from: mailbox(biz), to: ask.email, replyTo: biz.reply_to,
    idempotencyKey: `review/${ask.id}/${ask.step}/${(await sha256Hex(mail.html)).slice(0, 16)}`, ...mail,
  });
  if (!ok) {
    const tries = ask.tries + 1;
    if (tries >= MAX_TRIES) await stopAsk(db, ask.id, "email failed");
    else await db.prepare("UPDATE review_asks SET tries = ?, due_at = ?, locked_until = NULL WHERE id = ? AND step = ?").bind(tries, later(now, 5 * tries * tries), ask.id, ask.step).run();
    return false;
  }
  const next = ask.step === "thanks" ? ["ask", later(now, test ? TEST_MINUTES : biz.ask_minutes)]
    : ask.step === "ask" && biz.remind_days > 0 ? ["remind", later(now, test ? TEST_MINUTES : biz.remind_days * 1440)]
    : ["done", null];
  const col = { thanks: "thanked_at", ask: "asked_at", remind: "reminded_at" }[ask.step];
  // `step = ?` keeps an opt-out or a stop that arrived while the email was going out.
  await db.prepare(`UPDATE review_asks SET ${col} = ?, step = ?, due_at = ?, tries = 0, locked_until = NULL WHERE id = ? AND step = ?`)
    .bind(stamp(now), next[0], next[1], ask.id, ask.step).run();
  return true;
}

/** Send everything that has come due. Safe to call at any time, by anyone, as often as they like. */
export async function runDue(env, db, now = new Date(), limit = 40) {
  if (!env.RESEND_API_KEY) return { sent: 0, due: 0 };
  const { results } = await db.prepare(
    `SELECT a.* FROM review_asks a JOIN review_businesses b ON b.id = a.business_id
     WHERE a.step IN ('thanks', 'ask', 'remind') AND a.due_at <= ? AND (a.locked_until IS NULL OR a.locked_until < ?) AND (b.active = 1 OR a.source = 'test')
     ORDER BY a.due_at LIMIT ?`
  ).bind(stamp(now), stamp(now), limit).all();
  const businesses = new Map();
  let sent = 0;
  for (const ask of results) {
    if (!businesses.has(ask.business_id)) businesses.set(ask.business_id, await getBusiness(db, ask.business_id));
    const biz = businesses.get(ask.business_id);
    if (missing(biz).length) continue;
    if (await sendStep(env, db, biz, ask, now)) sent++;
  }
  return { sent, due: results.length };
}

/** They pressed the review button: note it, and don't send the follow-up. Returns the Google link. */
export async function openReview(db, ask) {
  const biz = await getBusiness(db, ask.business_id);
  await db.prepare("UPDATE review_asks SET opened_at = COALESCE(opened_at, datetime('now')), step = CASE WHEN step = 'remind' THEN 'done' ELSE step END, due_at = CASE WHEN step = 'remind' THEN NULL ELSE due_at END WHERE id = ?").bind(ask.id).run();
  return cleanReviewUrl(biz?.review_url);
}

export async function optOut(db, ask) {
  await db.prepare("INSERT OR IGNORE INTO review_optouts (business_id, email) VALUES (?, ?)").bind(ask.business_id, ask.email).run();
  await db.prepare("UPDATE review_asks SET step = 'stopped', stop_reason = 'opted out', due_at = NULL WHERE business_id = ? AND email = ? AND step NOT IN ('done', 'stopped')").bind(ask.business_id, ask.email).run();
}

/** A project's final payment is in: start SWFT's own sequence for that client. Demo projects run as tests. */
export async function projectPaid(env, db, projectId, { name, source }) {
  const p = await db.prepare("SELECT p.id, p.is_demo, u.email FROM projects p JOIN users u ON u.id = p.user_id WHERE p.id = ?").bind(projectId).first();
  if (!p) return { error: "Project not found.", status: 404 };
  const biz = await getBusiness(db, OWN);
  if (!biz) return { error: "Reviews aren't set up yet.", status: 503 };
  return startAsk(env, db, biz, { name, email: p.email, source: p.is_demo ? "test" : source, ref: `project:${p.id}` });
}

/** Counts and recent customers, for the admin and the business's own page. */
export async function askList(db, businessId, limit = 50) {
  const rows = (await db.prepare("SELECT * FROM review_asks WHERE business_id = ? ORDER BY created_at DESC, id LIMIT ?").bind(businessId, limit).all()).results;
  const c = await db.prepare("SELECT COUNT(asked_at) asked, COUNT(opened_at) opened FROM review_asks WHERE business_id = ? AND source != 'test'").bind(businessId).first();
  return {
    asked: c.asked, opened: c.opened,
    asks: rows.map((r) => ({ id: r.id, name: r.name || "", email: r.email, source: r.source, step: r.step, dueAt: r.due_at, reason: r.stop_reason, thankedAt: r.thanked_at, askedAt: r.asked_at, remindedAt: r.reminded_at, openedAt: r.opened_at, createdAt: r.created_at })),
  };
}
