#!/usr/bin/env node
/**
 * Build the three public offers (Site Plan, Content, Quick Wins) and the
 * "Also available" list from data/pricing.json into the static pages:
 *
 *   index.html           offers:home   → three offer cards with a price and a button each
 *   pricing.html         offers:plans  → every tier: price, what you get, who delivers, where
 *                        offers:faq    → FAQ (and the FAQPage JSON-LD in offers:faq-schema)
 *   also-available.html  offers:also   → services quoted on request
 *
 * Only the blocks between the markers are rewritten. Run: npm run build:offers
 * The `retired` category is never rendered.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { withNotes } from "./lib/notes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const pricing = JSON.parse(read("data/pricing.json"));
const services = JSON.parse(read("data/services.json"));
const CAL = "https://cal.com/swftstudios/swft-meeting";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ext = (href) => /^https?:/.test(href) ? ' target="_blank" rel="noopener" data-funnel-cta="calendar"' : "";
const check = '<svg class="of-check" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m6.5 12.3 3.5 3.5 7.5-7.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const publicCats = pricing.categories.filter((c) => !c.retired && !c.alsoAvailable);
const alsoCat = pricing.categories.find((c) => c.alsoAvailable);
const offersOf = (c) => c.services.flatMap((s) => s.offers || []);
const price = (o) => o.priceLabel.replace(/\/mo$/, "");
const per = (o) => (/\/mo$/.test(o.priceLabel) ? "/mo" : "");

// Lowest price in a category, e.g. "From $249/mo".
function fromLabel(c) {
  const list = offersOf(c).map((o) => ({ o, n: Number(o.priceLabel.replace(/[^0-9]/g, "")) }));
  const low = list.sort((a, b) => a.n - b.n)[0].o;
  return { amount: price(low), per: per(low) };
}

// Home card copy; prices in the bullets come from the offers themselves.
const tail = (o) => o.priceNote.replace(/^one-time · /, "");
const HOME_COPY = {
  "site-plan": { num: "01 / Core", bullets: (os) => ["Your website designed, hosted and kept current", "Booking forms, review requests and lead follow-up on Booked"], cta: "Book a call", href: CAL },
  content: { num: "02 / Content", bullets: (os) => ["Photo and vertical video shot on your job sites", ...os.map((o) => `${o.name} ${o.priceLabel}: ${o.includes.slice(1, 3).map((x) => x.replace(/^./, (c) => c.toLowerCase())).join(", ")}`)], cta: "Book a Content Day", href: "/contact.html?service=content-day" },
  "quick-wins": { num: "03 / Fixed price", bullets: (os) => os.map((o) => `${o.name} ${o.priceLabel}, ${tail(o)}`), cta: "Get a teardown", href: "/contact.html?service=teardown" },
};

// Add or drop an offer without leaving the page (js/cart.js)
const toggle = (o) => `<button type="button" class="mf-btn mf-btn--sm mf-btn--ghost cart-toggle" data-cart-toggle="${esc(o.id)}" data-name="${esc(o.name)}" aria-pressed="false" aria-label="Add ${esc(o.name)}"><span aria-hidden="true">+</span> Add</button>`;
const picks = (os) => `<div class="of-picks" role="group" aria-label="Add to your cart">${os.map((o) => `<button type="button" class="of-pick" data-cart-toggle="${esc(o.id)}" data-name="${esc(o.name)}" aria-pressed="false"><span class="mf-visually-hidden">Add </span><span>${esc(o.name)}</span><span class="of-pick__price">${esc(o.priceLabel)}</span><i data-toggle-mark aria-hidden="true">+</i></button>`).join("")}</div>`;

function homeBlock() {
  return `<div class="of-cards of-cards--home">\n` + publicCats.map((c) => {
    const h = HOME_COPY[c.id];
    const f = fromLabel(c);
    return `  <article class="of-card${c.id === "site-plan" ? " of-card--featured" : ""}" id="home-${esc(c.id)}">
    <p class="of-card__num">${esc(h.num)}</p>
    <h3 class="of-card__title">${esc(c.label)}</h3>
    <p class="of-card__lead">${esc(c.tagline)}</p>
    <p class="of-card__price"><span>From</span> <b>${esc(f.amount)}</b>${f.per ? `<span>${f.per}</span>` : ""}</p>
    <ul class="of-list">${h.bullets(offersOf(c)).map((b) => `<li>${check}<span>${esc(b)}</span></li>`).join("")}</ul>
    ${picks(offersOf(c))}
    <div class="of-card__actions"><a class="mf-btn mf-btn--sm" href="${esc(h.href)}"${ext(h.href)}>${esc(h.cta)} <span class="mf-arrow" aria-hidden="true">↗</span></a><a class="mf-link" href="/pricing.html#${esc(c.id)}">What you get</a></div>
  </article>`;
  }).join("\n") + `\n</div>`;
}

function tierCard(o) {
  return `    <article class="of-card${o.featured ? " of-card--featured" : ""}" id="${esc(o.id)}">
      ${o.featured ? '<p class="of-card__badge">Most popular</p>' : ""}
      <p class="of-card__num">${esc(o.kind)}</p>
      <h3 class="of-card__title">${esc(o.name)}</h3>
      <p class="of-card__price"><b>${esc(price(o))}</b>${per(o) ? `<span>${per(o)}</span>` : ""}</p>
      <p class="of-card__note">${esc(o.priceNote)}</p>
      <p class="of-card__lead">${esc(o.description)}</p>
      <ul class="of-list">${(o.includes || []).map((i) => `<li>${check}<span>${esc(i)}</span></li>`).join("")}</ul>
      <dl class="of-meta">
        <div><dt>Who delivers</dt><dd>${esc(o.delivers)}</dd></div>
        <div><dt>Where</dt><dd>${esc(o.where)}</dd></div>
      </dl>
      ${o.notIncluded ? `<p class="of-card__fine"><b>Not included:</b> ${esc(o.notIncluded)}</p>` : ""}
      <div class="of-card__actions"><a class="mf-btn mf-btn--sm${o.featured ? "" : " mf-btn--ghost"}" href="${esc(o.ctaUrl)}"${ext(o.ctaUrl)}>${esc(o.cta)} <span class="mf-arrow" aria-hidden="true">↗</span></a>${toggle(o)}</div>
    </article>`.replace(/\n\s*\n/g, "\n");
}

function plansBlock() {
  return publicCats.map((c, i) => `<section class="of-group" id="${esc(c.id)}" aria-labelledby="${esc(c.id)}-title">
  <div class="of-group__head">
    <div><p class="mf-label">(0${i + 1} / ${esc(c.label)})</p><h2 class="mf-h2" id="${esc(c.id)}-title">${esc(c.label)}</h2></div>
    <p class="mf-body">${esc(c.intro)}</p>
  </div>
  <div class="of-cards">
${offersOf(c).map(tierCard).join("\n")}
  </div>
</section>`).join("\n");
}

function faqBlock() {
  return `<div class="mf-faq">\n` + pricing.faq.map((f) => `  <details><summary>${esc(f.q)}</summary><div><p>${esc(f.a)}</p></div></details>`).join("\n") + `\n</div>`;
}

function faqSchema() {
  const json = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: pricing.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
  return `<script type="application/ld+json">${JSON.stringify(json)}</script>`;
}

// One row per "also available" service: page link (if any) and a quote link.
const ALSO = [
  { id: "apps", name: "Mobile and web apps", line: "iPhone, Android and web apps, customer portals and booking apps.", page: "/apps.html", quote: "apps" },
  { id: "software", name: "Custom software and CRMs", line: "A CRM, job board or dashboard built around how your team works.", page: "/software.html", quote: "software" },
  { id: "marketing", name: "Paid ads", line: "Meta and Google ads run on their own, outside a Site Plan.", page: "/marketing.html", quote: "marketing" },
  { id: "analytics", name: "Tracking and reporting", line: "Call, form and booking tracking for sites we don't host. Included in Booked and Pro.", page: "/analytics.html", quote: "analytics" },
  { id: "automations", name: "Standalone automations", line: "Follow-up, reminders and review requests for an existing site. Included in Booked and Pro.", page: "/automations.html", quote: "automations" },
  { id: "live-streaming", name: "Live streaming", line: "Single and multi-camera streams for events, services and launches.", page: null, quote: "live-streaming" },
  { id: "social-media", name: "Social media management", line: "Planning, posting and replies on your accounts every month.", page: null, quote: "social-media" },
];

function alsoBlock() {
  const known = new Set(services.services.map((s) => s.slug));
  return `<ul class="of-also">\n` + ALSO.map((a) => `  <li class="of-also__row" id="also-${esc(a.id)}">
    <div><h3>${esc(a.name)}</h3><p>${esc(a.line)}</p></div>
    <p class="of-also__price">Quoted on request</p>
    <div class="of-card__actions"><a class="mf-btn mf-btn--sm" href="/contact.html?service=${esc(a.quote)}">Request a quote</a>${a.page && known.has(a.page.slice(1, -5)) ? `<a class="mf-link" href="${esc(a.page)}">Details</a>` : ""}</div>
  </li>`).join("\n") + `\n</ul>`;
}

const pages = new Set();
function replace(file, name, html) {
  const src = read(file);
  const re = new RegExp(`(<!-- offers:${name}:start -->)[\\s\\S]*?(<!-- offers:${name}:end -->)`);
  if (!re.test(src)) throw new Error(`${file}: missing <!-- offers:${name}:start/end --> markers`);
  const out = src.replace(re, (_, a, b) => `${a}\n${html}\n${b}`);
  pages.add(file);
  if (out !== src) writeFileSync(join(ROOT, file), out);
  console.log(`${file}: offers:${name}`);
}

if (alsoCat == null) throw new Error("data/pricing.json: no alsoAvailable category");
replace("index.html", "home", homeBlock());
replace("pricing.html", "plans", plansBlock());
replace("pricing.html", "faq", faqBlock());
replace("pricing.html", "faq-schema", faqSchema());
replace("also-available.html", "also", alsoBlock());
// The highlighter goes on last, once every block of a page is in place.
for (const file of pages) { const src = read(file), out = withNotes(file, src); if (out !== src) writeFileSync(join(ROOT, file), out); }
