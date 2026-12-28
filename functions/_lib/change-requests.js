/**
 * Client change requests (migration 0013). How it works: docs/CHANGE_REQUESTS.md
 * A client's words are only ever shown or stored. Nothing here acts on them.
 */
import { randomId, sha256Hex, str } from "./portal-auth.js";
import { checkUpload, cleanName } from "./files.js";
import { origin, sendPersonEmail } from "./email-prefs.js";
import { escapeHtml, LEAD_INBOX, sendLeadEmails } from "./resend.js";
import { postSlack } from "./slack.js";

export const MAX_FILES = 5;
export const MAX_FILE_MB = 10;
export const DAILY_LIMIT = 30; // per website
export const STATUSES = ["new", "working", "ready", "published", "sent", "closed"];
/** What the client sees for each status. */
export const CLIENT_STATUS = { new: "Received", working: "Working on it", ready: "Final check", published: "Live", sent: "Done", closed: "Closed" };
const PICTURE = /^image\/(png|jpeg|webp|gif)$/;

export function linkUrl(env, token) {
  // After the #, so the private part never reaches server logs or analytics.
  return `${origin(env)}/portal/request.html#c=${token}`;
}

/** The website's private link, made the first time it's asked for. `fresh` replaces it (the old one stops working). */
export async function requestLink(env, db, websiteId, { fresh = false } = {}) {
  if (fresh) await db.prepare("DELETE FROM request_links WHERE website_id = ?").bind(websiteId).run();
  await db.prepare("INSERT OR IGNORE INTO request_links (website_id, token) VALUES (?, ?)").bind(websiteId, randomId(16)).run();
  const row = await db.prepare("SELECT token FROM request_links WHERE website_id = ?").bind(websiteId).first();
  return linkUrl(env, row.token);
}

export async function siteForToken(db, token) {
  if (!/^[a-f0-9]{32}$/.test(String(token || ""))) return null;
  return db.prepare("SELECT w.id, w.name, w.url FROM request_links l JOIN websites w ON w.id = l.website_id WHERE l.token = ?").bind(token).first();
}

export async function clientList(db, websiteId) {
  const { results } = await db.prepare(
    "SELECT body, status, created_at FROM change_requests WHERE website_id = ? ORDER BY datetime(created_at) DESC, id LIMIT 20"
  ).bind(websiteId).all();
  return results.map((r) => ({ text: r.body.slice(0, 160), status: r.status, label: CLIENT_STATUS[r.status], createdAt: r.created_at }));
}

/** Save a request and tell Elombe. Returns { ok } or { error, status }. */
export async function createRequest(context, site, { name, email, page, body, submissionId, files }) {
  const { env } = context;
  const db = env.DB;
  if (files.length > MAX_FILES) return { error: `Attach up to ${MAX_FILES} files at a time.`, status: 400 };
  for (const f of files) {
    const bad = checkUpload(f) || (f.size > MAX_FILE_MB * 1024 * 1024 ? `Files can be up to ${MAX_FILE_MB} MB each.` : null);
    if (bad) return { error: `${cleanName(f.name)}: ${bad}`, status: 400 };
  }
  // The same submission sent twice (double tap, bad signal) is one request.
  const id = (await sha256Hex(`${site.id}/${submissionId}`)).slice(0, 24);
  if (await db.prepare("SELECT 1 FROM change_requests WHERE id = ?").bind(id).first()) return { ok: true, id };
  const today = await db.prepare("SELECT COUNT(*) n FROM change_requests WHERE website_id = ? AND created_at > datetime('now', '-1 day')").bind(site.id).first();
  if (today.n >= DAILY_LIMIT) return { error: `That's a lot of requests for one day. Please email ${LEAD_INBOX} with the rest.`, status: 429 };

  // Files first and the request last, so a request never shows up with files missing.
  for (let i = 0; i < files.length; i++) await saveRequestFile(env, { requestId: id, kind: "client", file: files[i], index: i });
  const added = await db.prepare("INSERT OR IGNORE INTO change_requests (id, website_id, name, email, page, body) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, site.id, name, email, page || null, body).run();
  if (!added.meta?.changes) return { ok: true, id };

  const admin = `${origin(env)}/admin/#requests/${id}`;
  const tell = Promise.all([
    postSlack(db, { title: `New change request: ${site.name}`, body: `${name}: ${body}${files.length ? `\n\n${files.length} file${files.length === 1 ? "" : "s"} attached` : ""}`, url: admin, button: "Open the request" }),
    sendLeadEmails(env, {
      kind: "change-request",
      visitorEmail: email,
      visitorName: name,
      backupStored: true,
      idempotencyBase: `change-request/${id}`,
      teamSubject: `Change request: ${site.name}`.replace(/\s+/g, " ").slice(0, 150),
      teamHtml: `<p><strong>${escapeHtml(name)}</strong> (${escapeHtml(email)}) asked for a change on ${escapeHtml(site.name)}:</p>
<p style="white-space:pre-wrap;font-size:16px;">${escapeHtml(body)}</p>
${page ? `<p>Page: ${escapeHtml(page)}</p>` : ""}${files.length ? `<p>${files.length} file${files.length === 1 ? "" : "s"} attached.</p>` : ""}
<p><a href="${admin}">Open the request</a></p>`,
      confirmSubject: "We got your change request",
      confirmHtml: `<p>Hi ${escapeHtml(name)},</p>
<p>We got your request for ${escapeHtml(site.name)}:</p>
<p style="white-space:pre-wrap;border-left:3px solid #ddd;padding-left:12px;">${escapeHtml(body)}</p>
<p>We'll email you when it's live, with a picture of the change.</p>
${BRAND}`,
    }),
  ]).catch((err) => console.error("change request alerts failed", err));
  if (typeof context.waitUntil === "function") context.waitUntil(tell);
  else await tell;
  return { ok: true, id };
}

export async function saveRequestFile(env, { requestId, kind, file, index }) {
  const id = index == null ? randomId(16) : (await sha256Hex(`${requestId}/${kind}/${index}`)).slice(0, 32);
  const key = `requests/${requestId}/${id}`;
  const mime = String(file.type || "application/octet-stream").slice(0, 100);
  await env.FILES.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: mime } });
  await env.DB.prepare("INSERT OR REPLACE INTO change_request_files (id, request_id, kind, name, mime, size, r2_key) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, requestId, kind, cleanName(file.name), mime, file.size, key).run();
  return id;
}

export function isPicture(mime) { return PICTURE.test(String(mime || "")); }

/** Everything the owner sees. */
export async function adminList(db) {
  const { results } = await db.prepare(
    `SELECT r.*, w.name AS site, w.url AS site_url FROM change_requests r LEFT JOIN websites w ON w.id = r.website_id
     ORDER BY CASE WHEN r.status IN ('sent', 'closed') THEN 1 ELSE 0 END, datetime(r.created_at) DESC, r.id LIMIT 200`
  ).all();
  const files = (await db.prepare("SELECT id, request_id, kind, name, mime, size FROM change_request_files ORDER BY datetime(created_at), id").all()).results;
  return results.map((r) => ({
    id: r.id, site: r.site || r.website_id, siteUrl: r.site_url || null, name: r.name, email: r.email, page: r.page, body: r.body,
    status: r.status, summary: r.summary || "", previewUrl: https(r.preview_url), threadUrl: https(r.thread_url),
    createdAt: r.created_at, sentAt: r.sent_at,
    files: files.filter((f) => f.request_id === r.id).map((f) => ({ id: f.id, kind: f.kind, name: f.name, size: f.size, picture: isPicture(f.mime) })),
  }));
}
function https(u) { return /^https:\/\//.test(String(u || "")) ? u : null; }

/** The logo in emails: fonts can't load there, so "studios" is italic, in the brand orange. */
const BRAND = `<p style="margin:0 0 20px;font-family:Arial,sans-serif;font-size:22px;font-weight:bold;letter-spacing:-0.5px;color:#111">SWFT <span style="color:#ff5a36;font-style:italic">studios</span></p>`;

/** The "your change is live" email: what they asked, what changed, before and after. */
export function updateEmail(env, r, files) {
  const pic = (kind, label) => files.filter((f) => f.kind === kind && isPicture(f.mime)).map((f) =>
    `<p style="margin:16px 0 6px;color:#666;font-size:13px">${label}</p><img src="${origin(env)}/api/portal/proof?id=${f.id}" alt="${label}" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:1px solid #e5e5e5;border-radius:10px">`).join("");
  const live = https(r.site_url);
  return {
    subject: `Your change is live on ${r.site}`.replace(/\s+/g, " ").slice(0, 150),
    html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.55;color:#111;max-width:560px">
${BRAND}
<p>Hi ${escapeHtml(r.name)},</p>
<p style="white-space:pre-wrap">${escapeHtml(r.summary)}</p>
${pic("before", "Before")}${pic("after", "After")}
${live ? `<p style="margin-top:20px"><a href="${escapeHtml(live)}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">See it live</a></p>` : ""}
<p style="margin:20px 0 6px;color:#666;font-size:13px">You asked for</p>
<p style="white-space:pre-wrap;border-left:3px solid #ddd;padding-left:12px;margin:0;color:#444">${escapeHtml(r.body)}</p>
<p style="color:#666;font-size:14px">Something not right? Just reply to this email.</p>
</div>`,
    text: `Hi ${r.name},\n\n${r.summary}\n\n${live ? `See it live: ${live}\n\n` : ""}You asked for:\n${r.body}\n\nSomething not right? Just reply to this email.`,
  };
}

/** Send the client their update. Only from "published", and only once. Returns { ok } or { error, status }. */
export async function sendUpdate(env, db, id) {
  const r = await db.prepare("SELECT r.*, COALESCE(w.name, 'your website') AS site, w.url AS site_url FROM change_requests r LEFT JOIN websites w ON w.id = r.website_id WHERE r.id = ?").bind(id).first();
  if (!r) return { error: "Request not found.", status: 404 };
  if (r.status === "sent") return { error: "This update was already sent.", status: 409 };
  if (r.status !== "published") return { error: "Publish the change first, then send the update.", status: 409 };
  if (!str(r.summary)) return { error: "Write what changed first.", status: 400 };
  const claim = await db.prepare("UPDATE change_requests SET status = 'sent', sent_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND status = 'published'").bind(id).run();
  if (!claim.meta?.changes) return { error: "This update was already sent.", status: 409 };
  const files = (await db.prepare("SELECT id, kind, mime FROM change_request_files WHERE request_id = ? ORDER BY datetime(created_at), id").bind(id).all()).results;
  const mail = updateEmail(env, r, files);
  const res = await sendPersonEmail(env, {
    to: r.email, category: "replies", essential: true, // the answer to something they asked for
    replyTo: LEAD_INBOX, idempotencyKey: `change-request/${id}/${(await sha256Hex(mail.html)).slice(0, 16)}`, ...mail,
  });
  if (res.sent) return { ok: true };
  await db.prepare("UPDATE change_requests SET status = 'published', sent_at = NULL WHERE id = ?").bind(id).run();
  return { error: "The email didn't send. Nothing went to the client. Please try again.", status: 503 };
}
