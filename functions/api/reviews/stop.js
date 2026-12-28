/**
 * "Don't email me again" in a review email: /api/reviews/stop?t=<token>
 * GET shows a button and changes nothing (link scanners open links). POST stops the emails: the button,
 * or the mail app's own one-click unsubscribe (RFC 8058).
 */
import { str } from "../../_lib/portal-auth.js";
import { requireDb } from "../../_lib/portal-db.js";
import { escapeHtml } from "../../_lib/resend.js";
import { askByToken, getBusiness, optOut } from "../../_lib/reviews.js";

const page = (body, status = 200) => new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Email preferences</title>
<style>body{font:18px/1.5 system-ui,sans-serif;max-width:28rem;margin:18vh auto 0;padding:0 1.25rem;color:#111;background:#fff}button{font:inherit;font-weight:600;padding:.75rem 1.4rem;border:0;border-radius:999px;background:#111;color:#fff;cursor:pointer}</style></head><body>${body}</body></html>`,
  { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

async function find({ request, env }) {
  const db = requireDb(env);
  const ask = db && (await askByToken(db, str(new URL(request.url).searchParams.get("t"), 64)));
  return ask ? { db, ask, name: escapeHtml((await getBusiness(db, ask.business_id))?.name || "this business") } : null;
}
const GONE = () => page("<p>This link doesn't work anymore.</p>", 404);

export async function onRequestGet(context) {
  const f = await find(context);
  return f ? page(`<p>Stop these emails from ${f.name}?</p><form method="post"><button>Don't email me again</button></form>`) : GONE();
}

export async function onRequestPost(context) {
  const f = await find(context);
  if (!f) return GONE();
  await optOut(f.db, f.ask);
  return page(`<p>Done. ${f.name} won't send you these emails again.</p>`);
}
