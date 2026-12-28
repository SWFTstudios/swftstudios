/**
 * "Edit Website" for clients whose site has the SWFT click-to-edit editor.
 *
 * The client's site keeps its own editor database (D1). We bind that database here and write a
 * one-time ticket into it (hash only, two minutes), then send the browser to the site with the
 * ticket. The site trades it for its own editing session. No passwords or secrets are shared.
 *
 * To add a client: bind their editor database in wrangler.pages.jsonc, wrangler.jsonc and the Pages
 * project, then add their project id here. The site side is src/editor.mjs in evo-live-pro-website.
 */
import { randomId, sha256Hex } from "./portal-auth.js";

const TICKET_MS = 2 * 60 * 1000;

export const EDITOR_SITES = {
  // Evo Live Pro (Tim)
  "39dc3177d0fff8102f39831c182d91c9": { host: "evolivepro.com", binding: "EVO_EDITOR" },
};

/** The site this user may edit, or null. Admins name a project or a site; clients only ever get their own. */
export async function editorSiteFor(env, db, user, { admin = false, projectId = "", host = "" } = {}) {
  let ids = [];
  if (admin) ids = projectId ? [projectId] : Object.keys(EDITOR_SITES).filter((x) => EDITOR_SITES[x].host === host);
  else {
    const { results } = await db
      .prepare("SELECT id FROM projects WHERE user_id = ? ORDER BY datetime(created_at) DESC")
      .bind(user.id)
      .all();
    ids = results.map((r) => r.id);
  }
  const id = ids.find((x) => Object.hasOwn(EDITOR_SITES, x) && env[EDITOR_SITES[x].binding]);
  return id ? EDITOR_SITES[id] : null;
}

/**
 * A one-time link to the client's site. page "enter" opens the editor. page "view" is the site as visitors
 * will see it, for a frame inside swftstudios.com only: it works while a Coming Soon page is up and signs nobody in.
 */
export async function createEditorLink(env, site, email, page = "enter") {
  const ticket = randomId(32);
  await env[site.binding]
    .prepare("INSERT INTO tickets (hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256Hex(ticket), email, Date.now() + TICKET_MS)
    .run();
  return `https://${site.host}/__edit/${page === "view" ? "view" : "enter"}?ticket=${ticket}`;
}

/** Every photo on the site: the client's uploads, newest first, then the ones the site was built with. */
export async function sitePhotos(env, site) {
  const origin = `https://${site.host}`;
  const [uploads, built] = await Promise.all([
    env[site.binding].prepare("SELECT src, name, at FROM uploads ORDER BY at DESC LIMIT 500").all()
      .then((r) => r.results.map((p) => ({ ...p, group: "Your Uploads" }))),
    fetch(`${origin}/assets/photos.json`, { signal: AbortSignal.timeout(5000) })
      .then((r) => { if (!r.ok) throw new Error(`photos.json ${r.status}`); return r.json(); }),
  ].map((p) => p.catch((err) => { console.error("site photos", err); return []; })));
  return [...uploads, ...built].map((p) => ({ src: origin + p.src, name: p.name, group: p.group, at: p.at || null }));
}
