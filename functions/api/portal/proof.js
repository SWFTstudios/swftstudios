/**
 * GET /api/portal/proof?id=<file id>: a before or after picture, for the client's update email.
 * Open to anyone with the (random) id, because email apps can't sign in. Only proof pictures of a
 * published change are served, never files a client sent.
 */
import { str } from "../../_lib/portal-auth.js";
import { isPicture } from "../../_lib/change-requests.js";

export async function onRequestGet({ request, env }) {
  const none = () => new Response("Not found", { status: 404 });
  const id = str(new URL(request.url).searchParams.get("id"), 64);
  if (!env.DB || !env.FILES || !id) return none();
  try {
    const f = await env.DB.prepare(
      `SELECT f.r2_key, f.mime FROM change_request_files f JOIN change_requests r ON r.id = f.request_id
       WHERE f.id = ? AND f.kind IN ('before', 'after') AND r.status IN ('published', 'sent')`
    ).bind(id).first();
    const obj = f && isPicture(f.mime) ? await env.FILES.get(f.r2_key) : null;
    if (!obj) return none();
    return new Response(obj.body, { headers: { "Content-Type": f.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=86400", "X-Robots-Tag": "noindex" } });
  } catch (err) {
    console.error("proof failed", err);
    return none();
  }
}
