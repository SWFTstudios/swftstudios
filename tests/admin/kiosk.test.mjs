import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { fetchKioskAnalytics, shapeKiosk } from "../../functions/_lib/google-analytics.js";

const pem = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
const env = { GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: "bot@x.iam.gserviceaccount.com", private_key: pem }), GA_KIOSK_PROPERTY_ID: "123456" };
const row = (d, m) => ({ dimensionValues: d.map((value) => ({ value })), metricValues: m.map((v) => ({ value: String(v) })) });
const reports = [
  { rows: [row(["now"], [40, 55, 210, 0.625, 2, 90]), row(["before"], [20, 25, 80, 0.5, 0, 0])], metadata: { currencyCode: "USD", timeZone: "America/New_York" } },
  { rows: [row(["20270101"], [12])], metadata: { timeZone: "America/New_York" } },
  { rows: [row(["/kiosk"], [120, 30])] },
  { rows: [row(["Direct"], [33])] },
  { rows: [row(["add_to_cart"], [9, 6])] },
];
const google = (reply, calls = []) => async (url, init) => {
  calls.push({ url, init });
  return url.includes("oauth2") ? Response.json({ access_token: "tok" }) : reply();
};

test("kiosk: says exactly which setting is missing or wrong", async () => {
  const never = async () => { throw new Error("should not fetch"); };
  const none = await fetchKioskAnalytics({}, { fetchImpl: never });
  assert.match(none.message, /GOOGLE_SERVICE_ACCOUNT_JSON and GA_KIOSK_PROPERTY_ID/);
  assert.equal((await fetchKioskAnalytics({ ...env, GA_KIOSK_PROPERTY_ID: "G-MCKHRGGYRJ" }, { fetchImpl: never })).reason, "bad_property");
  assert.equal((await fetchKioskAnalytics({ ...env, GOOGLE_SERVICE_ACCOUNT_JSON: "{oops" }, { fetchImpl: never })).reason, "bad_key");
});

test("kiosk: every report is limited to the KIOSK stream", async () => {
  const calls = [];
  const out = await fetchKioskAnalytics(env, { fetchImpl: google(() => Response.json({ reports }), calls) });
  assert.equal(out.ok, true);
  assert.ok(calls[1].url.endsWith("/properties/123456:batchRunReports"));
  assert.equal(calls[1].init.headers.Authorization, "Bearer tok");
  const { requests } = JSON.parse(calls[1].init.body);
  assert.equal(requests.length, 5);
  for (const r of requests) assert.match(JSON.stringify(r.dimensionFilter), /"streamId".*"13007156534"/);
});

test("kiosk: totals, comparison, zero days and shopping steps", () => {
  // 03:00 UTC on Jan 2 is still Jan 1 in New York.
  const k = shapeKiosk(reports, { now: new Date("2027-01-02T03:00:00Z") });
  assert.deepEqual(k.now, { visitors: 40, sessions: 55, pageViews: 210, engagedPercent: 62.5, orders: 2, revenue: 90 });
  assert.equal(k.before.visitors, 20);
  assert.equal(k.daily.length, 30);
  assert.deepEqual(k.daily.slice(-2), [{ date: "2026-12-31", visitors: 0 }, { date: "2027-01-01", visitors: 12 }]);
  assert.deepEqual(k.steps.find((s) => s.event === "add_to_cart"), { event: "add_to_cart", label: "Added to bag", times: 9, people: 6 });
  assert.equal(k.steps.find((s) => s.event === "purchase").times, 0);
  assert.equal(shapeKiosk([{}, {}, {}, {}, {}]).empty, true);
});

test("kiosk: Google's refusals become a next step", async () => {
  const deny = (error) => google(() => Response.json({ error }, { status: 403 }));
  const noAccess = await fetchKioskAnalytics(env, { fetchImpl: deny({ status: "PERMISSION_DENIED" }) });
  assert.match(noAccess.message, /bot@x\.iam\.gserviceaccount\.com as a Viewer/);
  assert.equal((await fetchKioskAnalytics(env, { fetchImpl: deny({ details: [{ reason: "SERVICE_DISABLED" }] }) })).reason, "api_off");
  const badKey = async () => Response.json({ error: "invalid_grant" }, { status: 400 });
  assert.equal((await fetchKioskAnalytics(env, { fetchImpl: badKey })).reason, "auth_failed");
});
