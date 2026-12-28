/** GET /api/reviews/go?t=<token>: the button in a review email. Opens the business's Google review page. */
import { str } from "../../_lib/portal-auth.js";
import { requireDb } from "../../_lib/portal-db.js";
import { askByToken, openReview } from "../../_lib/reviews.js";

export async function onRequestGet({ request, env }) {
  const db = requireDb(env);
  const ask = db && (await askByToken(db, str(new URL(request.url).searchParams.get("t"), 64)));
  const to = ask && (await openReview(db, ask));
  if (!to) return new Response("This link doesn't work anymore.", { status: 404 });
  return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
