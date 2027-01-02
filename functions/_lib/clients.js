/**
 * Adding a client by hand (Admin > Projects > Add a Client), for people who didn't pay through the site.
 * Paying clients still get their project from the Stripe webhook (portal-db.js).
 */
import { randomId } from "./portal-auth.js";
import { createUserStub, findUserByEmail, getLatestProjectForUser } from "./portal-db.js";
import { seedDefaultSteps } from "./projects.js";

/**
 * steps: "new" starts the project with the default steps; "live" leaves them out, for a site that's already up.
 * Returns { user, projectId, hadPassword } or { error, status }. Emails nobody.
 */
export async function addClient(db, { email, name, websiteId, steps }) {
  let user = await findUserByEmail(db, email);
  // The portal shows a client's newest project, so a second one would hide the first.
  if (user && (await getLatestProjectForUser(db, user.id))) return { error: "That person already has a project. Open it from the list below.", status: 409 };
  let site = null;
  if (websiteId) {
    site = await db.prepare("SELECT id, url, project_id FROM websites WHERE id = ?").bind(websiteId).first();
    if (!site) return { error: "Website not found.", status: 404 };
    if (site.project_id) return { error: "That website already belongs to another client.", status: 409 };
  }
  if (!user) user = await createUserStub(db, { email });
  const projectId = randomId(16);
  await db
    .prepare("INSERT INTO projects (id, user_id, tier_id, status, name, site_host) VALUES (?, ?, 'custom', 'active', ?, ?)")
    .bind(projectId, user.id, name, site ? new URL(site.url).hostname : null)
    .run();
  if (site) await db.prepare("UPDATE websites SET project_id = ?, updated_at = datetime('now') WHERE id = ? AND project_id IS NULL").bind(projectId, site.id).run();
  if (steps === "new") await seedDefaultSteps(db, projectId);
  return { user, projectId, hadPassword: !!user.password_hash };
}
