import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createSession } from "../../functions/_lib/portal-db.js";
import { EDITOR_SITES } from "../../functions/_lib/site-editor.js";
import * as api from "../../functions/api/portal/site-editor.js";

const ORIGIN = "https://www.swftstudios.com";
const EVO = Object.keys(EDITOR_SITES)[0];
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

function wrap(sql) {
  const stmt = (query, params = []) => ({
    bind: (...p) => stmt(query, p),
    run: async () => sql.prepare(query).run(...params),
    first: async () => sql.prepare(query).get(...params) ?? null,
    all: async () => ({ results: sql.prepare(query).all(...params) }),
  });
  return { prepare: (q) => stmt(q), raw: sql };
}

async function setup() {
  const sql = new DatabaseSync(":memory:");
  for (const f of ["0001_portal.sql", "0002_admin_notes.sql", "0004_project_progress.sql"]) sql.exec(read(`../../migrations/${f}`));
  const db = wrap(sql);
  for (const [id, email] of [["u-admin", "elombe@swftstudios.com"], ["u-tim", "tim@example.com"], ["u-b", "b@example.com"]]) sql.prepare("INSERT INTO users(id,email) VALUES (?,?)").run(id, email);
  sql.prepare("INSERT INTO projects(id,user_id,tier_id,status) VALUES (?,'u-tim','custom','paid')").run(EVO);
  sql.prepare("INSERT INTO projects(id,user_id,tier_id,status) VALUES ('p-b','u-b','custom','paid')").run();
  const ed = new DatabaseSync(":memory:");
  ed.exec("CREATE TABLE tickets (hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at INTEGER NOT NULL)");
  const env = { DB: db, EVO_EDITOR: wrap(ed) };
  const sid = {};
  for (const u of ["admin", "tim", "b"]) sid[u] = await createSession(db, "u-" + u);
  const call = async (method, who, { origin = ORIGIN, query = "" } = {}) => {
    const headers = { ...(who ? { Cookie: `swft_portal_session=${sid[who]}` } : {}), ...(origin && method === "POST" ? { Origin: origin } : {}) };
    const res = await api["onRequest" + (method === "GET" ? "Get" : "Post")]({ env, request: new Request(`${ORIGIN}/api/portal/site-editor${query}`, { method, headers }) });
    return { status: res.status, data: await res.json() };
  };
  return { env, ed, call };
}

test("a client opens their own site's editor with a short one-time ticket", async () => {
  const s = await setup();
  assert.deepEqual((await s.call("GET", "tim")).data.site, { host: "evolivepro.com" });
  const { data } = await s.call("POST", "tim");
  const m = /^https:\/\/evolivepro\.com\/__edit\/enter\?ticket=([a-f0-9]{64})$/.exec(data.url);
  const row = s.ed.prepare("SELECT * FROM tickets").get();
  assert.equal(row.hash, createHash("sha256").update(m[1]).digest("hex"));
  assert.equal(row.email, "tim@example.com");
  assert.ok(row.expires_at > Date.now() && row.expires_at <= Date.now() + 120000);
});

test("nobody else gets in: signed out, another client, another client naming the project, another site", async () => {
  const s = await setup();
  assert.equal((await s.call("POST", null)).status, 401);
  assert.equal((await s.call("GET", "b")).data.site, null);
  assert.equal((await s.call("POST", "b")).status, 404);
  assert.equal((await s.call("POST", "b", { query: "?project=" + EVO })).status, 404);
  assert.equal((await s.call("POST", "tim", { origin: "https://evil.example" })).status, 403);
  assert.equal((await s.call("POST", "tim", { origin: null })).status, 403);
  assert.equal(s.ed.prepare("SELECT count(*) n FROM tickets").get().n, 0);
});

test("the owner can open a client's editor from the preview", async () => {
  const s = await setup();
  assert.equal((await s.call("POST", "admin")).status, 404);
  assert.equal((await s.call("POST", "admin", { query: "?project=" + EVO })).status, 200);
  assert.equal((await s.call("POST", "admin", { query: "?project=constructor" })).status, 404);
});

test("until the database is bound, the card just stays hidden", async () => {
  const s = await setup();
  delete s.env.EVO_EDITOR;
  assert.equal((await s.call("GET", "tim")).data.site, null);
});
