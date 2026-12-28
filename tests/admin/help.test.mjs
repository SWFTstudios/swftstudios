import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import vm from "node:vm";
import { createSession } from "../../functions/_lib/portal-db.js";
import * as api from "../../functions/api/portal/help.js";

const ORIGIN = "https://www.swftstudios.com";
const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const help = JSON.parse(read("data/portal-help.json"));

let sent, status, realFetch;
beforeEach(() => {
  sent = []; status = 200; realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://api.resend.com/emails");
    if (status !== 200) return new Response("{}", { status });
    sent.push({ ...JSON.parse(init.body), key: init.headers["Idempotency-Key"] });
    return Response.json({ id: "em_1" });
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

async function setup() {
  const sql = new DatabaseSync(":memory:");
  for (const f of ["0001_portal", "0004_project_progress"]) sql.exec(read(`migrations/${f}.sql`));
  const stmt = (q, p = []) => ({
    bind: (...x) => stmt(q, x),
    run: async () => sql.prepare(q).run(...p),
    first: async () => sql.prepare(q).get(...p) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...p) }),
  });
  const db = { prepare: (q) => stmt(q) };
  sql.exec("INSERT INTO users(id,email) VALUES ('u-tim','tim@example.com'),('u-new','new@example.com')");
  sql.exec("INSERT INTO projects(id,user_id,tier_id,status,name) VALUES ('p','u-tim','custom','paid','Tim site')");
  const sid = { tim: await createSession(db, "u-tim"), new: await createSession(db, "u-new") };
  return async (who, body, origin = ORIGIN) => {
    const headers = { ...(who && { Cookie: `swft_portal_session=${sid[who]}` }), ...(origin && { Origin: origin }) };
    const res = await api.onRequestPost({ env: { DB: db, RESEND_API_KEY: "re_test" }, request: new Request(`${ORIGIN}/api/portal/help`, { method: "POST", headers, body: JSON.stringify(body) }) });
    return { status: res.status, data: await res.json() };
  };
}

test("a client's question reaches the SWFT inbox and a reply goes to the client", async () => {
  const ask = await setup();
  assert.equal((await ask("tim", { question: "Can you add <b>prom</b> photos?", topic: "How do I change a photo?" })).data.ok, true);
  assert.deepEqual(sent[0].to, ["hello@swftstudios.com"]);
  assert.equal(sent[0].reply_to, "tim@example.com");
  assert.equal(sent[0].subject, "Client question: Tim site");
  assert.match(sent[0].html, /add &lt;b&gt;prom&lt;\/b&gt; photos/);
  assert.match(sent[0].html, /How do I change a photo\?/);
  await ask("tim", { question: "Can you add <b>prom</b> photos?", topic: "How do I change a photo?" });
  assert.equal(sent[1].key, sent[0].key);
  assert.equal((await ask("new", { question: "Where do I start?" })).data.ok, true);
});

test("signed out, another site, and empty questions send nothing", async () => {
  const ask = await setup();
  assert.equal((await ask(null, { question: "Hello there" })).status, 401);
  assert.equal((await ask("tim", { question: "Hello there" }, "https://evil.example")).status, 403);
  assert.equal((await ask("tim", { question: "Hello there" }, null)).status, 403);
  assert.equal((await ask("tim", { question: "  " })).status, 400);
  assert.equal((await ask("tim", null)).status, 400);
  assert.equal(sent.length, 0);
});

test("when the email fails the client is told, with an address to use instead", async (t) => {
  t.mock.method(console, "error", () => {});
  const ask = await setup();
  status = 400;
  const r = await ask("tim", { question: "Hello there" });
  assert.equal(r.status, 503);
  assert.match(r.data.error, /hello@swftstudios\.com/);
});

test("everything help points at is really on the dashboard", () => {
  const page = read("portal/dashboard.html") + read("js/portal-help.js");
  const spots = [...help.topics.filter((t) => t.target), ...help.tour];
  for (const s of spots) {
    if (s.target === "[data-swft-search-open]") { assert.match(read("js/swft-nav.js"), /data-swft-search-open/); continue; }
    for (const part of s.target.split(" ")) {
      const name = part.slice(1);
      assert.ok(part[0] === "#" ? page.includes(`id="${name}"`) || page.includes(`id = "${name}"`) : new RegExp(`class="[^"]*\\b${name}\\b`).test(page), `${s.target} is missing`);
    }
    assert.ok(s.tip, `${s.target} has no tip`);
  }
  assert.equal(new Set(help.topics.map((t) => t.id)).size, help.topics.length);
});

test("questions in a client's own words find the right answer first", () => {
  const window = {};
  vm.runInNewContext(read("js/portal-help.js"), { window });
  const first = (q) => window.SWFTHelp.find(help.topics, q)[0]?.id;
  for (const [q, id] of [
    ["how do i edit my site", "edit"], ["I need to fix a typo", "edit"], ["change my prices", "edit"],
    ["swap a picture", "photos"], ["upload a new photo to my website", "photos"], ["undo a mistake", "undo"],
    ["my change isn't live", "not-showing"], ["when does my site launch", "when"], ["what step are we on", "progress"],
    ["send you my logo", "files"], ["how much traffic am I getting", "visitors"], ["where's my invoice", "billing"],
    ["forgot my password", "password"], ["stop the emails", "emails"], ["how do i log in again", "get-back"], ["add a new page", "cant-click"],
  ]) assert.equal(first(q), id, q);
  assert.equal(first("zebra"), undefined);
  assert.equal(first("how do I"), undefined);
});
