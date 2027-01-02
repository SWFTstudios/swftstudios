/**
 * Site health: checks one website the way a visitor, Google and AI assistants meet it, and
 * returns one plain report. Runs in the admin (Pages Function) and in Node
 * (scripts/check-site-health.mjs). How scores work: docs/SITE_HEALTH.md
 */
const UA = "Mozilla/5.0 (compatible; SWFTSiteHealth/1.0; +https://www.swftstudios.com)";
const MAX_TEXT = 2_000_000;
const MAX_LINKS = 10, MAX_FILES = 16; // a Pages Function may make 50 requests; a full check stays under 45

/**
 * Who visits besides people. `kind`: search = helps people find the business; training = teaches
 * AI models, so letting it in is the owner's choice and never costs points.
 * ChatGPT-User is left out: OpenAI says robots.txt may not apply to it.
 */
export const BOTS = [
  { token: "Googlebot", name: "Google Search", kind: "search" },
  { token: "Bingbot", name: "Bing and Copilot", kind: "search" },
  { token: "OAI-SearchBot", name: "ChatGPT search", kind: "search" },
  { token: "Claude-SearchBot", name: "Claude search", kind: "search" },
  { token: "PerplexityBot", name: "Perplexity", kind: "search" },
  { token: "Applebot", name: "Siri and Spotlight", kind: "search" },
  { token: "GPTBot", name: "ChatGPT training", kind: "training" },
  { token: "ClaudeBot", name: "Claude training", kind: "training" },
  { token: "Google-Extended", name: "Gemini training", kind: "training" },
  { token: "Applebot-Extended", name: "Apple AI training", kind: "training" },
  { token: "meta-externalagent", name: "Meta AI training", kind: "training" },
  { token: "CCBot", name: "Common Crawl", kind: "training" },
];

/** robots.txt as [{ agents, rules: [{ allow, path }] }], plus sitemaps and the AI-training signal for everyone. */
export function parseRobots(text) {
  const groups = [], sitemaps = [];
  let current = null, open = false, noTraining = false;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z-]+)\s*:\s*(.*?)\s*$/.exec(raw.replace(/#.*/, ""));
    if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2];
    if (key === "user-agent") {
      if (!open) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
      open = true;
      continue;
    }
    if (key === "sitemap") { sitemaps.push(value); continue; }
    open = false;
    if (key === "content-signal" && current?.agents.includes("*") && /ai-train\s*=\s*no/i.test(value)) noTraining = true;
    if (current && value && (key === "allow" || key === "disallow")) current.rules.push({ allow: key === "allow", path: value });
  }
  return { groups, sitemaps, noTraining };
}

function ruleMatches(pattern, path) {
  const end = pattern.endsWith("$");
  const re = (end ? pattern.slice(0, -1) : pattern).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*");
  return new RegExp("^" + re + (end ? "$" : "")).test(path);
}

/** Longest matching rule wins, Allow wins a tie, and a group naming the robot beats the * group (RFC 9309). */
export function robotAllowed(robots, token, path = "/") {
  const name = token.toLowerCase();
  let groups = robots.groups.filter((g) => g.agents.includes(name));
  if (!groups.length && name === "applebot") groups = robots.groups.filter((g) => g.agents.includes("googlebot")); // Apple's documented fallback
  if (!groups.length) groups = robots.groups.filter((g) => g.agents.includes("*"));
  let best = null;
  for (const r of groups.flatMap((g) => g.rules)) {
    if (!ruleMatches(r.path, path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "\u2014", ndash: "\u2013", rsquo: "\u2019", lsquo: "\u2018", ldquo: "\u201c", rdquo: "\u201d", hellip: "\u2026", copy: "\u00a9", middot: "\u00b7" };
const decode = (s) => String(s || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
  if (e[0] !== "#") return ENT[e.toLowerCase()] ?? all;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
}).replace(/\s+/g, " ").trim();

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) out[m[1].toLowerCase()] ??= decode(m[2] ?? m[3] ?? m[4] ?? "");
  return out;
}

/** What a robot that doesn't run code can read from the page's HTML. */
export function readPage(html, url) {
  const clean = html.replace(/<!--[\s\S]*?-->/g, " ");
  const markup = clean.replace(/(<script\b[^>]*>)[\s\S]*?<\/script\s*>/gi, "$1").replace(/<style\b[\s\S]*?<\/style\s*>/gi, " ");
  const tags = (name) => [...markup.matchAll(new RegExp(`<${name}(?=[\\s>/])((?:"[^"]*"|'[^']*'|[^"'>])*)>`, "gi"))].map((m) => attrs(m[1]));
  const metas = tags("meta"), links = tags("link"), base = new URL(url);
  const meta = (k) => metas.find((m) => (m.name || m.property || "").toLowerCase() === k)?.content || "";
  const abs = (h) => { try { return new URL(h, base); } catch { return null; } };
  const body = markup.replace(/<head\b[\s\S]*?<\/head\s*>/i, " ").replace(/<(script|noscript|template|svg)\b[\s\S]*?<\/\1\s*>/gi, " ");
  const text = decode(body.replace(/<[^>]+>/g, " "));
  const own = (h) => h.replace(/^www\./, "");
  const inside = new Set();
  for (const a of tags("a")) {
    const u = a.href && abs(a.href);
    if (!u || !/^https?:$/.test(u.protocol) || own(u.hostname) !== own(base.hostname)) continue;
    if (/^\/(cdn-cgi|api)\//.test(u.pathname)) continue;
    u.hash = ""; u.search = "";
    if (u.href !== base.href) inside.add(u.href);
  }
  const files = [...tags("script").map((s) => s.src), ...links.filter((l) => /\bstylesheet\b/i.test(l.rel || "")).map((l) => l.href), ...tags("img").filter((i) => i.loading !== "lazy").map((i) => i.src)]
    .filter((h) => h && !h.startsWith("data:")).map(abs).filter(Boolean);
  const hidden = new Set(["hidden", "submit", "button", "reset", "image"]);
  const labelled = new Set(tags("label").map((l) => l.for).filter(Boolean));
  const inLabel = [...markup.matchAll(/<label\b[\s\S]*?<\/label\s*>/gi)].map((m) => m[0]).join(" ");
  const fields = [...tags("input").filter((i) => !hidden.has((i.type || "text").toLowerCase())), ...tags("textarea"), ...tags("select")]
    .filter((i) => i["aria-hidden"] !== "true" && i.tabindex !== "-1"); // spam traps aren't for people
  const bare = fields.filter((f) => !(f["aria-label"] || f["aria-labelledby"] || f.title || (f.id && labelled.has(f.id)) || (f.name && inLabel.includes(`name="${f.name}"`)) || (f.id && inLabel.includes(`id="${f.id}"`))));
  const imgs = tags("img"), canonical = links.find((l) => /\bcanonical\b/i.test(l.rel || ""))?.href;
  return {
    title: decode(/<title\b[^>]*>([\s\S]*?)<\/title/i.exec(markup)?.[1]),
    description: meta("description"),
    robots: metas.filter((m) => /^(robots|googlebot)$/i.test(m.name || "")).map((m) => m.content || "").join(","),
    canonical: canonical ? abs(canonical)?.href || "" : "",
    image: meta("og:image") && abs(meta("og:image"))?.href || "",
    lang: tags("html")[0]?.lang || "",
    viewport: meta("viewport"),
    h1s: [...body.matchAll(/<h1\b([^>]*)>([\s\S]*?)<\/h1\s*>/gi)].map((m) => attrs(m[1])["aria-label"] || decode(m[2].replace(/<img\b[^>]*>/gi, (t) => attrs(t).alt || "").replace(/<[^>]+>/g, " "))),
    words: text ? text.split(" ").filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0,
    facts: [...html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json[^>]*>([\s\S]*?)<\/script/gi)].some((m) => { try { JSON.parse(m[1]); return true; } catch { return false; } }),
    images: imgs.length, noAlt: imgs.filter((i) => i.alt === undefined && i["aria-hidden"] !== "true" && i.role !== "presentation").length,
    fields: fields.length, bare: bare.length,
    insecure: [...tags("script").map((s) => s.src), ...imgs.map((i) => i.src), ...tags("iframe").map((i) => i.src)].filter((h) => /^http:\/\//i.test(h || "")).length,
    links: [...inside], files: [...new Set(files.map((u) => u.href))],
  };
}

async function readText(res) {
  if (!res.body?.getReader) return (await res.text()).slice(0, MAX_TEXT);
  const reader = res.body.getReader(), dec = new TextDecoder();
  let out = "";
  while (out.length < MAX_TEXT) {
    const { done, value } = await reader.read();
    if (done) return out + dec.decode();
    out += dec.decode(value, { stream: true });
  }
  reader.cancel().catch(() => {});
  return out;
}

/** The parts we use from a Lighthouse result (Google's PageSpeed API and Lighthouse itself share the format). */
export function fromLighthouse(lhr, source) {
  const pct = (k) => (lhr?.categories?.[k]?.score == null ? null : Math.round(lhr.categories[k].score * 100));
  const n = (k) => lhr?.audits?.[k]?.numericValue ?? null;
  if (pct("performance") == null) return null;
  const failed = (lhr.categories.accessibility?.auditRefs || []).filter((r) => r.weight > 0 && lhr.audits[r.id]?.score === 0).map((r) => String(lhr.audits[r.id].title).slice(0, 160)).slice(0, 6);
  return { source, score: pct("performance"), ease: pct("accessibility"), easeFails: failed, mainMs: n("largest-contentful-paint"), busyMs: n("total-blocking-time"), shift: n("cumulative-layout-shift"), bytes: n("total-byte-weight") };
}

async function pageSpeed(url, key, fetchImpl) {
  const q = new URLSearchParams({ url, strategy: "mobile", key });
  for (const c of ["performance", "accessibility"]) q.append("category", c);
  try {
    const res = await fetchImpl("https://www.googleapis.com/pagespeedonline/v5/runPagespeed?" + q, { signal: AbortSignal.timeout(75000) });
    return res.ok ? fromLighthouse((await res.json()).lighthouseResult, "google") : null;
  } catch { return null; }
}

const secs = (ms) => (ms / 1000).toFixed(1).replace(/\.0$/, "") + (ms >= 950 && ms < 1050 ? " second" : " seconds");
const size = (b) => (b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1000)) + " KB");
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const AREAS = [
  { id: "found", name: "Ready for Google", weight: 25 },
  { id: "robots", name: "Ready for AI", weight: 20 },
  { id: "speed", name: "Speed", weight: 20 },
  { id: "safe", name: "Up and secure", weight: 20 },
  { id: "ease", name: "Easy to use", weight: 15 },
];

/**
 * Checks `url` and returns the report. options: fetch, pageSpeedKey, lighthouse (from fromLighthouse), now.
 * Each check: { id, label, status: pass|warn|fail|info, say (for anyone), fix (for whoever fixes it), weight }.
 */
export async function checkSite(url, { fetch: f = (...a) => fetch(...a), pageSpeedKey = "", lighthouse = null, now = new Date() } = {}) {
  const get = async (u, init = {}) => {
    const t = Date.now();
    try {
      const res = await f(u, { redirect: "follow", signal: AbortSignal.timeout(12000), ...init, headers: { "User-Agent": UA, Accept: "text/html,*/*", ...init.headers } });
      return { res, ms: Date.now() - t, status: res.status };
    } catch { return { res: null, ms: Date.now() - t, status: 0 }; }
  };
  const drop = (r) => { r.res?.body?.cancel?.().catch(() => {}); return r; };
  const base = { v: 1, url, checkedAt: now.toISOString() };

  // Any first call also pays for setting up the connection, so the second one is the fairer speed.
  const first = await get(url);
  const type = first.res?.headers.get("content-type") || "";
  if (!first.res || first.status >= 400 || !/html/i.test(type)) {
    drop(first);
    const say = first.status ? `The site answered with an error (${first.status}).` : "The site didn't answer.";
    return { ...base, down: true, score: 0, say, areas: [], bots: [] };
  }
  const html = await readText(first.res);
  const finalUrl = first.res.url || url, page = readPage(html, finalUrl), origin = new URL(finalUrl).origin, h = first.res.headers;
  const again = drop(await get(finalUrl));
  const ms = again.status === 200 ? Math.min(first.ms, again.ms) : first.ms;

  const robotsGet = await get(origin + "/robots.txt");
  const robotsText = robotsGet.status === 200 && !/html/i.test(robotsGet.res.headers.get("content-type") || "") ? await readText(robotsGet.res) : (drop(robotsGet), "");
  const robots = parseRobots(robotsText);
  const host = new URL(finalUrl).hostname, ownHost = (u) => { try { return new URL(u).hostname.replace(/^www\./, "") === host.replace(/^www\./, ""); } catch { return false; } };
  const mapUrl = robots.sitemaps.find(ownHost) || origin + "/sitemap.xml";

  const [plain, map, missing, asAi, pic, links, files, google] = await Promise.all([
    get("http://" + host + "/", { redirect: "manual" }).then(drop),
    get(mapUrl).then(async (r) => ({ status: r.status, text: r.status === 200 ? await readText(r.res) : (drop(r), "") })),
    get(origin + "/swft-health-check-no-such-page").then(drop),
    get(finalUrl, { headers: { "User-Agent": "Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot) SWFTSiteHealth" } }).then(drop),
    page.image ? get(page.image).then(drop) : null,
    Promise.all(page.links.slice(0, MAX_LINKS).map((u) => get(u).then((r) => ({ url: u, status: drop(r).status })))),
    lighthouse || pageSpeedKey ? [] : Promise.all(page.files.slice(0, MAX_FILES).map((u) => get(u, { method: "HEAD" }).then((r) => Number(drop(r).res?.headers.get("content-length")) || 0))),
    lighthouse ? lighthouse : pageSpeedKey ? pageSpeed(finalUrl, pageSpeedKey, f) : null,
  ]);

  const checks = { found: [], robots: [], speed: [], safe: [], ease: [] };
  const add = (area, id, weight, status, label, say, fix = "") => checks[area].push({ id, label, status, say, fix: status === "pass" || status === "info" ? "" : fix, weight });
  const noindex = /noindex|none/i.test(page.robots + "," + (h.get("x-robots-tag") || ""));
  const google_ = robotAllowed(robots, "Googlebot");

  // Ready for Google
  const shown = !noindex && google_;
  add("found", "index", 5, shown ? "pass" : "fail", "Google access", shown ? "Google is allowed to show this site." : "The site is telling Google to stay away, so it can't show up properly.", noindex ? "Remove noindex from the robots meta tag or X-Robots-Tag header." : "robots.txt blocks Googlebot from the home page.");
  const tl = page.title.length;
  add("found", "title", 3, !tl ? "fail" : tl < 15 || tl > 65 ? "warn" : "pass", "Page title", !tl ? "There's no title for Google to show." : tl > 65 ? "The title is long, so Google may cut it off." : tl < 15 ? "The title is very short. It could say what you do and where." : "The title is a good length for Google.", "Aim for 15 to 65 characters: what you do, where, and the name.");
  const dl = page.description.length;
  add("found", "description", 2, !dl ? "fail" : dl < 50 || dl > 170 ? "warn" : "pass", "Google description", !dl ? "There's no description, so Google picks its own words." : dl > 170 ? "The description is long, so Google may cut it off." : dl < 50 ? "The description is short. There's room to say more." : "The description is a good length for Google.", "Write a meta description of 50 to 170 characters.");
  add("found", "h1", 2, page.h1s.length && page.h1s.some(Boolean) ? "pass" : "fail", "Main headline", page.h1s.some(Boolean) ? "The page has a clear main headline." : "The page has no main headline that Google can read.", "Put the main headline in an h1.");
  const pages = (map.text.match(/<loc\b/gi) || []).length, mapOk = map.status === 200 && pages > 0;
  add("found", "sitemap", 2, mapOk ? "pass" : "warn", "List of pages", mapOk ? (/<sitemapindex/i.test(map.text) ? "Google has lists of every page to look at." : `Google has a list of ${plural(pages, "page")} to look at.`) : "There's no list of pages (a sitemap), so Google has to find them by itself.", "Publish /sitemap.xml and name it in robots.txt.");
  add("found", "canonical", 1, page.canonical ? "pass" : "warn", "Main address", page.canonical ? "Google knows which address is the main one." : "Google isn't told which address is the main one.", "Add a canonical link to each page.");
  add("found", "facts", 2, page.facts ? "pass" : "warn", "Business facts", page.facts ? "The page carries business facts in a format Google reads." : "Facts like your name, area and services aren't spelled out for Google.", "Add schema.org JSON-LD, such as LocalBusiness or Organization.");
  const broken = links.filter((l) => l.status === 404 || l.status === 410 || l.status >= 500);
  if (links.length) add("found", "links", 3, broken.length ? "fail" : "pass", "Links", broken.length ? `${plural(broken.length, "link")} on the home page ${broken.length === 1 ? "leads" : "lead"} to an error.` : `The ${plural(links.length, "link")} we tried from the home page all work.`, "Fix: " + broken.map((b) => new URL(b.url).pathname).join(", "));
  add("found", "missing", 1, missing.status === 404 || missing.status === 410 ? "pass" : "warn", "Wrong addresses", missing.status === 404 || missing.status === 410 ? "A wrong address is clearly marked as not found." : "A wrong address looks like a real page, which confuses Google.", "Answer unknown addresses with a 404 status.");

  // Ready for AI
  const bots = BOTS.map((b) => ({ ...b, allowed: robotAllowed(robots, b.token) && !(b.kind === "training" && robots.noTraining && !robots.groups.some((g) => g.agents.includes(b.token.toLowerCase()))) }));
  const search = bots.filter((b) => b.kind === "search"), shut = search.filter((b) => !b.allowed), aiShut = shut.filter((b) => b.token !== "Googlebot");
  add("robots", "door", 5, !aiShut.length ? "pass" : aiShut.length > 2 ? "fail" : "warn", "AI access", !aiShut.length ? "Every search and AI assistant we check for is allowed in." : `${aiShut.map((b) => b.name).join(", ")} ${aiShut.length === 1 ? "is" : "are"} told not to read the site.`, "Allow these in robots.txt: " + aiShut.map((b) => b.token).join(", "));
  add("robots", "words", 5, page.words < 50 ? "fail" : page.words < 150 ? "warn" : "pass", "Words for robots", page.words < 50 ? "Most of the page only appears after code runs, so many robots see an almost blank page." : page.words < 150 ? `Robots can read ${page.words} words on the home page, which isn't much to go on.` : `Robots can read ${page.words.toLocaleString("en-US")} words on the home page.`, "Put the main text in the page's HTML instead of adding it with JavaScript.");
  if (asAi.status) add("robots", "guard", 3, asAi.status < 400 ? "pass" : "warn", "Firewall", asAi.status < 400 ? "A visitor calling itself an AI search robot got the page." : "A visitor calling itself an AI search robot was turned away. Real ones may be too.", `The firewall answered ${asAi.status} to OAI-SearchBot's name. Check bot settings; real robots are verified differently, so confirm in the firewall log.`);
  add("robots", "file", 1, robotsText ? "pass" : "warn", "Robot instructions", robotsText ? "The site has clear instructions for robots." : "The site has no instructions for robots, so each one decides for itself.", "Publish /robots.txt with the sitemap address.");
  const kept = bots.filter((b) => b.kind === "training" && !b.allowed).length, training = bots.filter((b) => b.kind === "training").length;
  add("robots", "training", 0, "info", "AI training", kept === 0 ? "AI companies may learn from the site. That's your choice, and it doesn't change the score." : kept === training ? "AI companies are asked not to train on the site. That's your choice, and it doesn't change the score." : `${kept} of ${training} AI training robots are asked to stay out. That's your choice, and it doesn't change the score.`);

  // Speed
  const lab = google || null;
  if (lab) {
    const g = (v, good, ok) => (v == null ? "info" : v <= good ? "pass" : v <= ok ? "warn" : "fail");
    if (lab.mainMs != null) add("speed", "main", 5, g(lab.mainMs, 2500, 4000), "Loading time", `On a mid-range phone with slow data, the main part shows in ${secs(lab.mainMs)}.`, "Shrink the biggest picture or video and load it first.");
    if (lab.busyMs != null) add("speed", "busy", 3, g(lab.busyMs, 200, 600), "Tapping", lab.busyMs <= 200 ? "The page responds to taps quickly." : "The page is busy for a moment before it responds to taps.", "Cut or delay scripts that aren't needed at the start.");
    if (lab.shift != null) add("speed", "shift", 2, g(lab.shift, 0.1, 0.25), "Steady page", lab.shift <= 0.1 ? "Nothing jumps around while it loads." : "Things move around while the page loads.", "Give pictures and embeds a fixed size.");
    if (lab.bytes != null) add("speed", "size", 1, g(lab.bytes, 2.5e6, 5e6), "Page size", `The first visit downloads ${size(lab.bytes)}${lab.bytes > 2.5e6 ? ", which is heavy on phone data" : ""}.`, "Compress pictures and video, and load lower ones later.");
  } else {
    const bytes = files.reduce((a, b) => a + b, 0) + html.length;
    add("speed", "size", 2, bytes <= 2.5e6 ? "pass" : bytes <= 5e6 ? "warn" : "fail", "Page size", `The first files we could measure add up to ${size(bytes)}.`, "Compress pictures and video, and load lower ones later.");
  }
  add("speed", "reply", 2, ms <= 800 ? "pass" : ms <= 1800 ? "warn" : "fail", "Server", `The site answered our checker in ${secs(Math.max(ms, 100))}.`, "Look at hosting, caching and redirects.");

  // Up and secure
  add("safe", "up", 5, "pass", "Online", "The site is up and answering.");
  const to = plain.res?.headers.get("location") || "";
  const locked = finalUrl.startsWith("https://"), moved = plain.status >= 300 && plain.status < 400 && /^https:/i.test(to);
  add("safe", "https", 5, locked ? "pass" : "fail", "Padlock", locked ? "Visitors get the padlock in their browser." : "The site opens without the padlock.", "Serve the site over HTTPS.");
  if (plain.status) add("safe", "redirect", 2, moved ? "pass" : "fail", "Secure links", moved ? "Old or typed links go to the secure version." : "The unprotected version of the site still opens.", "Redirect http:// to https://.");
  add("safe", "mixed", 2, page.insecure ? "fail" : "pass", "Secure files", page.insecure ? `${plural(page.insecure, "file")} on the page ${page.insecure === 1 ? "loads" : "load"} without protection.` : "Everything we found on the page loads securely.", "Change http:// file links to https://.");
  add("safe", "hsts", 1, h.get("strict-transport-security") ? "pass" : "warn", "Secure browsing", h.get("strict-transport-security") ? "Browsers remember to use the secure version." : "Browsers aren't told to always use the secure version.", "Send a Strict-Transport-Security header.");
  const framed = h.get("x-frame-options") || /frame-ancestors/i.test(h.get("content-security-policy") || "");
  add("safe", "frame", 1, framed ? "pass" : "warn", "Copycat protection", framed ? "Other sites can't show this one inside theirs." : "Another site could show this one inside theirs to trick people.", "Send Content-Security-Policy: frame-ancestors with the sites allowed to frame it.");
  add("safe", "sniff", 1, /nosniff/i.test(h.get("x-content-type-options") || "") ? "pass" : "warn", "File safety", /nosniff/i.test(h.get("x-content-type-options") || "") ? "Browsers are told not to guess file types." : "Browsers are left to guess file types.", "Send X-Content-Type-Options: nosniff.");

  // Easy to use
  add("ease", "phone", 4, /width\s*=\s*device-width/i.test(page.viewport) ? "pass" : "fail", "Phone screens", /width\s*=\s*device-width/i.test(page.viewport) ? "The page is set up for phone screens." : "The page isn't set up for phone screens.", "Add the viewport meta tag.");
  const stuck = /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0*)?\s*(,|$)/i.test(page.viewport);
  add("ease", "zoom", 2, stuck ? "fail" : "pass", "Zooming", stuck ? "Zooming is turned off, which shuts out people who need bigger words." : "People can zoom in to read.", "Remove user-scalable=no and maximum-scale=1.");
  add("ease", "lang", 1, page.lang ? "pass" : "warn", "Language", page.lang ? "Screen readers know which language to speak." : "Screen readers have to guess the language.", "Set lang on the html tag.");
  if (page.images) add("ease", "alt", 3, !page.noAlt ? "pass" : page.noAlt / page.images > 0.25 ? "fail" : "warn", "Picture descriptions", !page.noAlt ? "No picture is missing its description setting." : `${page.noAlt} of ${plural(page.images, "picture")} ${page.noAlt === 1 ? "has" : "have"} no description for people who can't see them.`, "Add alt text, or an empty alt for decoration.");
  if (page.fields) add("ease", "labels", 3, page.bare ? "fail" : "pass", "Form labels", page.bare ? `${plural(page.bare, "form box", "form boxes")} ${page.bare === 1 ? "has" : "have"} no label, so a screen reader can't say what to type.` : "Every form box says what it's for.", "Give each field a label.");
  add("ease", "share", 2, pic?.status === 200 ? "pass" : pic ? "fail" : "warn", "Link preview", pic?.status === 200 ? "A picture shows when someone texts or posts the link." : pic ? "The picture for shared links doesn't load." : "No picture shows when someone texts or posts the link.", "Set og:image to a working 1200 by 630 picture.");
  if (lab?.ease != null) add("ease", "lab", 5, lab.ease >= 90 ? "pass" : lab.ease >= 70 ? "warn" : "fail", "Accessibility test", `Google's accessibility test gave it ${lab.ease} out of 100.`, lab.easeFails.length ? lab.easeFails.join("; ") : "See the Lighthouse accessibility report.");

  const worth = { pass: 1, warn: 0.5, fail: 0 };
  const areas = AREAS.map(({ id, name, weight }) => {
    const scored = checks[id].filter((c) => c.status !== "info");
    const sum = scored.reduce((a, c) => a + c.weight, 0);
    const score = id === "speed" && lab ? lab.score : Math.round((100 * scored.reduce((a, c) => a + c.weight * worth[c.status], 0)) / sum);
    return { id, name, weight, score, checks: checks[id] };
  });
  let score = Math.round(areas.reduce((a, x) => a + x.score * x.weight, 0) / areas.reduce((a, x) => a + x.weight, 0));
  if (!shown) score = Math.min(score, 50); // a site Google can't show isn't healthy, whatever else is fine
  return {
    ...base, finalUrl, score, areas, bots,
    sees: { title: page.title.slice(0, 200), description: page.description.slice(0, 400), headline: (page.h1s.find(Boolean) || "").slice(0, 200), words: page.words },
    speedFrom: lab ? lab.source : "basic",
  };
}

/** The problems worth fixing first, biggest effect on the score first. */
export function topFixes(report, max = 3) {
  return (report.areas || []).flatMap((a) => a.checks.filter((c) => c.status === "fail" || c.status === "warn").map((c) => ({ ...c, area: a.name, cost: a.weight * c.weight * (c.status === "fail" ? 1 : 0.5) / a.checks.reduce((s, x) => s + x.weight, 0) })))
    .sort((a, b) => b.cost - a.cost).slice(0, max);
}

/** What a client sees: no technical fixes, nothing about how to attack the site. */
export function clientReport(r) {
  const soft = (c) => ({ id: c.id, label: c.label, status: c.status, say: c.say });
  return { ...r, areas: r.areas.map((a) => ({ ...a, checks: a.checks.map(soft) })), fixes: topFixes(r).map((c) => ({ ...soft(c), area: c.area })), visitors: undefined };
}

/* ---------- storage: migration 0016 ---------- */
const KEEP = 12;
const row = (r) => ({ ...JSON.parse(r.report), id: r.id });

export async function latestReports(db) {
  const { results } = await db.prepare("SELECT * FROM site_health WHERE id IN (SELECT MAX(id) FROM site_health GROUP BY website_id)").all();
  return Object.fromEntries((results || []).map((r) => [r.website_id, row(r)]));
}
export async function siteHistory(db, websiteId) {
  const { results } = await db.prepare("SELECT score, checked_at FROM site_health WHERE website_id = ? ORDER BY id DESC LIMIT ?").bind(websiteId, KEEP).all();
  return (results || []).map((r) => ({ score: r.score, at: r.checked_at })).reverse();
}
export async function latestReport(db, websiteId) {
  const r = await db.prepare("SELECT * FROM site_health WHERE website_id = ? ORDER BY id DESC LIMIT 1").bind(websiteId).first();
  return r ? row(r) : null;
}
/** Saves a report. What AI customers found stays with the site until they run again. */
export async function saveReport(db, websiteId, report) {
  const before = report.visitors ? null : await latestReport(db, websiteId);
  const full = before?.visitors ? { ...report, visitors: before.visitors } : report;
  await db.prepare("INSERT INTO site_health (website_id, score, report, checked_at) VALUES (?, ?, ?, ?)").bind(websiteId, full.score, JSON.stringify(full), full.checkedAt).run();
  await db.prepare("DELETE FROM site_health WHERE website_id = ? AND id NOT IN (SELECT id FROM site_health WHERE website_id = ? ORDER BY id DESC LIMIT ?)").bind(websiteId, websiteId, KEEP).run();
  return full;
}
export async function sharedSites(db) {
  const { results } = await db.prepare("SELECT website_id FROM site_health_shared").all();
  return (results || []).map((r) => r.website_id);
}
export async function setShared(db, websiteId, on) {
  await (on
    ? db.prepare("INSERT OR IGNORE INTO site_health_shared (website_id) VALUES (?)").bind(websiteId)
    : db.prepare("DELETE FROM site_health_shared WHERE website_id = ?").bind(websiteId)).run();
}
