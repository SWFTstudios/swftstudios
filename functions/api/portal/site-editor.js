/**
 * The website editor for the signed-in client's own site (functions/_lib/site-editor.js).
 *
 * GET  /api/portal/site-editor    { site: { host } } or { site: null } when they have no editor
 * POST /api/portal/site-editor    { url } a one-time link that opens the editor
 *   ?photos=1 adds photos: [{ src, name, group, at }]
 *   ?view=1 on POST returns a link that shows the site in a frame here instead of opening the editor
 * Admins add ?project=<id> to open a client's editor from the dashboard preview,
 * or ?host=<site> when they come from that site's /edit address.
 */
import { isAdminEmail, sameOrigin } from "../../_lib/admin-auth.js";
import { json, str } from "../../_lib/portal-auth.js";
import { getSessionUser, requireDb } from "../../_lib/portal-db.js";
import { createEditorLink, editorSiteFor, sitePhotos } from "../../_lib/site-editor.js";

async function handle(context, write) {
  const { request, env } = context;
  const db = requireDb(env);
  if (!db) return json({ ok: false, error: "Portal storage is not configured." }, 503);
  if (write && !sameOrigin(request)) return json({ ok: false, error: "Bad origin." }, 403);
  try {
    const user = await getSessionUser(db, request);
    if (!user) return json({ ok: false, error: "Not signed in.", code: "unauthorized" }, 401);
    const query = new URL(request.url).searchParams;
    const site = await editorSiteFor(env, db, user, {
      admin: isAdminEmail(env, user.email),
      projectId: str(query.get("project"), 64),
      host: str(query.get("host"), 253).toLowerCase(),
    });
    const headers = { "Cache-Control": "no-store" };
    if (!write) {
      const photos = site && query.has("photos") ? { photos: await sitePhotos(env, site) } : {};
      return json({ ok: true, site: site ? { host: site.host } : null, ...photos }, 200, headers);
    }
    if (!site) return json({ ok: false, error: "Your site doesn't have the editor yet." }, 404);
    return json({ ok: true, url: await createEditorLink(env, site, user.email, query.has("view") ? "view" : "enter") }, 200, headers);
  } catch (err) {
    console.error("site editor failed", err);
    return json({ ok: false, error: "Couldn't open the editor. Please try again." }, 500);
  }
}

export const onRequestGet = (context) => handle(context, false);
export const onRequestPost = (context) => handle(context, true);

export function onRequestOptions() {
  return new Response(null, { status: 204 });
}
