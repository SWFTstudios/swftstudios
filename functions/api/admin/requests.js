/**
 * /api/admin/requests: client change requests (admin only; writes need same-origin).
 *   GET                         { requests, sites, slack: is a channel connected }
 *   GET  ?file=<id>             one attached file or proof picture
 *   POST multipart              add a proof picture: id, kind = before | after, file
 *   POST { action, ... }
 *     link { websiteId, fresh? }     the website's private client link (fresh = replace it)
 *     save { id, summary }           the words that go to the client
 *     status { id, status }          anything except "sent"
 *     remove_file { id }             a proof picture
 *     send { id, summary }           email the client their update (once, after it is published)
 *     slack { webhook }              connect a channel (posts a hello first, saved only if Slack takes it); empty = disconnect
 */
import { requireAdmin } from "../../_lib/admin-auth.js";
import { json, str } from "../../_lib/portal-auth.js";
import { cleanName } from "../../_lib/files.js";
import { adminList, isPicture, MAX_FILE_MB, requestLink, saveRequestFile, sendUpdate, STATUSES } from "../../_lib/change-requests.js";
import { cleanWebhook, getWebhook, postSlack, saveWebhook } from "../../_lib/slack.js";

const noStore = { "Cache-Control": "no-store" };
const fail = (error, status = 400) => json({ ok: false, error }, status, noStore);

export async function onRequestGet(context) {
  const gate = await requireAdmin(context);
  if (gate.response) return gate.response;
  const { env } = context, db = gate.db;
  try {
    const file = str(new URL(context.request.url).searchParams.get("file"), 64);
    if (file) {
      const f = await db.prepare("SELECT * FROM change_request_files WHERE id = ?").bind(file).first();
      const obj = f && env.FILES ? await env.FILES.get(f.r2_key) : null;
      if (!obj) return new Response("Not found", { status: 404 });
      const pic = isPicture(f.mime);
      return new Response(obj.body, { headers: {
        "Content-Type": pic ? f.mime : "application/octet-stream",
        "Content-Disposition": `${pic ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(cleanName(f.name))}`,
        "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
      } });
    }
    const sites = (await db.prepare("SELECT id, name FROM websites WHERE status = 'shown' ORDER BY sort, name COLLATE NOCASE").all()).results;
    return json({ ok: true, requests: await adminList(db), sites, slack: !!(await getWebhook(db)) }, 200, noStore);
  } catch (err) {
    console.error("admin requests failed", err);
    return fail("Could not load requests. Has migration 0013 been applied?", 500);
  }
}

export async function onRequestPost(context) {
  const gate = await requireAdmin(context, { write: true });
  if (gate.response) return gate.response;
  const { request, env } = context, db = gate.db;
  try {
    if ((request.headers.get("Content-Type") || "").startsWith("multipart/form-data")) {
      const form = await request.formData();
      const id = str(form.get("id"), 64), kind = str(form.get("kind"), 10), file = form.get("file");
      if (!["before", "after"].includes(kind)) return fail("Choose before or after.");
      if (!file || typeof file === "string" || !file.size || !isPicture(file.type)) return fail("Choose a PNG, JPG, WebP or GIF picture.");
      if (file.size > MAX_FILE_MB * 1024 * 1024) return fail(`Pictures can be up to ${MAX_FILE_MB} MB.`);
      if (!env.FILES) return fail("File storage is not set up yet.", 503);
      if (!(await db.prepare("SELECT 1 FROM change_requests WHERE id = ?").bind(id).first())) return fail("Request not found.", 404);
      await saveRequestFile(env, { requestId: id, kind, file });
      return json({ ok: true });
    }
    let body;
    try { body = await request.json(); } catch { body = null; }
    if (!body || typeof body !== "object") return fail("Invalid JSON");
    const id = str(body.id, 64);
    const saveSummary = () => db.prepare("UPDATE change_requests SET summary = ?, updated_at = datetime('now') WHERE id = ? AND status != 'sent'").bind(str(body.summary, 4000), id).run();
    switch (body.action) {
      case "link": {
        const site = str(body.websiteId, 64);
        if (!(await db.prepare("SELECT 1 FROM websites WHERE id = ?").bind(site).first())) return fail("Website not found.", 404);
        return json({ ok: true, link: await requestLink(env, db, site, { fresh: body.fresh === true }) }, 200, noStore);
      }
      case "save": {
        const r = await saveSummary();
        return r.meta?.changes ? json({ ok: true }) : fail("This update was already sent.", 409);
      }
      case "status": {
        if (!STATUSES.includes(body.status) || body.status === "sent") return fail("Unknown status.");
        const r = await db.prepare("UPDATE change_requests SET status = ?, updated_at = datetime('now') WHERE id = ? AND status != 'sent'").bind(body.status, id).run();
        return r.meta?.changes ? json({ ok: true }) : fail("This request is already finished.", 409);
      }
      case "remove_file": {
        const f = await db.prepare("SELECT r2_key FROM change_request_files WHERE id = ? AND kind != 'client'").bind(id).first();
        if (!f) return fail("Picture not found.", 404);
        await env.FILES.delete(f.r2_key);
        await db.prepare("DELETE FROM change_request_files WHERE id = ?").bind(id).run();
        return json({ ok: true });
      }
      case "send": {
        if (body.summary != null) await saveSummary();
        const r = await sendUpdate(env, db, id);
        return r.ok ? json({ ok: true }) : fail(r.error, r.status);
      }
      case "slack": {
        const before = await getWebhook(db);
        if (!str(body.webhook, 300)) { await saveWebhook(db, null); return json({ ok: true, slack: false }); }
        const hook = cleanWebhook(str(body.webhook, 300));
        if (!hook) return fail("That isn't a Slack webhook link. It starts with https://hooks.slack.com/services/");
        await saveWebhook(db, hook);
        if (await postSlack(db, { title: "Client requests will show up here", body: "SWFT Studios is connected to this channel." })) return json({ ok: true, slack: true });
        await saveWebhook(db, before);
        return fail("Slack didn't accept that link. Copy it again from Slack and try once more.", 502);
      }
    }
    return fail("Unknown action.");
  } catch (err) {
    console.error("admin requests write failed", err);
    return fail("Could not save.", 500);
  }
}
