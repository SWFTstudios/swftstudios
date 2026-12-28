/**
 * POST /api/portal/question  { question }
 * "Ask a Question" on the client dashboard. Emails the SWFT inbox with the client as reply-to, so
 * answering is just replying. Nothing is stored: if the email can't go out, the client is told.
 */
import { sameOrigin } from "../../_lib/admin-auth.js";
import { json, str } from "../../_lib/portal-auth.js";
import { getLatestProjectForUser, getSessionUser, requireDb } from "../../_lib/portal-db.js";
import { escapeHtml, sendResendEmail, teamRecipients } from "../../_lib/resend.js";
import { notifyViaSheet } from "../../_lib/sheets.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = requireDb(env);
  if (!db) return json({ ok: false, error: "Portal storage is not configured." }, 503);
  if (!sameOrigin(request)) return json({ ok: false, error: "Bad origin." }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid JSON" }, 400); }
  try {
    const user = await getSessionUser(db, request);
    if (!user) return json({ ok: false, error: "Please sign in again.", code: "unauthorized" }, 401);
    // Anyone can make an account, so only people with a project can write to the inbox from here.
    const project = await getLatestProjectForUser(db, user.id);
    if (!project) return json({ ok: false, error: "No project yet. Email hello@swftstudios.com and we'll help." }, 404);
    const question = str(body?.question, 4000);
    if (!question) return json({ ok: false, error: "Write your question first." }, 400);

    const name = project.name || user.email;
    const subject = `Question from ${name}`.replace(/\s+/g, " ");
    const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.55;color:#111;max-width:560px">
<p style="color:#666;font-size:14px">${escapeHtml(name)} (${escapeHtml(user.email)}) asked from their dashboard:</p>
<p>${escapeHtml(question).replace(/\n/g, "<br>")}</p>
<p style="color:#666;font-size:14px">Reply to this email to answer them.</p>
</div>`;
    const sent = (await sendResendEmail(env, {
      to: teamRecipients(env),
      subject,
      html,
      text: `${name} (${user.email}) asked from their dashboard:\n\n${question}\n\nReply to this email to answer them.`,
      replyTo: user.email,
      idempotencyKey: `portal-question/${crypto.randomUUID()}`,
    })) || (await notifyViaSheet(env, { subject, html, replyTo: user.email }));
    if (!sent) return json({ ok: false, error: "That didn't send. Please try again, or email hello@swftstudios.com." }, 502);
    return json({ ok: true });
  } catch (err) {
    console.error("portal question failed", err);
    return json({ ok: false, error: "That didn't send. Please try again, or email hello@swftstudios.com." }, 500);
  }
}

export function onRequestOptions() {
  return new Response(null, { status: 204 });
}
