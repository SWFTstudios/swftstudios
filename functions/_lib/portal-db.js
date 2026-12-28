/**
 * D1 helpers for the SWFT client portal.
 */

import { seedDefaultSteps } from "./projects.js";
import {
  getSessionIdFromRequest,
  hashPassword,
  randomId,
  sessionExpiresIso,
  sha256Hex,
  verifyPassword,
} from "./portal-auth.js";

export function requireDb(env) {
  return env?.DB || null;
}

export async function findUserByEmail(db, email) {
  return db
    .prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE")
    .bind(email.toLowerCase())
    .first();
}

export async function findUserById(db, id) {
  return db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
}

export async function createUserStub(db, { email, stripeCustomerId = null }) {
  const id = randomId(16);
  await db
    .prepare(
      `INSERT INTO users (id, email, password_hash, password_salt, stripe_customer_id)
       VALUES (?, ?, NULL, NULL, ?)`
    )
    .bind(id, email.toLowerCase(), stripeCustomerId)
    .run();
  return findUserById(db, id);
}

export async function setUserPassword(db, userId, password) {
  const { salt, hash } = await hashPassword(password);
  await db
    .prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?")
    .bind(hash, salt, userId)
    .run();
}

export async function upsertPaidUser(db, { email, stripeCustomerId, tierId, checkoutId, subscriptionId, status }) {
  let user = await findUserByEmail(db, email);
  if (!user) {
    user = await createUserStub(db, { email, stripeCustomerId });
  } else if (stripeCustomerId && !user.stripe_customer_id) {
    await db
      .prepare("UPDATE users SET stripe_customer_id = ? WHERE id = ?")
      .bind(stripeCustomerId, user.id)
      .run();
    user = await findUserById(db, user.id);
  }

  const existing =
    checkoutId &&
    (await db
      .prepare("SELECT * FROM projects WHERE stripe_checkout_id = ?")
      .bind(checkoutId)
      .first());

  if (existing) {
    await db
      .prepare(
        `UPDATE projects SET status = ?, stripe_subscription_id = COALESCE(?, stripe_subscription_id),
         updated_at = datetime('now') WHERE id = ?`
      )
      .bind(status || existing.status, subscriptionId || null, existing.id)
      .run();
    return { user, project: await db.prepare("SELECT * FROM projects WHERE id = ?").bind(existing.id).first() };
  }

  const projectId = randomId(16);
  await db
    .prepare(
      `INSERT INTO projects (id, user_id, tier_id, stripe_checkout_id, stripe_subscription_id, status)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(projectId, user.id, tierId, checkoutId || null, subscriptionId || null, status || "paid")
    .run();

  await seedDefaultSteps(db, projectId);

  const project = await db.prepare("SELECT * FROM projects WHERE id = ?").bind(projectId).first();
  return { user, project };
}

/**
 * If this checkout is a later payment on a project that already exists, record it there and return the
 * project. Returns null when it's a first payment, so the caller sets up a new project.
 *
 * It belongs to an existing project when the payment link's metadata has that `projectId` (whatever email
 * the client pays with), or when it's a one-time payment for no particular package, from a client whose
 * latest project is still waiting on its "Final payment" step.
 */
export async function recordProjectPayment(db, { checkoutId, projectId, email, untiered, amount, currency, paid }) {
  // Stripe can send the same event twice: the second time, use the project chosen the first time.
  let project = await db
    .prepare("SELECT p.* FROM project_payments pp JOIN projects p ON p.id = pp.project_id WHERE pp.checkout_id = ?")
    .bind(checkoutId)
    .first();
  if (!project) {
    if (await db.prepare("SELECT 1 FROM projects WHERE stripe_checkout_id = ?").bind(checkoutId).first()) return null;
    if (projectId) {
      project = await db.prepare("SELECT * FROM projects WHERE id = ?").bind(projectId).first();
      if (!project) console.error("payment names a project that doesn't exist", checkoutId);
    }
    if (!project && untiered) {
      const user = await findUserByEmail(db, email);
      const latest = user && (await getLatestProjectForUser(db, user.id));
      const due = latest && latest.status !== "canceled" && (await db
        .prepare("SELECT 1 FROM project_milestones WHERE project_id = ? AND title = 'Final payment' COLLATE NOCASE AND status <> 'done'")
        .bind(latest.id)
        .first());
      if (due) project = latest;
    }
    if (!project) return null;
    await db
      .prepare("INSERT INTO project_payments (checkout_id, project_id, amount, currency) VALUES (?, ?, ?, ?) ON CONFLICT(checkout_id) DO NOTHING")
      .bind(checkoutId, project.id, amount ?? null, currency || null)
      .run();
  }
  // A bank transfer completes checkout days before the money arrives, so only tick the step once it's paid.
  if (paid) {
    const ticked = await db
      .prepare("UPDATE project_milestones SET status = 'done', completed_at = datetime('now') WHERE project_id = ? AND title = 'Final payment' COLLATE NOCASE AND status <> 'done'")
      .bind(project.id)
      .run();
    // True only the first time, so what follows a final payment happens once.
    project.justPaid = (ticked?.meta?.changes || 0) > 0;
  }
  return project;
}

export async function createInviteToken(db, userId, hours = 7 * 24) {
  const raw = randomId(24);
  const tokenHash = await sha256Hex(raw);
  const expires = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  await db
    .prepare("INSERT INTO invite_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(tokenHash, userId, expires)
    .run();
  return raw;
}

export async function consumeInviteToken(db, rawToken) {
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const row = await db
    .prepare("SELECT * FROM invite_tokens WHERE token_hash = ?")
    .bind(tokenHash)
    .first();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await db.prepare("DELETE FROM invite_tokens WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  await db.prepare("DELETE FROM invite_tokens WHERE token_hash = ?").bind(tokenHash).run();
  return row.user_id;
}

export async function createSession(db, userId) {
  const id = randomId(24);
  const expiresAt = sessionExpiresIso();
  await db
    .prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(id, userId, expiresAt)
    .run();
  return id;
}

export async function destroySession(db, sessionId) {
  if (!sessionId) return;
  await db.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run();
}

export async function getSessionUser(db, request) {
  const sessionId = getSessionIdFromRequest(request);
  if (!sessionId) return null;
  const row = await db
    .prepare(
      `SELECT u.*, s.id AS session_id, s.expires_at AS session_expires
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`
    )
    .bind(sessionId)
    .first();
  if (!row) return null;
  if (new Date(row.session_expires).getTime() < Date.now()) {
    await destroySession(db, sessionId);
    return null;
  }
  return row;
}

export async function getLatestProjectForUser(db, userId) {
  return db
    .prepare(
      `SELECT * FROM projects WHERE user_id = ? ORDER BY datetime(created_at) DESC LIMIT 1`
    )
    .bind(userId)
    .first();
}

export async function updateProjectHost(db, projectId, siteHost) {
  await db
    .prepare(
      `UPDATE projects SET site_host = ?, updated_at = datetime('now') WHERE id = ?`
    )
    .bind(siteHost, projectId)
    .run();
  return db.prepare("SELECT * FROM projects WHERE id = ?").bind(projectId).first();
}

export async function updateSubscriptionStatus(db, subscriptionId, status) {
  if (!subscriptionId) return;
  await db
    .prepare(
      `UPDATE projects SET status = ?, updated_at = datetime('now') WHERE stripe_subscription_id = ?`
    )
    .bind(status, subscriptionId)
    .run();
}

export async function authenticateUser(db, email, password) {
  const user = await findUserByEmail(db, email);
  if (!user || !user.password_hash || !user.password_salt) return null;
  const ok = await verifyPassword(password, user.password_salt, user.password_hash);
  return ok ? user : null;
}

/**
 * Returns { user, created } on success, or { error, code } where code is:
 *   "exists"     the account has a password and this isn't it
 *   "needs_link" the account exists without a password; only an emailed link may set it
 *                (`user` is included so the caller can email that link to the account itself)
 */
export async function onboardUser(db, { email, password, inviteToken }) {
  // A valid one-time link proves control of the account's inbox: set (or reset) its password.
  const invitedUserId = inviteToken ? await consumeInviteToken(db, inviteToken) : null;
  if (invitedUserId) {
    const invited = await findUserById(db, invitedUserId);
    if (invited) {
      await setUserPassword(db, invited.id, password);
      // A new password signs out every other device and cancels any other link still in an inbox.
      await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(invited.id).run();
      await db.prepare("DELETE FROM invite_tokens WHERE user_id = ?").bind(invited.id).run();
      return { user: await findUserById(db, invited.id), created: !invited.password_hash };
    }
  }

  const user = await findUserByEmail(db, email);
  if (user) {
    if (user.password_hash) {
      const ok = await verifyPassword(password, user.password_salt, user.password_hash);
      if (!ok) return { error: "Account already exists. Sign in instead.", code: "exists" };
      return { user, created: false };
    }
    // Knowing someone's email must not be enough to claim the account SWFT created for them.
    return { error: "This account was set up for you. We emailed a link to set your password.", code: "needs_link", user };
  }

  const id = randomId(16);
  const { salt, hash } = await hashPassword(password);
  await db
    .prepare(
      `INSERT INTO users (id, email, password_hash, password_salt) VALUES (?, ?, ?, ?)`
    )
    .bind(id, email.toLowerCase(), hash, salt)
    .run();
  return { user: await findUserById(db, id), created: true };
}
