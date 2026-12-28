/**
 * /api/admin/websites: every SWFT Studios website (admin only).
 *   GET                                   the list
 *   GET  ?check=<id>                      { status, frameable }: does it answer, and can it be previewed in a frame
 *   POST { action: "add", name, url, platform }
 *   POST { action: "status", id, status }   shown | review | hidden
 * Opening an editor goes through /api/portal/site-editor?project=<id>.
 */
import { requireAdmin } from "../../_lib/admin-auth.js";
import { json, str } from "../../_lib/portal-auth.js";
import { addWebsite, checkWebsite, cleanUrl, listWebsites, PLATFORMS, STATUSES } from "../../_lib/websites.js";

const noStore = { "Cache-Control": "no-store" };

function failed(err) {
  console.error("admin websites failed", String((err && err.message) || err).slice(0, 200));
  return json({ ok: false, error: "Could not load websites. Has migration 0012 been applied?" }, 500);
}

export async function onRequestGet(context) {
  const gate = await requireAdmin(context);
  if (gate.response) return gate.response;
  const check = str(new URL(context.request.url).searchParams.get("check"), 64);
  try {
    if (!check) return json({ ok: true, sites: await listWebsites(context.env, gate.db) }, 200, noStore);
    const row = await gate.db.prepare("SELECT url FROM websites WHERE id = ?").bind(check).first();
    if (!row) return json({ ok: false, error: "Website not found." }, 404);
    return json({ ok: true, ...(await checkWebsite(row.url)) }, 200, noStore);
  } catch (err) {
    return failed(err);
  }
}

export async function onRequestPost(context) {
  const gate = await requireAdmin(context, { write: true });
  if (gate.response) return gate.response;
  let body;
  try { body = await context.request.json(); } catch { body = null; }
  if (!body || typeof body !== "object") return json({ ok: false, error: "Invalid JSON" }, 400);
  try {
    if (body.action === "add") {
      const name = str(body.name, 120), url = cleanUrl(str(body.url, 300));
      if (!name) return json({ ok: false, error: "Give the website a name." }, 400);
      if (!url) return json({ ok: false, error: "That address doesn't look right. Use something like example.com." }, 400);
      if (!PLATFORMS.includes(body.platform)) return json({ ok: false, error: "Choose where the site runs." }, 400);
      return json({ ok: true, id: await addWebsite(gate.db, { name, url, platform: body.platform }) });
    }
    if (body.action === "status") {
      if (!STATUSES.includes(body.status)) return json({ ok: false, error: "Unknown status." }, 400);
      const r = await gate.db.prepare("UPDATE websites SET status = ?, updated_at = datetime('now') WHERE id = ?").bind(body.status, str(body.id, 64)).run();
      if (!r.meta || !r.meta.changes) return json({ ok: false, error: "Website not found." }, 404);
      return json({ ok: true });
    }
  } catch (err) {
    return failed(err);
  }
  return json({ ok: false, error: "Unknown action." }, 400);
}
