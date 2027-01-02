import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createSession } from "../../functions/_lib/portal-db.js";
import { BOTS, checkSite, clientReport, fromLighthouse, parseRobots, readPage, robotAllowed, topFixes } from "../../functions/_lib/site-health.js";
import * as admin from "../../functions/api/admin/health.js";
import * as portal from "../../functions/api/portal/health.js";

const ORIGIN = "https://www.swftstudios.com";
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const WORDS = "We fix roofs in Jersey City. ".repeat(40);
const GOOD = `<!doctype html><html lang="en"><head><title>Roof repair in Jersey City | Ark</title><meta name="description" content="Ark fixes and replaces roofs in Jersey City and Hoboken, with clear prices and a five year promise."><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="canonical" href="/"><meta property="og:image" content="/share.jpg"><script type="application/ld+json">{"@type":"LocalBusiness"}</script></head><body><h1>Roofs that <em>last</em></h1><p>${WORDS}</p><img src="/a.jpg" alt=""><a href="/about">About</a><form><label>Email <input name="email"></label></form></body></html>`;
const SAFE = { "content-type": "text/html", "strict-transport-security": "max-age=1", "x-content-type-options": "nosniff", "x-frame-options": "DENY" };

/** A pretend website. routes: path -> [status, body, headers] */
function web({ home = GOOD, robots = "User-agent: *\nAllow: /\nSitemap: https://ark.example/sitemap.xml", routes = {}, headers = SAFE, seen = [] } = {}) {
  return async (input, init = {}) => {
    const u = new URL(String(input)); seen.push(u.href);
    const reply = (status, body, h) => { const r = new Response(body, { status, headers: h }); Object.defineProperty(r, "url", { value: u.href }); return r; };
    if (routes[u.pathname]) return reply(...routes[u.pathname]);
    if (u.protocol === "http:") return reply(301, null, { location: "https://ark.example/" });
    if (u.pathname === "/") return reply(200, home, headers);
    if (u.pathname === "/robots.txt") return robots == null ? reply(404, "", {}) : reply(200, robots, { "content-type": "text/plain" });
    if (u.pathname === "/sitemap.xml") return reply(200, "<urlset><url><loc>https://ark.example/</loc></url></urlset>", {});
    if (["/about", "/share.jpg", "/a.jpg"].includes(u.pathname)) return reply(200, init.method === "HEAD" ? null : "ok", { "content-length": "1000" });
    return reply(404, "no", {});
  };
}
const check = (o) => checkSite("https://ark.example", { fetch: web(o) });
const status = (r, id) => r.areas.flatMap((a) => a.checks).find((c) => c.id === id)?.status;

test("robots.txt: named groups win, longest rule wins, Allow wins a tie", () => {
  const r = parseRobots("User-agent: *\nDisallow: /private\n\nUser-agent: GPTBot\nUser-agent: CCBot\nDisallow: / # no\n\nUser-agent: Bingbot\nDisallow: /\nAllow: /\n");
  assert.equal(robotAllowed(r, "Googlebot"), true);
  assert.equal(robotAllowed(r, "Googlebot", "/private/x"), false);
  assert.equal(robotAllowed(r, "gptbot"), false);
  assert.equal(robotAllowed(r, "CCBot"), false);
  assert.equal(robotAllowed(r, "Bingbot"), true);
  assert.equal(robotAllowed(parseRobots("User-agent: *\nDisallow:"), "Googlebot"), true, "an empty Disallow allows everything");
  assert.equal(robotAllowed(parseRobots("User-agent: *\nDisallow: /*.pdf$"), "Googlebot", "/a.pdf"), false);
  assert.equal(robotAllowed(parseRobots("User-agent: Googlebot\nDisallow: /"), "Applebot"), false, "Applebot follows Googlebot's rules when it has none");
});

test("reading a page: awkward but valid HTML", () => {
  const p = readPage(`<html lang=en><head><title>A &amp; B</title><meta content='x > y' name=description></head><body><!-- <h1>no</h1> --><script>document.write("<h1>no</h1><img src=x>")</script><h1 aria-label="Snow"><svg></svg></h1><label for=e>Email</label><input id=e><input type=hidden name=h><input name=trap aria-hidden="true"><input placeholder="no label"><img src=a><a href="#x">x</a><a href="/b?q=1#y">b</a><a href="https://other.example/">o</a></body></html>`, "https://www.ark.example/");
  assert.deepEqual([p.title, p.description, p.lang, p.h1s], ["A & B", "x > y", "en", ["Snow"]]);
  assert.deepEqual([p.fields, p.bare, p.images, p.noAlt], [2, 1, 1, 1]);
  assert.deepEqual(p.links, ["https://www.ark.example/b"]);
});

test("a healthy site scores 100 and stays inside the request limit", async () => {
  const seen = [], many = GOOD.replace("</body>", Array.from({ length: 60 }, (_, i) => `<a href="/p${i}">p</a><script src="/s${i}.js"></script>`).join("") + "</body>");
  const r = await check();
  assert.deepEqual(r.areas.flatMap((a) => a.checks).filter((c) => c.status === "fail" || c.status === "warn"), []);
  assert.equal(r.score, 100);
  assert.deepEqual(topFixes(r), []);
  await check({ home: many, seen });
  assert.ok(seen.length < 50, `${seen.length} requests`);
});

test("what goes wrong is found", async () => {
  const r = await check({
    home: `<html><head><title>Hi</title></head><body><div id="root"></div><img src="http://x.example/a.png"><a href="/gone">x</a><input></body></html>`,
    robots: "User-agent: OAI-SearchBot\nDisallow: /\n\nUser-agent: GPTBot\nDisallow: /", headers: { "content-type": "text/html" },
  });
  for (const id of ["h1", "description", "links", "words", "mixed", "phone", "labels", "alt"]) assert.equal(status(r, id), "fail", id);
  for (const id of ["title", "door", "hsts", "canonical", "share"]) assert.equal(status(r, id), "warn", id);
  assert.equal(r.bots.find((b) => b.token === "GPTBot").allowed, false);
  assert.match(topFixes(r, 20).find((f) => f.id === "links").fix, /\/gone/);
});

test("AI training is the owner's choice: it never costs points", async () => {
  const names = BOTS.filter((b) => b.kind === "training").map((b) => `User-agent: ${b.token}`).join("\n");
  assert.equal((await check({ robots: `${names}\nDisallow: /\n\nUser-agent: *\nAllow: /` })).score, 100);
  const signal = await check({ robots: "User-agent: *\nContent-Signal: search=yes, ai-train=no\nAllow: /" });
  assert.ok(signal.bots.filter((b) => b.kind === "training").every((b) => !b.allowed));
  assert.ok(signal.bots.filter((b) => b.kind === "search").every((b) => b.allowed));
});

test("hidden from Google can't look healthy, and a dead site says so", async () => {
  const r = await check({ headers: { ...SAFE, "x-robots-tag": "noindex" } });
  assert.equal(status(r, "index"), "fail");
  assert.ok(r.score <= 50);
  const dead = await checkSite("https://ark.example", { fetch: async () => { throw new Error("no"); } });
  assert.deepEqual([dead.down, dead.score], [true, 0]);
  assert.equal((await check({ routes: { "/": [522, "", {}] } })).down, true);
});

test("the phone speed test replaces the quick check", async () => {
  const lhr = { categories: { performance: { score: 0.41 }, accessibility: { score: 0.95, auditRefs: [] } }, audits: { "largest-contentful-paint": { numericValue: 6100 }, "total-blocking-time": { numericValue: 90 } } };
  const r = await checkSite("https://ark.example", { fetch: web(), lighthouse: fromLighthouse(lhr, "google") });
  assert.equal(r.areas.find((a) => a.id === "speed").score, 41);
  assert.deepEqual([status(r, "main"), status(r, "busy"), r.speedFrom], ["fail", "pass", "google"]);
  const quota = await checkSite("https://ark.example", { pageSpeedKey: "k", fetch: async (u, i) => (String(u).includes("googleapis") ? new Response("{}", { status: 429 }) : web()(u, i)) });
  assert.equal(quota.speedFrom, "basic", "Google being busy doesn't break the check");
});

async function setup({ table = true } = {}) {
  const sql = new DatabaseSync(":memory:");
  for (const f of ["0001_portal.sql", "0012_websites.sql", ...(table ? ["0016_site_health.sql"] : [])]) sql.exec(readFileSync(new URL(`../../migrations/${f}`, import.meta.url), "utf8"));
  const stmt = (q, p = []) => ({
    bind: (...x) => stmt(q, x),
    run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...p).changes) } }),
    first: async () => sql.prepare(q).get(...p) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...p) }),
  });
  const db = { prepare: (q) => stmt(q) };
  sql.exec(`INSERT INTO users(id,email) VALUES ('u-admin','elombe@swftstudios.com'),('u-ark','ark@example.com'),('u-bob','bob@example.com');
    INSERT INTO projects(id,user_id,tier_id,status) VALUES ('p-ark','u-ark','custom','paid'),('p-bob','u-bob','custom','paid');
    INSERT INTO websites(id,name,url,project_id) VALUES ('ark','Ark','https://ark.example','p-ark'),('bob','Bob','https://bob.example','p-bob')`);
  const env = { DB: db }, sid = {};
  for (const [k, id] of [["admin", "u-admin"], ["ark", "u-ark"], ["bob", "u-bob"]]) sid[k] = await createSession(db, id);
  const call = async (api, who, body, query = "", origin = ORIGIN) => {
    const headers = { ...(who ? { Cookie: `swft_portal_session=${sid[who]}` } : {}), ...(body ? { Origin: origin } : {}) };
    const res = await api[body ? "onRequestPost" : "onRequestGet"]({ env, request: new Request(`${ORIGIN}/api/x${query}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) }) });
    return { status: res.status, data: await res.json() };
  };
  return { sql, call };
}

test("only an admin can check sites or read full reports", async () => {
  const { call } = await setup();
  globalThis.fetch = async () => { throw new Error("nothing should be fetched"); };
  for (const [who, code] of [[null, 401], ["ark", 403]]) {
    assert.equal((await call(admin, who)).status, code);
    assert.equal((await call(admin, who, { action: "check", id: "ark" })).status, code);
  }
  assert.equal((await call(admin, "admin", { action: "check", id: "ark" }, "", "https://evil.example")).status, 403);
  assert.equal((await call(admin, "admin", { action: "try", url: "http://127.0.0.1" })).status, 400);
});

test("a client sees nothing until it's turned on, then only their own site, without the technical fixes", async () => {
  const { call } = await setup();
  globalThis.fetch = web({ home: GOOD.replace(/<h1>.*<\/h1>/, "") });
  for (const id of ["ark", "bob"]) assert.equal((await call(admin, "admin", { action: "check", id })).data.saved, true);
  assert.equal((await call(portal, null)).status, 401);
  assert.equal((await call(portal, "ark")).data.client, null);
  assert.ok((await call(admin, "admin", null, "?project=p-ark")).data.client, "the owner can preview it");

  await call(admin, "admin", { action: "share", id: "ark", on: true });
  const seen = (await call(portal, "ark", null, "?site=bob&project=p-bob")).data;
  assert.equal(seen.site.name, "Ark");
  assert.equal(seen.client.fixes[0].id, "h1");
  assert.doesNotMatch(JSON.stringify(seen), /"fix":/);
  assert.equal((await call(portal, "bob")).data.client, null);

  await call(admin, "admin", { action: "share", id: "ark", on: false });
  assert.equal((await call(portal, "ark")).data.client, null);
});

test("history is kept short, AI customer results survive a new check, and clients don't get them", async () => {
  const { sql, call } = await setup();
  globalThis.fetch = web();
  const first = { ...(await check()), visitors: { ran: "2027-01-02", booked: 1, later: 5, left: 2, stuck: ["x"] } };
  sql.prepare("INSERT INTO site_health (website_id, score, report, checked_at) VALUES ('ark', 1, ?, 'x')").run(JSON.stringify(first));
  for (let i = 0; i < 14; i++) await call(admin, "admin", { action: "check", id: "ark" });
  const d = (await call(admin, "admin", null, "?site=ark")).data;
  assert.equal(d.history.length, 12);
  assert.equal(d.report.visitors.booked, 1);
  assert.equal(clientReport(d.report).visitors, undefined);
});

test("before the migration, checks still work and aren't kept", async () => {
  const { call } = await setup({ table: false });
  globalThis.fetch = web();
  const list = (await call(admin, "admin")).data;
  assert.deepEqual([list.saves, list.sites.length], [false, 2]);
  const r = (await call(admin, "admin", { action: "check", id: "ark" })).data;
  assert.deepEqual([r.ok, r.saved, r.report.score], [true, false, 100]);
  assert.equal((await call(portal, "ark")).data.client, null);
});
