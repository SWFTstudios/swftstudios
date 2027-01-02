/**
 * KIOSK (onlyatthekiosk.com) numbers from Google Analytics 4, via the Data API.
 *
 * Env:
 *   GOOGLE_SERVICE_ACCOUNT_JSON  secret; the service account needs Viewer on the GA property
 *   GA_KIOSK_PROPERTY_ID         the property's numeric id (GA > Admin > Property details)
 * Every report is limited to the "Only At The Kiosk Website" stream.
 * Setup: docs/ADMIN_DASHBOARD.md, "KIOSK in Google Analytics".
 */
import { googleAccessToken } from "./google-auth.js";

const API = "https://analyticsdata.googleapis.com/v1beta";
const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";

export const KIOSK_STREAM = { host: "onlyatthekiosk.com", streamId: "13007156534", measurementId: "G-MCKHRGGYRJ" };

/** Shopping steps the KIOSK site sends, in the order a shopper takes them. */
export const KIOSK_STEPS = [
  ["view_item", "Looked at a piece"],
  ["add_to_cart", "Added to bag"],
  ["begin_checkout", "Started checkout"],
  ["purchase", "Bought"],
  ["partner_visit", "Visited a partner store"],
  ["partner_checkout", "Went to a partner's checkout"],
];

const TOTALS = ["activeUsers", "sessions", "screenPageViews", "engagementRate", "ecommercePurchases", "purchaseRevenue"];

const fail = (reason, message) => ({ ok: false, reason, message });
const names = (list) => list.map((name) => ({ name }));
const n = (v) => Number(v) || 0;
const rows = (report) =>
  (report?.rows || []).map((r) => ({ d: (r.dimensionValues || []).map((v) => v.value), m: (r.metricValues || []).map((v) => n(v.value)) }));

function buildReports(days) {
  const stream = { filter: { fieldName: "streamId", stringFilter: { value: KIOSK_STREAM.streamId } } };
  const range = { startDate: `${days - 1}daysAgo`, endDate: "today", name: "now" };
  const before = { startDate: `${days * 2 - 1}daysAgo`, endDate: `${days}daysAgo`, name: "before" };
  const top = (metricName, limit) => ({ orderBys: [{ metric: { metricName }, desc: true }], limit });
  return [
    { dateRanges: [range, before], metrics: names(TOTALS), dimensionFilter: stream },
    { dateRanges: [range], dimensions: names(["date"]), metrics: names(["activeUsers"]), dimensionFilter: stream, limit: days + 1 },
    { dateRanges: [range], dimensions: names(["pagePath"]), metrics: names(["screenPageViews", "activeUsers"]), dimensionFilter: stream, ...top("screenPageViews", 8) },
    { dateRanges: [range], dimensions: names(["sessionDefaultChannelGroup"]), metrics: names(["sessions"]), dimensionFilter: stream, ...top("sessions", 8) },
    {
      dateRanges: [range],
      dimensions: names(["eventName"]),
      metrics: names(["eventCount", "activeUsers"]),
      dimensionFilter: { andGroup: { expressions: [stream, { filter: { fieldName: "eventName", inListFilter: { values: KIOSK_STEPS.map((s) => s[0]) } } }] } },
    },
  ];
}

/** GA leaves out days with no visitors; put them back as zero. Days follow the property's time zone. */
function fillDays(report, days, now) {
  const seen = new Map(rows(report).map((r) => [r.d[0], r.m[0]]));
  const timeZone = report?.metadata?.timeZone || "UTC";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(end - (days - 1 - i) * 864e5).toISOString().slice(0, 10);
    return { date, visitors: seen.get(date.replace(/-/g, "")) || 0 };
  });
}

export function shapeKiosk(reports, { days = 30, now = new Date() } = {}) {
  const [totals, daily, pages, channels, events] = reports;
  const pick = (name) => {
    const m = rows(totals).find((r) => r.d[0] === name)?.m || [];
    return { visitors: n(m[0]), sessions: n(m[1]), pageViews: n(m[2]), engagedPercent: Math.round(n(m[3]) * 1000) / 10, orders: n(m[4]), revenue: n(m[5]) };
  };
  const counts = new Map(rows(events).map((r) => [r.d[0], r.m]));
  const current = pick("now");
  return {
    ok: true,
    ...KIOSK_STREAM,
    days,
    empty: !current.pageViews && !current.visitors,
    currency: totals?.metadata?.currencyCode || "USD",
    now: current,
    before: pick("before"),
    daily: fillDays(daily, days, now),
    topPages: rows(pages).map((r) => ({ path: r.d[0], pageViews: r.m[0], visitors: r.m[1] })),
    channels: rows(channels).map((r) => ({ name: r.d[0], sessions: r.m[0] })),
    steps: KIOSK_STEPS.map(([event, label]) => ({ event, label, times: counts.get(event)?.[0] || 0, people: counts.get(event)?.[1] || 0 })),
  };
}

export async function fetchKioskAnalytics(env, { days = 30, fetchImpl = fetch } = {}) {
  const property = String(env.GA_KIOSK_PROPERTY_ID || "").trim().replace(/^properties\//, "");
  const missing = [!env.GOOGLE_SERVICE_ACCOUNT_JSON && "GOOGLE_SERVICE_ACCOUNT_JSON", !property && "GA_KIOSK_PROPERTY_ID"].filter(Boolean);
  if (missing.length) return fail("not_configured", `Google Analytics isn't connected yet. Add ${missing.join(" and ")} in Cloudflare.`);
  if (!/^\d+$/.test(property)) return fail("bad_property", "GA_KIOSK_PROPERTY_ID should be the property's number, not the G- measurement ID.");
  let email;
  try {
    email = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON).client_email;
  } catch {
    return fail("bad_key", "GOOGLE_SERVICE_ACCOUNT_JSON isn't a complete key file. Paste the whole file again.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const token = await googleAccessToken(env, SCOPE, { fetchImpl, signal: controller.signal, label: "Google Analytics" });
    const res = await fetchImpl(`${API}/properties/${property}:batchRunReports`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ requests: buildReports(days) }),
      signal: controller.signal,
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.reports) {
      const error = JSON.stringify(body?.error || body) || "";
      console.error("Google Analytics error", res.status, error.slice(0, 400));
      if (error.includes("SERVICE_DISABLED")) return fail("api_off", "Turn on the Google Analytics Data API in the service account's Google Cloud project, then reload.");
      if (res.status === 403) return fail("no_access", `Google Analytics refused. Add ${email} as a Viewer on the KIOSK property, and check GA_KIOSK_PROPERTY_ID.`);
      return fail("query_failed", "Google Analytics could not be read right now. Try again shortly.");
    }
    return shapeKiosk(body.reports, { days });
  } catch (err) {
    console.error("Google Analytics fetch failed", err);
    if (err?.name === "AbortError") return fail("timeout", "Google Analytics timed out. Try again shortly.");
    if (/auth failed|private_key|atob|pkcs8|import/i.test(String(err?.message))) return fail("auth_failed", "Google didn't accept the service account key. Make a new key and replace GOOGLE_SERVICE_ACCOUNT_JSON.");
    return fail("network", "Could not reach Google Analytics. Try again shortly.");
  } finally {
    clearTimeout(timer);
  }
}
