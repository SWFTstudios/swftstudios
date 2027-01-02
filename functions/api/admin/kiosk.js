/** GET /api/admin/kiosk — onlyatthekiosk.com in Google Analytics, last 30 days. Owner only. */
import { requireAdmin } from "../../_lib/admin-auth.js";
import { json } from "../../_lib/portal-auth.js";
import { fetchKioskAnalytics } from "../../_lib/google-analytics.js";

export async function onRequestGet(context) {
  const gate = await requireAdmin(context);
  if (gate.response) return gate.response;
  return json({ ok: true, kiosk: await fetchKioskAnalytics(context.env) });
}

export function onRequestOptions() {
  return new Response(null, { status: 204 });
}
