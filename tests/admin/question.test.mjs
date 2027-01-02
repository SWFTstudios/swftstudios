import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createSession } from "../../functions/_lib/portal-db.js";
import { onRequestPost } from "../../functions/api/portal/question.js";

const ORIGIN = "https://www.swftstudios.com";

async function setup(t, { resend = 200, slack } = {}) {
  const sql = new DatabaseSync(":memory:");
  for (const f of ["0001_portal.sql", "0002_admin_notes.sql", "0004_project_progress.sql"]) sql.exec(readFileSync(new URL(`../../migrations/${f}`, import.meta.url), "utf8"));
  const stmt = (query, params = []) => ({
    bind: (...p) => stmt(query, p),
    run: async () => sql.prepare(query).run(...params),
    first: async () => sql.prepare(query).get(...params) ?? null,
    all: async () => ({ results: sql.prepare(query).all(...params) }),
  });
  const db = { prepare: (q) => stmt(q) };
  sql.exec("INSERT INTO users(id,email) VALUES ('u-tim','tim@example.com'),('u-new','new@example.com')");
  sql.exec("INSERT INTO projects(id,user_id,tier_id,status,name) VALUES ('p','u-tim','custom','paid','Evo Live Pro website')");
  const sid = { tim: await createSession(db, "u-tim"), new: await createSession(db, "u-new") };
  if (slack) sql.exec("CREATE TABLE request_settings (id INTEGER PRIMARY KEY, slack_webhook TEXT); INSERT INTO request_settings VALUES (1, 'https://hooks.slack.com/services/T0/B0/abc')");
  const mails = [], posts = [];
  t.mock.method(globalThis, "fetch", async (url, init) => { const toSlack = String(url).includes("slack"); (toSlack ? posts : mails).push({ url, ...JSON.parse(init.body) }); if (toSlack) return new Response("ok", { status: slack }); return new Response("{}", { status: resend }); });
  t.mock.method(console, "error", () => {});
  const ask = async (who, question, origin = ORIGIN) => {
    const headers = { ...(who ? { Cookie: `swft_portal_session=${sid[who]}` } : {}), Origin: origin };
    const res = await onRequestPost({ env: { DB: db, RESEND_API_KEY: "test" }, request: new Request(`${ORIGIN}/api/portal/question`, { method: "POST", headers, body: JSON.stringify({ question }) }) });
    return { status: res.status, data: await res.json() };
  };
  return { mails, posts, ask };
}

test("a client's question is emailed to SWFT, and replying answers the client", async (t) => {
  const s = await setup(t);
  assert.deepEqual(await s.ask("tim", " How do I <b>undo</b>?\nThanks "), { status: 200, data: { ok: true } });
  assert.equal(s.mails.length, 1);
  const [m] = s.mails;
  assert.deepEqual(m.to, ["hello@swftstudios.com"]);
  assert.equal(m.reply_to, "tim@example.com");
  assert.equal(m.subject, "Question from Evo Live Pro website");
  assert.ok(m.html.includes("How do I &lt;b&gt;undo&lt;/b&gt;?<br>Thanks"));
});

test("nothing is sent when signed out, without a project, from another site, or when empty", async (t) => {
  const s = await setup(t);
  assert.equal((await s.ask(null, "hi")).status, 401);
  assert.equal((await s.ask("new", "hi")).status, 404);
  assert.equal((await s.ask("tim", "hi", "https://evil.example")).status, 403);
  assert.equal((await s.ask("tim", "   ")).status, 400);
  assert.equal(s.mails.length, 0);
});

test("if the email can't go out, the client is told", async (t) => {
  const s = await setup(t, { resend: 400 });
  const r = await s.ask("tim", "hi");
  assert.equal(r.status, 502);
  assert.match(r.data.error, /didn't send/);
});

test("a question also goes to Slack, and one of the two getting through is enough", async (t) => {
  const s = await setup(t, { slack: 200, resend: 400 });
  assert.equal((await s.ask("tim", "Can <!channel> you help?")).status, 200);
  assert.equal(s.posts.length, 1);
  const post = JSON.stringify(s.posts[0]);
  assert.match(post, /Question from Evo Live Pro website/);
  assert.match(post, /Answer them at tim@example\.com/);
  assert.match(post, /admin\/#clients\/p"/);
  assert.doesNotMatch(s.posts[0].text, /<!channel>/);
});

test("Slack failing doesn't stop the email, and both failing is reported", async (t) => {
  assert.equal((await (await setup(t, { slack: 500 })).ask("tim", "hi")).status, 200);
  t.mock.restoreAll();
  assert.equal((await (await setup(t, { slack: 500, resend: 400 })).ask("tim", "hi")).status, 502);
});
