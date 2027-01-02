/**
 * A safe browser for simulated customers. Each customer gets one browser that
 * stays open between steps, so an AI agent can look, decide, act, look again.
 *
 *   node tests/customers/browser.mjs start <name> [phone|desktop] [startUrl]   (leave running)
 *   node tests/customers/browser.mjs <name> look
 *   node tests/customers/browser.mjs <name> click 7 | type 4 "some text" | key Enter
 *   node tests/customers/browser.mjs <name> scroll down|up|top|bottom | back | tab 0
 *   node tests/customers/browser.mjs <name> stop
 *
 * Nothing a customer does reaches the real business:
 *   - analytics (PostHog, Google, Clarity) is blocked, so visits are not counted
 *   - every request that is not a plain read is answered here with a pretend
 *     success and logged as "submitted", so no email, lead, booking or payment
 *   - cal.com is replaced with a simple stand-in page, so the real booking
 *     page itself is not tested
 * Steps and screenshots go to SIM_OUT (default: ./.customers/<name>/).
 */
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = process.env.SIM_OUT || join(process.cwd(), ".customers");
const [first, ...rest] = process.argv.slice(2);
if (!first) { console.log("See the top of this file for the commands."); process.exit(1); }

if (first !== "start") {
  // Client: send one step to the running browser and print what the customer sees.
  const port = readFileSync(join(OUT, first, "port"), "utf8");
  const res = await fetch(`http://127.0.0.1:${port}/`, { method: "POST", body: JSON.stringify(rest) });
  console.log(await res.text());
  process.exit(0);
}

const [name, device = "phone", startUrl = "https://www.swftstudios.com/"] = rest;
const dir = join(OUT, name);
mkdirSync(dir, { recursive: true });
const log = (o) => appendFileSync(join(dir, "trace.jsonl"), JSON.stringify({ t: new Date().toISOString(), ...o }) + "\n");

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const context = await browser.newContext({
  ...(device === "phone" ? devices["iPhone 13"] : { viewport: { width: 1366, height: 768 } }),
  locale: "en-US", timezoneId: "America/New_York", serviceWorkers: "block",
});
await context.addInitScript(() => { window.SWFT_POSTHOG_DISABLED = true; window.SWFT_GA_ID = ""; });

const ANALYTICS = /posthog\.com|googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|clarity\.ms|cloudflareinsights\.com/;
// Stands in for the real booking page, so nobody's calendar gets a fake call.
const CALENDAR = `<!doctype html><meta name=viewport content="width=device-width"><title>SWFT Meeting | 30 min</title><body style="font:16px system-ui;padding:24px"><h1>SWFT Meeting</h1><p>30 min video call. Pick a time, then your name and email.</p><form method=post><button name=t value=1>Mon 10:00am</button> <button name=t value=2>Mon 2:30pm</button> <button name=t value=3>Tue 11:00am</button></form>`;
const submitted = [];
await context.route("**/*", async (route) => {
  const req = route.request(), url = req.url(), method = req.method();
  if (ANALYTICS.test(url)) return route.abort();
  if (/^https:\/\/([\w-]+\.)?cal\.com\//.test(url)) return route.fulfill({ contentType: "text/html", body: CALENDAR });
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return route.continue();
  if (/\/cdn-cgi\//.test(url)) return route.fulfill({ status: 204 }); // Cloudflare's own bot check, not a form
  const entry = { method, url: url.split("?")[0], body: (req.postData() || "").slice(0, 1500) };
  log({ type: "submitted", ...entry });
  submitted.push(entry.url);
  if (/\/api\/checkout$/.test(entry.url)) return route.fulfill({ json: { ok: true, url: "/order-confirmed.html" } });
  return route.fulfill({ json: { ok: true, message: "Check your inbox and tap the link to confirm." } });
});
context.on("weberror", (e) => log({ type: "page-error", message: String(e.error()?.message).slice(0, 300) }));

let page = await context.newPage();
context.on("page", (p) => { page = p; });
page.setDefaultTimeout(8000);

let step = 0;
async function look(note = "") {
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForTimeout(1400); // let entrance animations finish, as a person would
  const seen = await page.evaluate(() => {
    const H = innerHeight, W = innerWidth;
    const inView = (r) => r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W;
    document.querySelectorAll("[data-sim]").forEach((e) => e.removeAttribute("data-sim"));
    const items = [];
    for (const el of document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,label,[role=button],[role=tab],[role=radio],[onclick]')) {
      const r = el.getBoundingClientRect();
      if (!inView(r)) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.opacity === "0" || cs.pointerEvents === "none") continue;
      if (el.tagName === "LABEL" && !el.querySelector("input[type=radio],input[type=checkbox]")) continue;
      const x = Math.min(Math.max(r.left + r.width / 2, 1), W - 2), y = Math.min(Math.max(r.top + r.height / 2, 1), H - 2);
      const top = document.elementFromPoint(x, y);
      if (top && top !== el && !el.contains(top) && !top.contains(el)) continue; // covered by something else
      const n = items.length;
      el.setAttribute("data-sim", n);
      const label = (el.getAttribute("aria-label") || el.innerText || el.labels?.[0]?.innerText || el.placeholder || el.title || el.name || "").replace(/\s+/g, " ").trim().slice(0, 90);
      const val = "value" in el && el.tagName !== "BUTTON" && el.value ? ` = "${String(el.value).slice(0, 60)}"` : "";
      const on = el.checked || el.getAttribute("aria-pressed") === "true" || el.getAttribute("aria-checked") === "true" ? " [selected]" : "";
      items.push(`[${n}] ${el.tagName.toLowerCase()}${el.type && el.tagName === "INPUT" ? ":" + el.type : ""} "${label}"${val}${on}${el.disabled ? " [disabled]" : ""}`);
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const words = [];
    while (walker.nextNode()) {
      const t = walker.currentNode.nodeValue.replace(/\s+/g, " ").trim(), p = walker.currentNode.parentElement;
      if (!t || !p || p.closest("script,style,noscript,[aria-hidden=true]")) continue;
      const range = document.createRange(); range.selectNodeContents(walker.currentNode);
      if (inView(range.getBoundingClientRect()) && getComputedStyle(p).visibility !== "hidden") words.push(t);
    }
    return { title: document.title, url: location.href, items, text: words.join(" ").slice(0, 2500), at: Math.round(100 * scrollY / Math.max(1, document.documentElement.scrollHeight - H)), screens: +(document.documentElement.scrollHeight / H).toFixed(1) };
  }).catch((e) => ({ title: "(page did not respond)", url: page.url(), items: [], text: String(e.message).slice(0, 200), at: 0, screens: 0 }));
  const shot = join(dir, `${String(++step).padStart(3, "0")}.png`);
  await page.screenshot({ path: shot, scale: "css", timeout: 20000 }).catch(() => {});
  log({ type: "look", step, url: seen.url, at: seen.at, note });
  return [note, `PAGE: ${seen.title}\nURL: ${seen.url}\nSCROLLED: ${seen.at}% of a page ${seen.screens} screens long`, `SCREENSHOT: ${shot}`,
    `TEXT ON SCREEN: ${seen.text}`, `CAN TAP:\n${seen.items.join("\n")}`, submitted.length ? `SENT SO FAR: ${submitted.join(", ")}` : ""].filter(Boolean).join("\n\n");
}

async function act([cmd = "look", a, ...more]) {
  log({ type: "act", cmd, a, text: more.join(" ") || undefined });
  const el = () => page.locator(`[data-sim="${Number(a)}"]`).first();
  const by = (dy) => page.evaluate((d) => window.scrollBy({ top: d, behavior: "instant" }), dy);
  const size = page.viewportSize() || { height: 768 };
  if (cmd === "look") return look();
  if (cmd === "click") {
    const before = page.url(), label = (await el().innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 60);
    log({ type: "clicked", label });
    await (device === "phone" ? el().tap() : el().click());
    await page.waitForTimeout(700);
    return look(`Tapped "${label}".${page.url() === before ? " (same page)" : ""}`);
  }
  if (cmd === "type") { const t = more.join(" "); const tag = await el().evaluate((e) => e.tagName); await (tag === "SELECT" ? el().selectOption({ label: t }) : el().fill(t)); return look(`Typed "${t}".`); }
  if (cmd === "key") { await page.keyboard.press(a); return look(`Pressed ${a}.`); }
  if (cmd === "scroll") { await by(a === "up" ? -size.height * 0.85 : a === "top" ? -1e7 : a === "bottom" ? 1e7 : size.height * 0.85); return look(`Scrolled ${a}.`); }
  if (cmd === "back") { await page.goBack().catch(() => {}); return look("Went back."); }
  if (cmd === "tab") { page = context.pages()[Number(a) || 0]; await page.bringToFront(); return look("Switched tab."); }
  return `Unknown command: ${cmd}`;
}

// The site opens on the customer's first step, not now: timed things such as
// pop-ups should count from when they arrive.
let arrived = false;
async function arrive() {
  arrived = true;
  const started = Date.now();
  await page.goto(startUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  log({ type: "start", device, startUrl, loadMs: Date.now() - started });
}

let queue = Promise.resolve();
const server = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const args = JSON.parse(body || "[]");
    queue = queue.then(async () => {
      if (args[0] === "stop") { log({ type: "stop" }); res.end("Closed."); await browser.close(); rmSync(join(dir, "port"), { force: true }); server.close(); process.exit(0); }
      if (!arrived) await arrive().catch((e) => log({ type: "failed", cmd: "open the site", message: e.message.split("\n")[0] }));
      res.end(await act(args).catch((e) => { log({ type: "failed", cmd: args.join(" "), message: e.message.split("\n")[0] }); return `That didn't work: ${e.message.split("\n").slice(0, 4).join(" ")}\nRun "look" to see the screen again.`; }));
    });
  });
});
server.listen(0, "127.0.0.1", () => { writeFileSync(join(dir, "port"), String(server.address().port)); console.log(`${name} is ready (${device}).`); });
