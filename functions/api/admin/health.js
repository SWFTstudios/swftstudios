/**
 * /api/admin/health: site health for every website (admin only). See docs/SITE_HEALTH.md
 *   GET                            every shown website with its latest score
 *   GET  ?site=<id> | ?project=<id>  one website: full report, history, and the client's version
 *   POST { action: "check", id }   check it now and save the result
 *   POST { action: "try", url }    check any address, such as a prospect's. Nothing is saved
 *   POST { action: "share", id, on }  let that website's client see their report (off for everyone to start)
 */
import { requireAdmin } from "../../_lib/admin-auth.js";
import { json, str } from "../../_lib/portal-auth.js";
import { checkSite, clientReport, latestReport, latestReports, saveReport, setShared, sharedSites, siteHistory, topFixes } from "../../_lib/site-health.js";
import { cleanUrl } from "../../_lib/websites.js";

const noStore = { "Cache-Control": "no-store" };
const noTable = (err) => /no such table: site_health/i.test(String(err && err.message));
const both = (r) => ({ report: { ...r, fixes: topFixes(r) }, client: clientReport(r) });
/** Before migration 0016 (a preview, say) checks still work, they just aren't kept. */
const orEmpty = (empty) => (err) => { if (noTable(err)) return empty; throw err; };

function failed(err) {
  console.error("admin health failed", String((err && err.message) || err).slice(0, 200));
  return json({ ok: false, error: "Site health didn't load. Please try again." }, 500, noStore);
}

export async function onRequestGet(context) {
  const gate = await requireAdmin(context);
  if (gate.response) return gate.response;
  const db = gate.db, q = new URL(context.request.url).searchParams, id = str(q.get("site"), 64), project = str(q.get("project"), 64);
  try {
    if (id || project) {
      const site = await db.prepare(`SELECT id, name, url FROM websites WHERE ${id ? "id" : "project_id"} = ?`).bind(id || project).first();
      if (!site) return json({ ok: false, error: "Website not found." }, 404, noStore);
      const [r, history, shared] = await Promise.all([latestReport(db, site.id).catch(orEmpty(null)), siteHistory(db, site.id).catch(orEmpty([])), sharedSites(db).catch(orEmpty([]))]);
      return json({ ok: true, site, shared: shared.includes(site.id), history, ...(r ? both(r) : { report: null, client: null }) }, 200, noStore);
    }
    const { results } = await db.prepare("SELECT id, name, url, project_id FROM websites WHERE status = 'shown' ORDER BY sort, name COLLATE NOCASE").all();
    let saves = true;
    const reports = await latestReports(db).catch((e) => { saves = false; return orEmpty({})(e); });
    const shared = await sharedSites(db).catch(orEmpty([]));
    const sites = (results || []).map((s) => {
      const r = reports[s.id];
      return { id: s.id, name: s.name, url: s.url, hasClient: !!s.project_id, shared: shared.includes(s.id), report: r ? { score: r.score, down: !!r.down, checkedAt: r.checkedAt, top: topFixes(r, 1)[0]?.say || "" } : null };
    });
    return json({ ok: true, sites, saves, googleSpeed: !!context.env.PAGESPEED_API_KEY }, 200, noStore);
  } catch (err) {
    return failed(err);
  }
}

export async function onRequestPost(context) {
  const gate = await requireAdmin(context, { write: true });
  if (gate.response) return gate.response;
  const db = gate.db, env = context.env;
  let b;
  try { b = await context.request.json(); } catch { b = null; }
  if (!b || typeof b !== "object") return json({ ok: false, error: "Invalid JSON" }, 400);
  const options = { pageSpeedKey: env.PAGESPEED_API_KEY || "" };
  try {
    if (b.action === "try") {
      const url = cleanUrl(str(b.url, 300));
      if (!url) return json({ ok: false, error: "That address doesn't look right. Use something like example.com." }, 400);
      return json({ ok: true, saved: false, ...both(await checkSite(url, options)) }, 200, noStore);
    }
    const site = await db.prepare("SELECT id, url FROM websites WHERE id = ?").bind(str(b.id, 64)).first();
    if (!site) return json({ ok: false, error: "Website not found." }, 404);
    if (b.action === "check") {
      const fresh = await checkSite(site.url, options);
      const kept = await saveReport(db, site.id, fresh).catch(orEmpty(null));
      return json({ ok: true, saved: !!kept, ...both(kept || fresh) }, 200, noStore);
    }
    if (b.action === "share") {
      await setShared(db, site.id, b.on === true);
      return json({ ok: true, shared: b.on === true }, 200, noStore);
    }
  } catch (err) {
    return failed(err);
  }
  return json({ ok: false, error: "Unknown action." }, 400);
}
