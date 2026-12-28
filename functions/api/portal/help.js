/**
 * POST /api/portal/help { question, topic } a signed-in client's question from the Need help? button.
 * Emails the SWFT inbox (Google Sheets script as backup) with reply-to set to the client. Nothing is
 * stored here, so it only answers ok when an email really went out.
 */
import { sameOrigin } from "../../_lib/admin-auth.js";
import { json, sha256Hex, str } from "../../_lib/portal-auth.js";
import { getLatestProjectForUser, getSessionUser, requireDb } from "../../_lib/portal-db.js";
import { getProjectView } from "../../_lib/projects.js";
import { escapeHtml, LEAD_INBOX, sendLeadEmails } from "../../_lib/resend.js";

export async function onRequestPost({ request, env }) {
  const db = requireDb(env);
  if (!db) return json({ ok: false, error: "Portal storage is not configured." }, 503);
  if (!sameOrigin(request)) return json({ ok: false, error: "Bad origin." }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid JSON" }, 400); }
  const question = str(body?.question, 3000);
  const topic = str(body?.topic, 200);
  if (question.length < 3) return json({ ok: false, error: "Type your question first." }, 400);
  try {
    const user = await getSessionUser(db, request);
    if (!user) return json({ ok: false, error: "Not signed in.", code: "unauthorized" }, 401);
    const project = await getLatestProjectForUser(db, user.id);
    const name = project ? (await getProjectView(db, project.id)).project.name : "No project yet";
    const day = new Date().toISOString().slice(0, 10);
    const { team } = await sendLeadEmails(env, {
      kind: "portal-help",
      visitorEmail: user.email,
      sendVisitorConfirmation: false,
      teamSubject: `Client question: ${name}`.replace(/\s+/g, " ").slice(0, 150),
      teamHtml: `<p><strong>${escapeHtml(user.email)}</strong> asked from their dashboard (${escapeHtml(name)}):</p>
<p style="white-space:pre-wrap;font-size:16px;">${escapeHtml(question)}</p>
${topic ? `<p style="color:#666;">They were reading: ${escapeHtml(topic)}</p>` : ""}
<p style="color:#666;font-size:12px;">Reply to this email to answer them.</p>`,
      // A double tap or a retry on the same day sends one email.
      idempotencyBase: `portal-help/${user.id}/${(await sha256Hex([day, name, topic, question].join("\n"))).slice(0, 32)}`,
    });
    if (team) return json({ ok: true });
  } catch (err) {
    console.error("portal help failed", err);
  }
  return json({ ok: false, error: `That didn't send. Please email ${LEAD_INBOX}.` }, 503);
}

export function onRequestOptions() {
  return new Response(null, { status: 204 });
}
