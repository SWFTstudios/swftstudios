import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createSession } from "../../functions/_lib/portal-db.js";
import * as portal from "../../functions/api/portal/requests.js";
import * as admin from "../../functions/api/admin/requests.js";
import * as proof from "../../functions/api/portal/proof.js";

const ORIGIN = "https://www.swftstudios.com";
const HOOK = "https://hooks.slack.com/services/T000/B000/abc123";
const realFetch = globalThis.fetch;
let calls, slackOk, mailOk;
beforeEach(() => {
  calls = []; slackOk = true; mailOk = true;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response("ok", { status: (String(url).includes("slack") ? slackOk : mailOk) ? 200 : 400 });
  };
});
afterEach(() => { globalThis.fetch = realFetch; });
const mails = (to) => calls.filter((c) => c.url.includes("resend") && c.body.to.includes(to));

async function setup() {
  const sql = new DatabaseSync(":memory:");
  for (const f of ["0001_portal.sql", "0009_email_prefs_notifications.sql", "0012_websites.sql", "0013_change_requests.sql"]) {
    try { sql.exec(readFileSync(new URL(`../../migrations/${f}`, import.meta.url), "utf8")); } catch (e) { if (!f.startsWith("0009")) throw e; }
  }
  sql.exec("CREATE TABLE IF NOT EXISTS email_prefs (email TEXT PRIMARY KEY COLLATE NOCASE, token TEXT NOT NULL UNIQUE, off TEXT NOT NULL DEFAULT '', all_off INTEGER NOT NULL DEFAULT 0, created_at TEXT, updated_at TEXT)");
  const stmt = (q, p = []) => ({
    bind: (...x) => stmt(q, x),
    run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...p).changes) } }),
    first: async () => sql.prepare(q).get(...p) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...p) }),
  });
  const db = { prepare: (q) => stmt(q) };
  sql.exec(`INSERT INTO users(id,email) VALUES ('u-admin','elombe@swftstudios.com'),('u-client','client@example.com');
    INSERT INTO projects(id,user_id,tier_id,status) VALUES ('p1','u-client','custom','paid');
    INSERT INTO websites(id,name,url,project_id) VALUES ('evo','Evo Live Pro','https://evolivepro.com','p1'),('b','B site','https://b.example',NULL)`);
  const store = new Map();
  const FILES = { put: async (k, v) => { store.set(k, v); }, get: async (k) => (store.has(k) ? { body: store.get(k) } : null), delete: async (k) => { store.delete(k); } };
  const env = { DB: db, FILES, RESEND_API_KEY: "re_test" };
  const sid = { admin: await createSession(db, "u-admin"), client: await createSession(db, "u-client") };
  const call = async (mod, path, { who, token, body, origin = ORIGIN } = {}) => {
    const headers = { ...(who ? { Cookie: `swft_portal_session=${sid[who]}` } : {}), ...(token ? { "X-Request-Link": token } : {}), ...(body && origin ? { Origin: origin } : {}) };
    const request = new Request(ORIGIN + path, { method: body ? "POST" : "GET", headers, body: body instanceof FormData ? body : body && JSON.stringify(body) });
    const res = await mod[body ? "onRequestPost" : "onRequestGet"]({ env, request });
    const type = res.headers.get("Content-Type") || "";
    return { status: res.status, headers: res.headers, data: type.includes("json") ? await res.json() : null };
  };
  const adm = (body, opts) => call(admin, "/api/admin/requests", { who: "admin", body, ...opts });
  const token = async (websiteId, fresh) => (await adm({ action: "link", websiteId, fresh })).data.link.split("#c=")[1];
  const ask = async (tok, over = {}, files = [], opts = {}) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ name: "Dee", email: "dee@example.com", body: "Change Friday hours", page: "Contact", submissionId: "abcdef123456", ...over })) fd.append(k, v);
    files.forEach((f) => fd.append("file", f));
    return call(portal, "/api/portal/requests", { token: tok, body: fd, ...opts });
  };
  return { sql, store, env, call, adm, token, ask };
}
const png = (name = "a.png") => new File([new Uint8Array([1, 2, 3])], name, { type: "image/png" });

test("a client's request is saved, posted to Slack, emailed to SWFT and confirmed to the client", async () => {
  const s = await setup();
  assert.equal((await s.adm({ action: "slack", webhook: HOOK })).data.slack, true);
  const t = await s.token("evo");
  calls = [];
  const r = await s.ask(t, { body: "Change <!channel> hours" }, [png()]);
  assert.equal(r.status, 200);
  assert.equal(r.data.requests[0].label, "Received");
  const slack = calls.filter((c) => c.url === HOOK);
  assert.equal(slack.length, 1);
  assert.doesNotMatch(slack[0].body.text, /<!channel>/);
  assert.ok(slack[0].body.blocks.every((b) => !b.text || b.text.type === "plain_text"));
  assert.match(JSON.stringify(slack[0].body), /admin\/#requests\/[a-f0-9]{24}/);
  assert.equal(mails("hello@swftstudios.com").length, 1);
  assert.equal(mails("dee@example.com").length, 1);
  assert.doesNotMatch(mails("hello@swftstudios.com")[0].body.html, /<!channel>/);
  assert.equal((await s.adm()).data.requests[0].files.length, 1);
});

test("Slack being down or not connected never loses a request", async () => {
  const s = await setup();
  const t = await s.token("evo");
  assert.equal((await s.ask(t)).status, 200);
  await s.adm({ action: "slack", webhook: HOOK });
  slackOk = false;
  assert.equal((await s.ask(t, { submissionId: "second-one-1" })).status, 200);
  assert.equal((await s.adm()).data.requests.length, 2);
});

test("sending the same request twice saves and alerts once", async () => {
  const s = await setup();
  const t = await s.token("evo");
  await s.ask(t, {}, [png()]); const n = calls.length;
  await s.ask(t, {}, [png()]);
  assert.equal(calls.length, n);
  assert.equal(s.sql.prepare("SELECT COUNT(*) n FROM change_requests").get().n, 1);
  assert.equal(s.store.size, 1);
});

test("a link only opens its own website, and a replaced link stops working", async () => {
  const s = await setup();
  const evo = await s.token("evo"), b = await s.token("b");
  await s.ask(evo);
  assert.equal((await s.call(portal, "/api/portal/requests", { token: b })).data.requests.length, 0);
  assert.equal(await s.token("evo"), evo);
  const fresh = await s.token("evo", true);
  assert.notEqual(fresh, evo);
  assert.equal((await s.call(portal, "/api/portal/requests", { token: evo })).status, 404);
  assert.equal((await s.ask(evo)).status, 404);
  assert.equal((await s.call(portal, "/api/portal/requests", { token: fresh })).data.requests.length, 1);
  assert.equal((await s.ask(fresh, {}, [], { origin: "https://evil.example" })).status, 403);
  // Nothing private about who asked comes back on the link
  assert.doesNotMatch(JSON.stringify((await s.call(portal, "/api/portal/requests", { token: fresh })).data), /dee@/);
});

test("a signed-in client gets their own website's link; others get nothing", async () => {
  const s = await setup();
  assert.match((await s.call(portal, "/api/portal/requests", { who: "client" })).data.link, /\/portal\/request\.html#c=[a-f0-9]{32}$/);
  assert.equal((await s.call(portal, "/api/portal/requests", { who: "admin" })).data.link, null);
  assert.equal((await s.call(portal, "/api/portal/requests")).status, 401);
});

test("bad input is refused with a plain message", async () => {
  const s = await setup();
  const t = await s.token("evo");
  for (const over of [{ body: "" }, { name: "" }, { email: "nope" }, { submissionId: "x" }]) assert.equal((await s.ask(t, over)).status, 400);
  assert.equal((await s.ask(t, {}, [new File(["x"], "run.exe")])).status, 400);
  assert.equal((await s.ask(t, {}, Array.from({ length: 6 }, () => png()))).status, 400);
  assert.equal(s.store.size, 0);
  for (let i = 0; i < 30; i++) assert.equal((await s.ask(t, { submissionId: `submission-${i}` })).status, 200);
  assert.equal((await s.ask(t, { submissionId: "one-too-many" })).status, 429);
});

test("admin only, same origin only", async () => {
  const s = await setup();
  assert.equal((await s.call(admin, "/api/admin/requests")).status, 401);
  assert.equal((await s.call(admin, "/api/admin/requests", { who: "client" })).status, 403);
  assert.equal((await s.call(admin, "/api/admin/requests", { who: "client", body: { action: "link", websiteId: "evo" } })).status, 403);
  assert.equal((await s.adm({ action: "link", websiteId: "evo" }, { origin: "https://evil.example" })).status, 403);
});

test("the client is only told once, only after it's live, and never on a failed send", async () => {
  const s = await setup();
  await s.ask(await s.token("evo"));
  const id = (await s.adm()).data.requests[0].id;
  const up = (kind) => { const fd = new FormData(); fd.append("id", id); fd.append("kind", kind); fd.append("file", png(kind + ".png")); return s.adm(fd); };
  assert.equal((await up("before")).status, 200);
  assert.equal((await up("after")).status, 200);
  assert.equal((await up("client")).status, 400);
  calls = [];
  for (const status of ["new", "working", "ready"]) {
    await s.adm({ action: "status", id, status });
    assert.equal((await s.adm({ action: "send", id, summary: "Done" })).status, 409);
  }
  assert.equal((await s.adm({ action: "status", id, status: "sent" })).status, 400);
  const pic = (await s.adm()).data.requests[0].files.find((f) => f.kind === "after").id;
  assert.equal((await s.call(proof, `/api/portal/proof?id=${pic}`)).status, 404); // not public until live
  await s.adm({ action: "status", id, status: "published" });
  assert.equal((await s.adm({ action: "send", id, summary: "  " })).status, 400);
  mailOk = false;
  assert.equal((await s.adm({ action: "send", id, summary: "Friday is now <b>9 to 5</b>" })).status, 503);
  assert.equal((await s.adm()).data.requests[0].status, "published");
  mailOk = true; calls = [];
  assert.equal((await s.adm({ action: "send", id, summary: "Friday is now <b>9 to 5</b>" })).status, 200);
  assert.equal((await s.adm({ action: "send", id, summary: "again" })).status, 409);
  const sent = mails("dee@example.com");
  assert.equal(sent.length, 1);
  assert.match(sent[0].body.html, /&lt;b&gt;9 to 5/);
  assert.equal(sent[0].body.html.match(/api\/portal\/proof\?id=/g).length, 2);
  assert.equal((await s.call(proof, `/api/portal/proof?id=${pic}`)).status, 200);
});

test("a file the client sent is never public", async () => {
  const s = await setup();
  await s.ask(await s.token("evo"), {}, [png()]);
  const r = (await s.adm()).data.requests[0];
  await s.adm({ action: "status", id: r.id, status: "published" });
  assert.equal((await s.call(proof, `/api/portal/proof?id=${r.files[0].id}`)).status, 404);
  assert.equal((await s.call(admin, `/api/admin/requests?file=${r.files[0].id}`, { who: "admin" })).status, 200);
  assert.equal((await s.call(admin, `/api/admin/requests?file=${r.files[0].id}`, { who: "client" })).status, 403);
});

test("only a working Slack webhook is saved, and it is never shown again", async () => {
  const s = await setup();
  assert.equal((await s.adm({ action: "slack", webhook: "https://evil.example/services/T/B/c" })).status, 400);
  assert.equal((await s.adm({ action: "slack", webhook: HOOK })).status, 200);
  slackOk = false;
  assert.equal((await s.adm({ action: "slack", webhook: HOOK + "9" })).status, 502);
  assert.equal(s.sql.prepare("SELECT slack_webhook w FROM request_settings").get().w, HOOK);
  const list = (await s.adm()).data;
  assert.equal(list.slack, true);
  assert.doesNotMatch(JSON.stringify(list), /hooks\.slack/);
  await s.adm({ action: "slack", webhook: "" });
  assert.equal((await s.adm()).data.slack, false);
});

test("a signed-in client gets their own website and what they asked for; only admins can look at another project", async () => {
  const s = await setup();
  await s.ask(await s.token("evo"));
  const get = (who, q = "") => s.call(portal, `/api/portal/requests${q}`, { who });
  const mine = (await get("client")).data;
  assert.deepEqual(mine.site, { name: "Evo Live Pro", url: "https://evolivepro.com", thumb: null });
  assert.equal(mine.requests[0].label, "Received");
  assert.deepEqual((await get("admin", "?project=p1")).data, mine);
  assert.equal((await get("admin")).data.link, null);
  s.sql.exec("INSERT INTO users(id,email) VALUES ('u-2','two@example.com'); INSERT INTO projects(id,user_id,tier_id,status) VALUES ('p2','u-2','custom','paid'); UPDATE websites SET project_id = 'p2' WHERE id = 'b'");
  assert.equal((await get("client", "?project=p2")).data.site.name, "Evo Live Pro");
});
