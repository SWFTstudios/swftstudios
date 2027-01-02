/**
 * GET /api/portal/health: the signed-in client's own website health, or null.
 * Null until an admin turns it on for that website (Admin > Site health), so nothing shows by accident.
 */
import { json } from "../../_lib/portal-auth.js";
import { getLatestProjectForUser, getSessionUser, requireDb } from "../../_lib/portal-db.js";
import { clientReport, latestReport, siteHistory } from "../../_lib/site-health.js";

const noStore = { "Cache-Control": "no-store" };

export async function onRequestGet({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, error: "Portal storage is not configured." }, 503, noStore);
  try {
    const user = await getSessionUser(db, request);
    if (!user) return json({ ok: false, error: "Not signed in.", code: "unauthorized" }, 401, noStore);
    const project = await getLatestProjectForUser(db, user.id);
    const site = project && (await db.prepare("SELECT w.id, w.name FROM websites w JOIN site_health_shared s ON s.website_id = w.id WHERE w.project_id = ?").bind(project.id).first());
    const report = site && (await latestReport(db, site.id));
    if (!report) return json({ ok: true, client: null }, 200, noStore);
    return json({ ok: true, site: { name: site.name }, client: clientReport(report), history: await siteHistory(db, site.id) }, 200, noStore);
  } catch (err) {
    if (/no such table/i.test(String(err && err.message))) return json({ ok: true, client: null }, 200, noStore);
    console.error("portal health failed", err);
    return json({ ok: false, error: "Couldn't load your website's health." }, 500, noStore);
  }
}
