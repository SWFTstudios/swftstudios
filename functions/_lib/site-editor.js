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

/** The site this user may edit, or null. Admins name a project; clients only ever get their own. */
export async function editorSiteFor(env, db, user, { admin = false, projectId = "" } = {}) {
  let ids = [];
  if (admin) ids = projectId ? [projectId] : [];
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

export async function createEditorLink(env, site, email) {
  const ticket = randomId(32);
  await env[site.binding]
    .prepare("INSERT INTO tickets (hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256Hex(ticket), email, Date.now() + TICKET_MS)
    .run();
  return `https://${site.host}/__edit/enter?ticket=${ticket}`;
}
