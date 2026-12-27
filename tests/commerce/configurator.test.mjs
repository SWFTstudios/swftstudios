import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { priceCart, MAX_ITEMS } from "../../functions/_lib/shop.js";
import { ADDONS } from "../../functions/_lib/shop-addons.js";
import { TIERS } from "../../functions/_lib/payments-catalog.js";
const read = (p) => JSON.parse(readFileSync(new URL("../../" + p, import.meta.url), "utf8"));
const addons = read("data/addons.json").addons;
const builder = read("data/builder-paths.json");
const search = read("data/site-search.json").entries;
const known = new Set(Object.keys(TIERS));
test("fixed extras match the published add-on catalog", () => {
  assert.deepEqual(Object.values(ADDONS), addons);
  assert.ok(addons.length > 0);
  for (const addon of addons) {
    assert.ok(Number.isInteger(addon.priceCents) && addon.priceCents > 0);
    assert.ok(addon.requires.length > 0);
    addon.requires.forEach((id) => assert.ok(known.has(id), "Invalid qualifying tier: " + id));
  }
});
test("checkout price is always recalculated; paid-in-full package + add-on due in full", () => {
  const cart = priceCart(["extra-pages","website-only"]);
  assert.equal(cart.lines[0].id, "website-only"); // Tier first for webhook provisioning
  assert.equal(cart.lines[1].id, "extra-pages");
  assert.equal(cart.projectTotalCents, 57500);
  assert.equal(cart.dueNowCents, 57500);
  assert.equal(cart.laterCents, 0);
  assert.deepEqual(cart.invalidAddons, []);
});
test("orphaned, unrelated, unknown and oversized carts cannot checkout", () => {
  assert.deepEqual(priceCart(["extra-pages"]).invalidAddons, ["extra-pages"]);
  assert.deepEqual(priceCart(["extra-pages","photo-session"]).invalidAddons, ["extra-pages"]);
  assert.deepEqual(priceCart(["free-$0","website-only"]).unknownIds, ["free-$0"]);
  const lots = [...known].slice(0,MAX_ITEMS+1);
  assert.equal(priceCart(lots).tooMany, true);
});
test("monthly pricing coexists with a one-time package", () => {
  const cart = priceCart(["website-only","website-care"]);
  assert.equal(cart.projectTotalCents, 40000);
  assert.equal(cart.monthlyCents, 15000);
  assert.equal(cart.dueNowCents, 55000);
  assert.equal(cart.hasMonthly, true);
});
test("every preconfigured scenario uses a real, purchasable package", () => {
  assert.ok(builder.services.length >= 11);
  for (const service of builder.services) for (const scenario of service.scenarios) {
    assert.ok(scenario.name && scenario.description);
    for (const id of scenario.tierIds) {
      assert.ok(known.has(id), "Unknown tier in " + service.id + ": " + id);
    }
    for (const id of scenario.proof) assert.ok(builder.proof[id], "Unknown proof " + id);
  }
  for (const list of Object.values(builder.upsells)) for (const [id] of list) assert.ok(known.has(id));
});
test("site search has safe targets and descriptive labels", () => {
  assert.ok(search.length >= 25);
  const ids = search.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const entry of search) {
    assert.ok(entry.title && entry.kind);
    assert.match(entry.url, /^(\/($|[^/])|https:\/\/cal\.com\/swftstudios\/)/);
  }
  const pricingPage = readFileSync(new URL("../../pricing.html", import.meta.url), "utf8");
  for (const x of search) { const m = /^\/pricing\.html#(.+)$/.exec(x.url); if (m) assert.ok(pricingPage.includes(`id="${m[1]}"`), `${x.url} is not on the pricing page`); }
  assert.ok(search.some(x => x.url === "/pricing.html"));
  assert.ok(search.some(x => x.url === "/also-available.html"));
  assert.ok(search.some(x => x.url === "/pricing.html#site-plan-booked"), "new offers are searchable");
  assert.ok(!search.some(x => /build\.html|website-only|website-care/.test(x.url)), "retired builder and packages stay out of search");
});
test("cart and search are wired to current SWFT navigation; the retired builder is not", () => {
  const nav=readFileSync(new URL("../../js/swft-nav.js", import.meta.url),"utf8");
  const cart=readFileSync(new URL("../../js/cart.js", import.meta.url),"utf8");
  assert.match(nav, /data-swft-search-open/);
  assert.match(nav, /site-search.js/);
  assert.match(nav, /\/pricing.html/);
  assert.match(nav, /\/also-available.html/);
  assert.doesNotMatch(nav, /\/build.html/);
  assert.match(cart, /SWFTCart = \{ add: add, addMany:/);
});

test("current offers go in the cart as a request: never priced for Stripe, one Site Plan at a time", async () => {
  const lib = (await import("../../js/swft-pricing.js")).default;
  const pricing = JSON.parse(readFileSync(new URL("../../data/pricing.json", import.meta.url), "utf8"));
  const ask = lib.buildRequestCatalog(pricing);
  assert.deepEqual(Object.keys(ask), ["site-plan-starter", "site-plan-booked", "site-plan-pro", "content-day", "content-plan", "teardown", "landing-page", "launch-site"]);
  assert.equal(ask["site-plan-booked"].priceCents, 44900);
  assert.equal(ask["content-plan"].priceCents, 150000);
  assert.ok(ask["content-plan"].monthly && !ask["content-day"].monthly);
  assert.deepEqual(Object.values(ask).filter((o) => o.group).map((o) => o.id), ["site-plan-starter", "site-plan-booked", "site-plan-pro"]);
  for (const id of Object.keys(ask)) assert.deepEqual(priceCart([id]).unknownIds, [id], `${id} must not be chargeable`);
});

test("plain-language needs lead to the right offers", async () => {
  globalThis.document = { readyState: "complete", addEventListener() {}, querySelectorAll: () => [] };
  globalThis.window = {};
  const src = readFileSync(new URL("../../js/swft-finder.js", import.meta.url), "utf8");
  new Function("window", "document", src)(globalThis.window, globalThis.document);
  const f = globalThis.window.SWFTFinder, lib = (await import("../../js/swft-pricing.js")).default;
  const needs = JSON.parse(readFileSync(new URL("../../data/needs.json", import.meta.url), "utf8"));
  const cat = lib.buildRequestCatalog(JSON.parse(readFileSync(new URL("../../data/pricing.json", import.meta.url), "utf8")));
  for (const n of needs.needs) for (const o of n.offers || []) assert.ok(cat[o.id], `${n.id}: unknown offer ${o.id}`);
  const top = (q) => f.answer(f.read(q, needs), cat).offers.map((o) => o.id);
  const cases = { "my website is old": "site-plan-starter", "I need more google reviews": "site-plan-booked", "I keep missing calls": "site-plan-booked", "photos of my work": "content-day",
    "I never have time to post on instagram": "content-plan", "not sure where to start": "teardown", "landing page for a spring promo": "landing-page", "I don't show up on google": "site-plan-starter",
    "I want to pay once, no subscription": "launch-site", "do everything for me": "site-plan-pro", "customers should book and pay a deposit online": "site-plan-booked", "drone video of a deck": "content-day" };
  for (const [q, want] of Object.entries(cases)) assert.equal(top(q)[0], want, `${q} → ${top(q)}`);
  for (const q of Object.keys(cases)) assert.ok(top(q).filter((id) => cat[id].group).length <= 1, "one Site Plan at most: " + q);
  assert.equal(f.answer(f.read("I need a mobile app", needs), cat).also.length, 1);
  assert.deepEqual(f.read("xyzzy", needs), []);
});
