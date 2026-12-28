/**
 * /api/portal/requests: change requests from clients. No password needed: each website has a private
 * link (/portal/request.html#c=<token>) and the page sends its token as X-Request-Link.
 *   GET  with a token      { site, requests } for that website
 *   GET  with a session    { link } to the signed-in client's own website, or null
 *   POST with a token      multipart: name, email, page?, body, submissionId, file (up to 5)
 */
import { sameOrigin } from "../../_lib/admin-auth.js";
import { isValidEmail, json, str } from "../../_lib/portal-auth.js";
import { getLatestProjectForUser, getSessionUser, requireDb } from "../../_lib/portal-db.js";
import { clientList, createRequest, MAX_FILE_MB, MAX_FILES, requestLink, siteForToken } from "../../_lib/change-requests.js";
import { LEAD_INBOX } from "../../_lib/resend.js";

const noStore = { "Cache-Control": "no-store" };
const OFFLINE = `Requests aren't available right now. Please email ${LEAD_INBOX}.`;

export async function onRequestGet({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, error: OFFLINE }, 503);
  try {
    const token = request.headers.get("X-Request-Link");
    if (token) {
      const site = await siteForToken(db, token);
      if (!site) return json({ ok: false, error: "This link doesn't work anymore. Ask SWFT Studios for a new one." }, 404, noStore);
      return json({ ok: true, site: { name: site.name, url: site.url }, requests: await clientList(db, site.id), maxFiles: MAX_FILES, maxMb: MAX_FILE_MB }, 200, noStore);
    }
    const user = await getSessionUser(db, request);
    if (!user) return json({ ok: false, error: "Not signed in.", code: "unauthorized" }, 401, noStore);
    const project = await getLatestProjectForUser(db, user.id);
    const site = project && (await db.prepare("SELECT id FROM websites WHERE project_id = ?").bind(project.id).first());
    return json({ ok: true, link: site ? await requestLink(env, db, site.id) : null }, 200, noStore);
  } catch (err) {
    console.error("requests get failed", err);
    return json({ ok: false, error: OFFLINE }, 500);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = requireDb(env);
  if (!db || !env.FILES) return json({ ok: false, error: OFFLINE }, 503);
  if (!sameOrigin(request)) return json({ ok: false, error: "Bad origin." }, 403);
  try {
    const site = await siteForToken(db, request.headers.get("X-Request-Link"));
    if (!site) return json({ ok: false, error: "This link doesn't work anymore. Ask SWFT Studios for a new one." }, 404);
    let form;
    try { form = await request.formData(); } catch { return json({ ok: false, error: "That didn't come through. Please try again." }, 400); }
    const name = str(form.get("name"), 120), email = str(form.get("email"), 200).toLowerCase(), body = str(form.get("body"), 4000);
    const submissionId = str(form.get("submissionId"), 64);
    if (body.length < 3) return json({ ok: false, error: "Tell us what to change." }, 400);
    if (!name) return json({ ok: false, error: "Add your name." }, 400);
    if (!isValidEmail(email)) return json({ ok: false, error: "Add your email so we can tell you when it's done." }, 400);
    if (!/^[A-Za-z0-9-]{8,64}$/.test(submissionId)) return json({ ok: false, error: "Refresh the page and try again." }, 400);
    const files = form.getAll("file").filter((f) => typeof f !== "string" && (f.size || f.name));
    const r = await createRequest(context, site, { name, email, body, page: str(form.get("page"), 300), submissionId, files });
    if (r.error) return json({ ok: false, error: r.error }, r.status);
    return json({ ok: true, requests: await clientList(db, site.id) });
  } catch (err) {
    console.error("request save failed", err);
    return json({ ok: false, error: `That didn't send. Please try again, or email ${LEAD_INBOX}.` }, 500);
  }
}
