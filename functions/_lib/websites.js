/** The websites SWFT Studios looks after (table websites, migration 0012), for the admin Websites tab. */
import { EDITOR_SITES } from "./site-editor.js";
import { randomId, str } from "./portal-auth.js";

export const PLATFORMS = ["cloudflare", "webflow", "shopify", "other"];
export const STATUSES = ["shown", "review", "hidden"];

/** A public https address without query or trailing slash, or null. */
export function cleanUrl(input) {
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(input) ? input : "https://" + input); } catch { return null; }
  const host = u.hostname;
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return null;
  // Real domain names only: no IP addresses, no localhost, no internal names.
  if (!/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(host) || /\.(local|internal|localhost)$/.test(host)) return null;
  return `https://${host}${u.pathname.replace(/\/+$/, "")}`;
}

export function toSite(env, r) {
  const editor = r.project_id && Object.hasOwn(EDITOR_SITES, r.project_id) ? EDITOR_SITES[r.project_id] : null;
  return {
    id: r.id, name: r.name, url: r.url, platform: r.platform, status: r.status,
    projectId: r.project_id || null, webflow: r.webflow || null, repo: r.repo || null, thumb: r.thumb || null,
    editable: !!(editor && env[editor.binding]),
  };
}

export async function listWebsites(env, db) {
  const { results } = await db.prepare("SELECT * FROM websites ORDER BY sort, name COLLATE NOCASE").all();
  return (results || []).map((r) => toSite(env, r));
}

/** Adds a site. Adding one that was hidden or waiting for review brings it back. Returns its id. */
export async function addWebsite(db, { name, url, platform }) {
  const row = await db
    .prepare(`INSERT INTO websites (id, name, url, platform) VALUES (?, ?, ?, ?)
      ON CONFLICT(url) DO UPDATE SET name = excluded.name, platform = excluded.platform, status = 'shown', updated_at = datetime('now')
      RETURNING id`)
    .bind(randomId(8), str(name, 120), url, platform)
    .first();
  return row.id;
}

/** Whether a browser will let swftstudios.com show this response in a frame. */
export function canFrame(headers) {
  if (headers.get("x-frame-options")) return false;
  const m = /(?:^|[;,])\s*frame-ancestors\s+([^;,]+)/i.exec(headers.get("content-security-policy") || "");
  if (!m) return true;
  return m[1].trim().split(/\s+/).some((s) => s === "*" || s === "https:" || /^(https:\/\/)?(www\.|\*\.)swftstudios\.com$/i.test(s));
}

/** { status, frameable }: status 0 and frameable null when the site didn't answer us. */
export async function checkWebsite(url, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(url, { redirect: "follow", signal: AbortSignal.timeout(8000), headers: { Accept: "text/html" } });
    res.body?.cancel?.().catch(() => {});
    return { status: res.status, frameable: canFrame(res.headers) };
  } catch {
    return { status: 0, frameable: null };
  }
}
