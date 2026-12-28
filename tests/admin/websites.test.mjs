import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createSession } from "../../functions/_lib/portal-db.js";
import { EDITOR_SITES } from "../../functions/_lib/site-editor.js";
import { canFrame, checkWebsite, cleanUrl } from "../../functions/_lib/websites.js";
import * as api from "../../functions/api/admin/websites.js";

const ORIGIN = "https://www.swftstudios.com";
const EVO = Object.keys(EDITOR_SITES)[0];

async function setup({ migrate = true } = {}) {
  const sql = new DatabaseSync(":memory:");
  for (const f of ["0001_portal.sql", ...(migrate ? ["0012_websites.sql"] : [])]) sql.exec(readFileSync(new URL(`../../migrations/${f}`, import.meta.url), "utf8"));
  const stmt = (q, p = []) => ({
    bind: (...x) => stmt(q, x),
    run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...p).changes) } }),
    first: async () => sql.prepare(q).get(...p) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...p) }),
  });
  const db = { prepare: (q) => stmt(q) };
  sql.exec("INSERT INTO users(id,email) VALUES ('u-admin','elombe@swftstudios.com'),('u-client','client@example.com')");
  if (migrate) sql.prepare("INSERT INTO websites(id,name,url,platform,status,project_id,sort) VALUES ('evo','Evo','https://evolivepro.com','cloudflare','shown',?,1),('b','B site','https://b.example','webflow','review',NULL,2)").run(EVO);
  const env = { DB: db, EVO_EDITOR: {} };
  const sid = { admin: await createSession(db, "u-admin"), client: await createSession(db, "u-client") };
  const call = async (who, body, { query = "", origin = ORIGIN } = {}) => {
    const headers = { ...(who ? { Cookie: `swft_portal_session=${sid[who]}` } : {}), ...(body && origin ? { Origin: origin } : {}) };
    const res = await api[body ? "onRequestPost" : "onRequestGet"]({ env, request: new Request(`${ORIGIN}/api/admin/websites${query}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) }) });
    return { status: res.status, data: await res.json() };
  };
  return { env, call };
}

test("only an admin can see or change the list", async () => {
  const { call } = await setup();
  assert.equal((await call(null)).status, 401);
  assert.equal((await call("client")).status, 403);
  const add = { action: "add", name: "X", url: "x.example", platform: "other" };
  assert.equal((await call("client", add)).status, 403);
  assert.equal((await call("admin", add, { origin: "https://evil.example" })).status, 403);
  assert.equal((await call("admin")).data.sites.length, 2);
});

test("only a site with a connected editor is marked editable", async () => {
  const { env, call } = await setup();
  assert.deepEqual((await call("admin")).data.sites.map((s) => s.editable), [true, false]);
  delete env.EVO_EDITOR;
  assert.deepEqual((await call("admin")).data.sites.map((s) => s.editable), [false, false]);
});

test("add, hide, and adding a hidden site again brings the same one back", async () => {
  const { call } = await setup();
  const id = (await call("admin", { action: "add", name: "New", url: "http://New.example/", platform: "shopify" })).data.id;
  const get = async () => (await call("admin")).data.sites.find((s) => s.id === id);
  assert.equal((await get()).url, "https://new.example");
  assert.equal((await call("admin", { action: "status", id, status: "hidden" })).status, 200);
  assert.equal((await get()).status, "hidden");
  assert.equal((await call("admin", { action: "add", name: "New 2", url: "new.example", platform: "webflow" })).data.id, id);
  assert.equal((await get()).status, "shown");
});

test("bad input is refused", async () => {
  const { call } = await setup();
  for (const b of [{ action: "add", name: "", url: "a.example", platform: "other" }, { action: "add", name: "A", url: "nope", platform: "other" }, { action: "add", name: "A", url: "a.example", platform: "wix" }, { action: "status", id: "b", status: "gone" }, { action: "x" }, []]) {
    assert.equal((await call("admin", b)).status, 400, JSON.stringify(b));
  }
  assert.equal((await call("admin", { action: "status", id: "zzz", status: "hidden" })).status, 404);
  assert.equal((await call("admin", null, { query: "?check=zzz" })).status, 404);
});

test("addresses: public domains only", () => {
  assert.equal(cleanUrl("www.example.com/shop/?a=1#b"), "https://www.example.com/shop");
  for (const bad of ["localhost", "127.0.0.1", "http://[::1]/", "https://a:b@example.com", "https://example.com:8080", "javascript:alert(1)", "printer.local", "ftp://example.com", ""]) assert.equal(cleanUrl(bad), null, bad);
});

test("knows when a site refuses to be framed, and when it can't tell", async () => {
  const h = (o) => new Headers(o);
  assert.equal(canFrame(h({})), true);
  assert.equal(canFrame(h({ "x-frame-options": "SAMEORIGIN" })), false);
  assert.equal(canFrame(h({ "content-security-policy": "default-src 'self'; frame-ancestors 'self'" })), false);
  assert.equal(canFrame(h({ "content-security-policy": "frame-ancestors 'self' https://www.swftstudios.com" })), true);
  assert.deepEqual(await checkWebsite("https://x.example", async () => { throw new Error("down"); }), { status: 0, frameable: null });
});

test("before the migration, the tab says what is missing", async () => {
  const { call } = await setup({ migrate: false });
  const r = await call("admin");
  assert.equal(r.status, 500);
  assert.match(r.data.error, /0012/);
});
