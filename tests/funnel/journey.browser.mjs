/**
 * Customer journey in a real browser, mobile first then desktop, against the
 * real pages and API handlers with every outside service mocked (no Stripe
 * charge, no real lead, no calendar booking).
 *
 *   Home → three offers → search → pricing; cart → checkout (mock Stripe)
 *   Service page → contact form → success, plus the failure and double-tap paths
 *
 *   npm run test:funnel:browser      (CHROMIUM_PATH=… to use a preinstalled Chromium)
 */
import { createRequire } from "node:module";
import { startHarness } from "../forms/harness.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const h = await startHarness();
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const VIEWPORTS = [
  ["mobile", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
  ["desktop", { viewport: { width: 1366, height: 900 } }],
];
let failures = 0;
const text = (s) => String(s || "").replace(/\s+/g, " ").trim();
function expect(cond, msg) { if (!cond) throw new Error(msg); }

const only = process.argv[2]; // node tests/funnel/journey.browser.mjs "say what" runs just the matching checks
async function check(name, opts, fn) {
  if (only && !name.includes(only)) return;
  h.reset();
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort()); // no third parties in tests
  try {
    await fn(page);
    expect(!errors.length, "page errors: " + errors.join(" | "));
    console.log(`PASS  ${name}`);
  } catch (err) {
    failures++;
    console.log(`FAIL  ${name}: ${err.message.split("\n").slice(0, 9).join(" ")}`);
  } finally {
    await context.close();
  }
}

for (const [label, opts] of VIEWPORTS) {
  await check(`[${label}] home → three offers and search both lead to pricing`, opts, async (page) => {
    await page.goto(`${h.url}/index.html`);
    const cards = await page.locator("#services .of-card").evaluateAll((c) => c.map((x) => x.id));
    expect(cards.join() === "home-site-plan,home-content,home-quick-wins", "home offer cards: " + cards);
    const prices = text(await page.locator("#services").innerText());
    expect(/From \$249 ?\/mo/.test(prices) && /From \$995/.test(prices) && /From \$350/.test(prices), "home prices: " + prices);
    await page.locator("[data-swft-search-open]:visible").first().click();
    await page.locator("#swft-search-input").fill("site plan");
    await page.locator("#swft-search-results a").first().waitFor();
    const hrefs = await page.locator("#swft-search-results a").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
    expect(hrefs.some((x) => /\/pricing\.html/.test(x)), "no pricing result: " + hrefs.join(", "));
  });

  // The builder is retired; the cart and checkout still serve existing packages.
  const fillCart = async (page, ids) => {
    await page.goto(`${h.url}/cart.html`);
    await page.waitForFunction(() => window.SWFTCart);
    await page.evaluate((list) => window.SWFTCart.addMany(list), ids);
    await page.reload();
    await page.locator("[data-cart-summary] .cart-sum__row--due").waitFor();
    return text(await page.locator("[data-cart-summary]").innerText());
  };

  await check(`[${label}] say what you need → add → swap → send the list, with nothing charged`, opts, async (page) => {
    let sent = null, paid = 0;
    await page.route("**/api/contact", (r) => { sent = JSON.parse(r.request().postData()); return r.fulfill({ json: { ok: true } }); });
    await page.route("**/api/checkout", (r) => { paid++; return r.fulfill({ json: { ok: false } }); });
    await page.goto(`${h.url}/pricing.html`);
    await page.locator("[data-finder] .fd-chip").first().waitFor();
    await page.locator("[data-finder] input").fill("my website is old");
    await page.locator('.fd-card [data-cart-toggle="site-plan-starter"]').click();
    await page.locator("[data-finder] input").fill("I need more reviews");
    await page.locator('.fd-card [data-cart-toggle="site-plan-booked"]').click();
    await page.waitForFunction(() => window.SWFTCart.items().join() === "site-plan-booked"); // one Site Plan at a time
    await page.locator(".cart-pill").click();
    await page.waitForURL(/cart/);
    await page.locator('[data-cart-pair="content-day"]').click();
    await page.waitForFunction(() => /\$995/.test(document.querySelector("[data-cart-summary]").innerText));
    const cart = text(await page.locator("[data-cart-summary]").innerText());
    expect(/\$449\/mo/.test(cart) && /Due today \$0/.test(cart), "request cart: " + cart);
    await page.fill("#cart-name", "[SWFT TEST] QA"); await page.fill("#cart-email", "qa@example.com");
    await page.locator("#cart-pay").click();
    await page.locator(".cart-done").waitFor();
    expect(sent && /Site Plan: Booked/.test(sent.details) && /Content Day/.test(sent.details) && paid === 0, "sent: " + JSON.stringify(sent));
    expect((await page.evaluate(() => window.SWFTCart.items().length)) === 0, "cart should empty after sending");
  });

  await check(`[${label}] pages change without a reload, and Back returns to the same place`, opts, async (page) => {
    await page.goto(`${h.url}/pricing.html`);
    await page.waitForFunction(() => window.gsap && document.querySelector(".cart-toggle") && document.documentElement);
    await page.waitForTimeout(1200);
    await page.evaluate(() => { window.__stay = 1; scrollTo(0, 700); });
    await page.waitForTimeout(200);
    const go = (href) => page.evaluate((x) => { [...document.querySelectorAll("a")].find((a) => a.pathname === x && a.getClientRects().length).click(); }, href);
    await go("/contact.html");
    await page.waitForURL(/contact/);
    await page.waitForFunction(() => !document.querySelector(".pt-old") && document.querySelector('main[data-barba-namespace="contact"]'));
    expect(await page.evaluate(() => window.__stay === 1 && document.querySelectorAll("main").length === 1 && scrollY < 60), "contact opened with a reload or a stray copy: " + JSON.stringify(await page.evaluate(() => [window.__stay, document.querySelectorAll("main").length, scrollY])));
    await page.goBack();
    await page.waitForFunction(() => /pricing/.test(location.pathname) && !document.querySelector(".pt-old") && document.querySelector("#site-plan-booked"));
    expect(await page.evaluate(() => window.__stay === 1 && Math.abs(scrollY - 700) < 80), "Back lost the visitor's place");
  });

  await check(`[${label}] cart total includes extras and Stripe gets server amounts`, opts, async (page) => {
    const cart = await fillCart(page, ["website-only", "extra-pages"]);
    expect(/Packages \$400/.test(cart) && /Extras \$175/.test(cart) && /One-time total \$575/.test(cart), "cart breakdown: " + cart);
    expect(/Due today \$575/.test(cart), "cart due today: " + cart);
    await page.fill("#cart-email", "qa@example.com");
    await page.locator("#cart-pay").click();
    await page.waitForURL(/order-confirmed\.html\?session_id=cs_test_mock/);
    expect(h.stripe.length === 1, "expected one mock Stripe session, got " + h.stripe.length);
    const st = h.stripe[0];
    expect(st["line_items[0][price_data][unit_amount]"] === "40000" && st["line_items[1][price_data][unit_amount]"] === "17500", "Stripe amounts: " + JSON.stringify(st));
  });

  await check(`[${label}] deposit package shows deposit and balance in the cart`, opts, async (page) => {
    const cart = await fillCart(page, ["website-content-half", "extra-photos"]);
    expect(/Due today \$1,050/.test(cart) && /Balance, invoiced before delivery \$1,050/.test(cart), "cart deposit: " + cart);
    expect(/Pay deposit/.test(await page.locator("#cart-pay").innerText()), "deposit cart should say Pay deposit");
  });

  await check(`[${label}] service page → contact form → success (one request on double tap)`, opts, async (page) => {
    await page.goto(`${h.url}/contact.html?service=websites&utm_source=qa_test&utm_campaign=funnel`);
    expect(await page.locator('#contact-service input[value="Site Plan"]').isChecked(), "?service=websites did not preselect Site Plan");
    await page.locator("#contact-submit").click();
    await page.locator("#contact-status.is-error").waitFor();
    expect(h.contactRequests.length === 0, "empty form must not submit");
    await page.fill("#contact-name", "QA Customer");
    await page.fill("#contact-email", "qa@example.com");
    await page.fill("#contact-business", "[SWFT TEST] Local Fitness Studio");
    await page.fill("#contact-challenge", "[SWFT TEST - IGNORE] Automated QA, not a real lead.");
    await page.locator("#contact-submit").dblclick();
    await page.locator("#contact-status.is-success").waitFor();
    expect(h.contactRequests.length === 1, "double tap sent " + h.contactRequests.length + " requests");
    const sent = h.contactRequests[0];
    expect(sent.utmSource === "qa_test" && sent.utmCampaign === "funnel", "UTM not preserved: " + JSON.stringify(sent));
    expect(/^\[TEST\]/.test(h.emails.find((e) => e.to.includes("hello@swftstudios.com")).subject), "test lead not tagged");
  });

  await check(`[${label}] contact delivery failure is reported honestly and keeps the inquiry`, opts, async (page) => {
    await page.goto(`${h.url}/contact.html?service=websites`);
    h.failResend(10);
    await page.fill("#contact-name", "QA Customer");
    await page.fill("#contact-email", "qa@example.com");
    await page.fill("#contact-challenge", "[SWFT TEST] failure path");
    await page.locator("#contact-submit").click();
    await page.locator("#contact-status.is-error").waitFor();
    const msg = text(await page.locator("#contact-status").innerText());
    expect(/couldn't send/i.test(msg) && /hello@swftstudios\.com/.test(msg), "error copy: " + msg);
    expect((await page.inputValue("#contact-challenge")) === "[SWFT TEST] failure path", "inquiry text was cleared after a failure");
    expect(!(await page.locator("#contact-status.is-success").count()), "showed success after failure");
    expect(await page.locator("#contact-submit").isEnabled(), "button stays disabled after failure");
  });

  await check(`[${label}] checkout failure (even a plain-text error page) offers a call`, opts, async (page) => {
    await fillCart(page, ["website-only"]);
    await page.route("**/api/checkout", (r) => r.fulfill({ status: 502, contentType: "text/plain", body: "error code: 502" }));
    await page.fill("#cart-email", "qa@example.com");
    await page.locator("#cart-pay").click();
    await page.locator("#cart-status.is-error").waitFor();
    const msg = text(await page.locator("#cart-status").innerText());
    expect(/couldn't start/i.test(msg) && /Book a call/.test(msg), "cart error copy: " + msg);
    expect(await page.locator("#cart-pay").isEnabled(), "pay button stays disabled after failure");
  });

  await check(`[${label}] free call links go to Cal.com`, opts, async (page) => {
    await page.goto(`${h.url}/pricing.html`);
    const hrefs = await page.locator('a[href*="cal.com"]').evaluateAll((a) => a.map((x) => x.href));
    expect(hrefs.length && hrefs.every((x) => x.startsWith("https://cal.com/swftstudios/")), "cal links: " + hrefs);
  });
}

await browser.close();
await h.close();
console.log(failures ? `\n${failures} journey check(s) failed` : "\nAll journey checks passed");
process.exit(failures ? 1 : 0);
