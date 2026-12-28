import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createSession, recordProjectPayment, upsertPaidUser } from "../../functions/_lib/portal-db.js";
import { handleStripeEvent } from "../../functions/_lib/stripe-webhook.js";
import { cleanReviewUrl, firstName, projectPaid, runDue } from "../../functions/_lib/reviews.js";
import * as admin from "../../functions/api/admin/reviews.js";
import * as open from "../../functions/api/reviews/index.js";
import * as go from "../../functions/api/reviews/go.js";
import * as stop from "../../functions/api/reviews/stop.js";

const ORIGIN = "https://www.swftstudios.com";
const GOOGLE = "https://g.page/r/CabcDEF/review";
const realFetch = globalThis.fetch;
let mails, mailOk;
beforeEach(() => {
  mails = []; mailOk = true;
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), "https://api.resend.com/emails");
    if (mailOk) mails.push({ ...JSON.parse(init.body), key: init.headers["Idempotency-Key"] });
    return new Response("{}", { status: mailOk ? 200 : 400 });
  };
});
afterEach(() => { globalThis.fetch = realFetch; });
const at = (minutes) => new Date(Date.now() + minutes * 60000);
const DAY = 1440;

async function setup({ link = GOOGLE } = {}) {
  const sql = new DatabaseSync(":memory:");
  sql.exec("PRAGMA foreign_keys = ON");
  for (const f of ["0001_portal.sql", "0002_admin_notes.sql", "0003_subscribers.sql", "0004_project_progress.sql", "0009_email_prefs_notifications.sql", "0014_project_payments.sql", "0015_reviews.sql"]) sql.exec(readFileSync(new URL(`../../migrations/${f}`, import.meta.url), "utf8"));
  const stmt = (q, p = []) => ({
    bind: (...x) => stmt(q, x),
    run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...p).changes) } }),
    first: async () => sql.prepare(q).get(...p) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...p) }),
  });
  const db = { prepare: (q) => stmt(q) };
  sql.exec(`INSERT INTO users(id,email) VALUES ('u-admin','elombe@swftstudios.com'),('u-tim','tim@example.com'),('u-me','me@example.com');
    INSERT INTO projects(id,user_id,tier_id,status) VALUES ('p1','u-tim','custom','paid');
    INSERT INTO projects(id,user_id,tier_id,status,is_demo) VALUES ('demo','u-me','custom','paid',1);
    INSERT INTO project_milestones(id,project_id,title) VALUES ('m1','p1','Final payment'),('m2','demo','Final payment')`);
  if (link) sql.prepare("UPDATE review_businesses SET review_url = ? WHERE id = 'swft'").run(link);
  const env = { DB: db, RESEND_API_KEY: "re_test", RESEND_FROM: "SWFT Studios <hello@swftstudios.com>" };
  const sid = { admin: await createSession(db, "u-admin"), client: await createSession(db, "u-tim") };
  const adm = async (body, { who = "admin", origin = ORIGIN, query = "" } = {}) => {
    const res = await admin[body ? "onRequestPost" : "onRequestGet"]({ env, request: new Request(`${ORIGIN}/api/admin/reviews${query}`, {
      method: body ? "POST" : "GET", headers: { Cookie: `swft_portal_session=${sid[who]}`, ...(body && origin ? { Origin: origin } : {}) }, body: body && JSON.stringify(body) }) });
    return { status: res.status, data: await res.json() };
  };
  const link_ = async (token, body) => {
    const res = await open[body ? "onRequestPost" : "onRequestGet"]({ env, request: new Request(`${ORIGIN}/api/reviews`, { method: body ? "POST" : "GET", headers: { "X-Review-Link": token }, body: body && JSON.stringify(body) }) });
    return { status: res.status, data: await res.json() };
  };
  const hit = (mod, method, t) => mod[`onRequest${method}`]({ env, request: new Request(`${ORIGIN}/x?t=${t}`, { method: method.toUpperCase() }) });
  const asks = () => sql.prepare("SELECT * FROM review_asks ORDER BY rowid").all();
  const client = async (over = {}) => {
    const { id } = (await adm({ action: "add", name: "Ark Bagels" })).data;
    const b = (await adm({ action: "save", id, reviewUrl: GOOGLE, replyTo: "owner@ark.example", askMinutes: 60, ...over })).data.business;
    return { id, token: b.link.split("#c=")[1] };
  };
  return { sql, db, env, adm, link: link_, hit, asks, client };
}

test("Paid in full: thank-you now, review ask minutes later, one follow-up a week later, then nothing", async () => {
  const s = await setup();
  const r = await s.adm({ action: "paid", projectId: "p1", name: "Tim Vu" });
  assert.deepEqual([r.data.started, r.data.sent, r.data.note], [true, true, ""]);
  assert.equal(s.sql.prepare("SELECT status FROM project_milestones WHERE id = 'm1'").get().status, "done");
  assert.equal(mails.length, 1);
  assert.deepEqual([mails[0].to, mails[0].from, mails[0].reply_to], [["tim@example.com"], '"Elombe at SWFT Studios" <elombe@swftstudios.com>', "elombe@swftstudios.com"]);
  assert.match(mails[0].text, /^Hi Tim,/);
  assert.doesNotMatch(mails[0].html, /Leave a Google review/);

  await runDue(s.env, s.db, at(3));
  assert.equal(mails.length, 1, "not before 5 minutes");
  await runDue(s.env, s.db, at(6));
  await runDue(s.env, s.db, at(7));
  assert.equal(mails.length, 2);
  assert.equal(mails[1].subject, "Do you mind leaving a review?");
  assert.match(mails[1].html, /Leave a Google review/);
  await runDue(s.env, s.db, at(6 * DAY));
  assert.equal(mails.length, 2);
  await runDue(s.env, s.db, at(7 * DAY + 10));
  await runDue(s.env, s.db, at(30 * DAY));
  assert.equal(mails.length, 3);
  assert.equal(s.asks()[0].step, "done");

  const again = await s.adm({ action: "paid", projectId: "p1", name: "Tim" });
  assert.equal(again.data.started, false);
  assert.equal(mails.length, 3);
});

test("the final payment in Stripe starts the same sequence, once; a deposit doesn't", async () => {
  const s = await setup();
  const pay = (o) => handleStripeEvent(s.env, { type: "checkout.session.completed", data: { object: { mode: "payment", payment_status: "paid", metadata: {}, customer_details: { email: "tim@example.com", name: "Tim Vu" }, ...o } } }, {
    upsertPaidUser, recordProjectPayment, createInviteToken: async () => "t", updateSubscriptionStatus: async () => {}, getStripeTier: () => null, tierIdFromPriceId: () => null, sendInviteEmail: async () => {},
    onFinalPayment: (e, p, name) => projectPaid(e, s.db, p.id, { name, source: "stripe" }),
  });
  await pay({ id: "cs_new", customer_details: { email: "new@example.com", name: "New" } });
  assert.equal(mails.length, 0, "a first payment");
  await pay({ id: "cs_bank", payment_status: "unpaid", metadata: { projectId: "p1" } });
  assert.equal(mails.length, 0, "a bank transfer that hasn't arrived");
  await pay({ id: "cs_final", metadata: { projectId: "p1" } });
  await pay({ id: "cs_final", metadata: { projectId: "p1" } });
  assert.equal(mails.length, 1);
  assert.equal(s.asks()[0].source, "stripe");
  await s.adm({ action: "paid", projectId: "p1" });
  assert.equal(s.asks().length, 1);
});

test("without a Google link nothing is emailed, and the project is still marked paid", async () => {
  const s = await setup({ link: null });
  const r = await s.adm({ action: "paid", projectId: "p1" });
  assert.match(r.data.note, /Google review link/);
  assert.deepEqual([mails.length, s.asks().length], [0, 0]);
  const p = (await s.adm(null, { query: "?project=p1" })).data;
  assert.deepEqual([p.paid, p.ask], [true, null]);
});

test("a demo project runs as a test every time, minutes apart, and isn't counted", async () => {
  const s = await setup();
  await s.adm({ action: "paid", projectId: "demo" });
  await s.adm({ action: "paid", projectId: "demo" });
  assert.equal(mails.length, 2);
  await runDue(s.env, s.db, at(3));
  await runDue(s.env, s.db, at(6));
  assert.equal(mails.length, 6);
  assert.equal((await s.adm(null)).data.businesses[0].asked, 0);
});

test("opening the review page skips the follow-up", async () => {
  const s = await setup();
  await s.adm({ action: "paid", projectId: "p1" });
  await runDue(s.env, s.db, at(6));
  const token = /reviews\/go\?t=([a-f0-9]{32})/.exec(mails[1].html)[1];
  const res = await s.hit(go, "Get", token);
  assert.deepEqual([res.status, res.headers.get("Location")], [302, GOOGLE]);
  await runDue(s.env, s.db, at(8 * DAY));
  assert.equal(mails.length, 2);
  assert.equal((await s.hit(go, "Get", "nope")).status, 404);
});

test("opting out: opening the link changes nothing, confirming stops everything", async () => {
  const s = await setup();
  await s.adm({ action: "paid", projectId: "p1" });
  const t = s.asks()[0].token;
  assert.equal(mails[0].headers["List-Unsubscribe"], `<${ORIGIN}/api/reviews/stop?t=${t}>`);
  await s.hit(stop, "Get", t);
  assert.equal(s.asks()[0].step, "ask");
  assert.equal((await s.hit(stop, "Post", t)).status, 200);
  await runDue(s.env, s.db, at(8 * DAY));
  assert.equal(mails.length, 1);
  assert.equal(s.asks()[0].stop_reason, "opted out");
});

test("a client's business sends in its own name, and its owner adds customers from their link", async () => {
  const s = await setup();
  const { id, token } = await s.client();
  const r = await s.link(token, { name: "Dee Jones", email: "Dee@Example.com", ref: "job-1" });
  assert.equal(r.status, 200);
  assert.equal(r.data.asks[0].email, "dee@example.com");
  assert.deepEqual([mails[0].from, mails[0].reply_to], ['"Ark Bagels" <reviews@swftstudios.com>', "owner@ark.example"]);
  assert.doesNotMatch(mails[0].html, /SWFT/);
  await s.link(token, { name: "Dee Jones", email: "dee@example.com", ref: "job-1" });
  assert.equal(mails.length, 1, "the same job twice");
  assert.equal((await s.link(token, { email: "dee@example.com", ref: "job-2" })).status, 409, "asked recently");
  await runDue(s.env, s.db, at(61));
  assert.equal(mails.length, 2);
  assert.match(mails[1].subject, /Ark Bagels/);

  assert.equal((await s.link("0".repeat(32), { email: "a@b.co" })).status, 404);
  await s.adm({ action: "fresh_link", id });
  assert.equal((await s.link(token)).status, 404, "the old link stops working");
});

test("opting out of one business doesn't affect another", async () => {
  const s = await setup();
  const { token } = await s.client();
  await s.link(token, { name: "Tim", email: "tim@example.com" });
  await s.hit(stop, "Post", s.asks()[0].token);
  await s.adm({ action: "paid", projectId: "p1" });
  assert.equal(mails.length, 2);
});

test("a paused business holds its emails; a failing email is retried, then given up", async () => {
  const s = await setup();
  await s.adm({ action: "paid", projectId: "p1" });
  await s.adm({ action: "save", id: "swft", active: false });
  await runDue(s.env, s.db, at(10));
  assert.equal(mails.length, 1);
  await s.adm({ action: "save", id: "swft", active: true });
  mailOk = false;
  await runDue(s.env, s.db, at(10));
  assert.equal(s.asks()[0].tries, 1);
  mailOk = true;
  await runDue(s.env, s.db, at(16));
  assert.equal(mails.length, 2);
  mailOk = false;
  for (let i = 0; i < 6; i++) await runDue(s.env, s.db, at(8 * DAY + i * 200));
  assert.deepEqual([s.asks()[0].step, s.asks()[0].stop_reason], ["stopped", "email failed"]);
});

test("two runs at the same moment send one email", async () => {
  const s = await setup();
  await s.adm({ action: "paid", projectId: "p1" });
  const now = at(6);
  await Promise.all([runDue(s.env, s.db, now), runDue(s.env, s.db, now), runDue(s.env, s.db, now)]);
  assert.equal(mails.length, 2);
});

test("settings: only Google links and our own sending domain; wording falls back to the default", async () => {
  const s = await setup();
  assert.equal((await s.adm({ action: "save", id: "swft", reviewUrl: "https://evil.example/g.page" })).status, 400);
  assert.equal((await s.adm({ action: "save", id: "swft", fromEmail: "x@gmail.com" })).status, 400);
  assert.equal((await s.adm({ action: "save", id: "swft", remindDays: "" })).status, 400);
  const b = (await s.adm({ action: "save", id: "swft", remindDays: "0", copy: { ask_subject: "Quick favor?", ask_body: "" } })).data.business;
  assert.deepEqual([b.remindDays, b.copy.ask_subject], [0, "Quick favor?"]);
  assert.match(b.copy.ask_body, /Do you mind leaving/);
  await s.adm({ action: "paid", projectId: "p1" });
  await runDue(s.env, s.db, at(6));
  assert.equal(s.asks()[0].step, "done", "no follow-up when it's off");
  for (const ok of [GOOGLE, "https://share.google/abc", "https://search.google.com/local/writereview?placeid=x"]) assert.ok(cleanReviewUrl(ok));
  for (const bad of ["http://g.page/r/x", "https://google.com.evil.example", "https://notgoogle.com", "javascript:alert(1)"]) assert.equal(cleanReviewUrl(bad), null);
});

test("names from a form can't carry links or markup", async () => {
  assert.deepEqual(["Maria Lopez", "José", "O’Neil", "", "evil.com", "<b>", "https://x.y"].map(firstName), ["Maria", "José", "O’Neil", "there", "there", "there", "there"]);
  const s = await setup();
  const { token } = await s.client({ name: "A & B <Co>", fromName: 'A "B" <x@y.z>' });
  await s.link(token, { name: "<img>", email: "z@example.com" });
  assert.match(mails[0].html, /Hi there/);
  assert.match(mails[0].html, /A &amp; B &lt;Co&gt;/);
  assert.equal(mails[0].from, '"A B x@y.z" <reviews@swftstudios.com>');
});

test("only an admin on our own pages can use the admin side", async () => {
  const s = await setup();
  assert.equal((await s.adm(null, { who: "client" })).status, 403);
  assert.equal((await s.adm({ action: "paid", projectId: "p1" }, { who: "client" })).status, 403);
  assert.equal((await s.adm({ action: "paid", projectId: "p1" }, { origin: "https://evil.example" })).status, 403);
  assert.equal(mails.length, 0);
});
