#!/usr/bin/env node
/**
 * Build Stripe booking pages from data/pricing.json
 * Output: book/<basename from bookUrl or id>.html + book/index.html
 *
 * Run: node scripts/build-book-pages.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "book");

function readJson(path) {
  return JSON.parse(readFileSync(join(ROOT, path), "utf8"));
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function bookBasename(tier) {
  const raw = tier.bookUrl || `/book/${tier.id}.html`;
  const name = String(raw).replace(/^\/book\//, "").replace(/^\//, "");
  return name.endsWith(".html") ? name : `${name}.html`;
}

// Offers live under categories → services → offers; only offers with a Stripe
// config get a booking page (the rest are quote-first via /contact.html).
function collectTiers(data) {
  return (data.categories || [])
    .filter((c) => !c.retired) // retired packages are no longer sold (see data/pricing.json _readme)
    .flatMap((c) => c.services || [])
    .flatMap((s) => s.offers || [])
    .filter((t) => t && t.id && t.stripe);
}

function renderIncludes(items) {
  if (!items || !items.length) return "";
  return (
    '<ul class="book-includes" role="list">' +
    items.map((i) => `<li>${escapeHtml(i)}</li>`).join("") +
    "</ul>"
  );
}

function renderBaseMetrics(tier) {
  const c = tier.baseCounts || {};
  const units = [
    ["pages", c.pages, "Pages"],
    ["photos", c.photos, "Edited photos"],
    ["videos", c.videos, "Short videos"],
    ["shootMinutes", c.shootMinutes, "Shoot", (n) => n % 60 === 0 ? n / 60 + " hr" : n + " min"],
    ["products", c.products, "Shopify products"],
    ["campaigns", c.campaigns, "Meta campaigns"]
  ].filter(([, value]) => Number(value) > 0);
  if (!units.length) return "";
  return '<div class="book-base-metrics" aria-label="Base package quantities">' +
    units.map(([, value, label, format]) =>
      '<div class="book-base-metric"><strong>' +
      escapeHtml(format ? format(value) : value) +
      '</strong><span>' + escapeHtml(label) + '</span></div>').join("") +
    '</div>';
}

function pageShell({ title, description, canonical, bodyClass, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <script id="swft-mode">(function(){var m;try{m=localStorage.getItem("swft-mode")}catch(e){}document.documentElement.setAttribute("data-mode",m==="light"||m==="system"?m:"dark")})();</script>
  <meta charset="utf-8">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:image" content="https://www.swftstudios.com/images/swft-thumbnail.webp">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <link rel="preload" href="/fonts/InterTight-Variable.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/css/swft-site.css?v=20261227-notes">
  <link rel="stylesheet" href="/css/page-shell.css?v=20261105-r2">
  <link rel="stylesheet" href="/css/contact-page.css?v=20261105-r2">
  <link rel="stylesheet" href="/css/growth-audit.css?v=20261105-r2">
  <link rel="stylesheet" href="/css/book-tier.css?v=20261105-r2">
  <link href="/images/favicon.webp" rel="shortcut icon" type="image/x-icon">
</head>
<body class="${escapeHtml(bodyClass)}">
  <div id="swft-nav" data-active="pricing"></div>
  <main>
    <div class="ps-shell">
${body}
    </div>
  </main>
  <script src="/js/swft-analytics.js?v=20261104-ga4"></script>
  <script src="/js/swft-nav.js?v=20261227-notes"></script>
</body>
</html>
`;
}

function renderTierPage(tier) {
  const stripe = tier.stripe;
  const title = `Book ${tier.name} | SWFT Studios`;
  const description = `${tier.description} Customize your request, then book the base at ${stripe.priceDisplay} or ask for a custom quote.`;
  const canonical = `https://www.swftstudios.com/book/${bookBasename(tier)}`;
  const modeLabel = stripe.mode === "subscription" ? "Monthly retainer" : "One-time project";
  const cta = stripe.ctaLabel || `Pay ${stripe.priceDisplay} to start`;

  const body = `
      <header class="ps-hero ps-hero--left book-page">
        <p class="ps-eyebrow">${escapeHtml(modeLabel)}</p>
        <h1 class="ps-title">Make <span class="ps-accent">${escapeHtml(tier.name)}</span> yours.</h1>
        <p class="ps-lead">Build a request that feels like your business. Choose the features, content and details you want, <mark class="an an-hl">one step at a time</mark>.</p>
        <div class="book-price-chip" aria-label="Checkout amount">
          <strong>${escapeHtml(tier.priceLabel)}</strong>
          <span>${stripe.mode === "subscription" ? "Base monthly plan" : "Base project"} · Extra requests quoted separately</span>
        </div>
      </header>

      <div class="book-flow-progress" aria-label="Order progress">
        <span data-book-progress="0" aria-current="step">01 <b>Customize</b></span>
        <span data-book-progress="1">02 <b>Your business</b></span>
        <span data-book-progress="2">03 <b>Review</b></span>
      </div>
      <div class="book-grid">
        <aside class="book-inclusions" aria-label="Project details">
          <h2 class="ps-title" style="font-size:1.25rem;margin-bottom:1rem;">Good to know</h2>
          ${
            tier.scopeDriver
              ? `<p class="book-note">${escapeHtml(tier.scopeDriver)}</p>`
              : ""
          }
          <p class="book-note">${escapeHtml(stripe.billingNote || "")}</p>
          <p class="book-alt">Not sure this is the right fit? <a href="/growth-guide.html">Get the Free SWFT Growth Guide</a> or <a href="/pricing.html#${escapeHtml(tier.id)}">compare all pricing</a>.</p>
        </aside>

        <div class="ga-form-card book-order-panel">
          <div id="book-status" class="ga-status" role="alert" hidden></div>
          <form id="book-tier-form" data-tier-id="${escapeHtml(tier.id)}" data-base-price="${escapeHtml(stripe.priceDisplay)}" data-billing-mode="${escapeHtml(stripe.mode)}" data-base-photos="${escapeHtml(tier.baseCounts?.photos || 0)}" data-base-videos="${escapeHtml(tier.baseCounts?.videos || 0)}" data-base-pages="${escapeHtml(tier.baseCounts?.pages || 0)}" data-base-shoot-minutes="${escapeHtml(tier.baseCounts?.shootMinutes || 0)}" data-base-profiles="${escapeHtml(tier.baseCounts?.profiles || 0)}" novalidate>
            <section class="book-step" data-book-step="0" aria-label="Customize your order">
              <p class="book-step-kicker">01 / MAKE IT YOURS</p>
              <h2>What are we creating together?</h2>
              <p class="book-step-lead">Here is what you already get at the starting price. Then make it yours with extras, only if you need them.</p>
              <div class="book-base-included" aria-labelledby="book-base-heading">
                <div class="book-base-header">
                  <p class="book-base-eyebrow">YOUR BASE PACKAGE <span class="book-base-badge">Included</span></p>
                  <h3 id="book-base-heading">${escapeHtml(tier.name)}</h3>
                  <strong class="book-base-price">${escapeHtml(tier.priceLabel)}</strong>
                  <p class="book-base-intro">Everything below is part of your starting package, not an add-on.</p>
                </div>
                ${renderBaseMetrics(tier)}
                <h4 class="book-base-includes-label">EVERYTHING INCLUDED</h4>
                ${renderIncludes(tier.includes)}
                ${tier.rhythm ? `<h4 class="book-base-includes-label">${escapeHtml(String(tier.rhythm.title || "How each month runs").toUpperCase())}</h4>${renderIncludes(tier.rhythm.steps)}` : ""}
                ${tier.handoff ? `<h4 class="book-base-includes-label">AT HANDOFF</h4>${renderIncludes(tier.handoff)}` : ""}
                <p class="book-base-scope">${escapeHtml(tier.baseScopeNote || tier.scopeDriver || "We confirm the final included scope with you before work begins.")}</p>
              </div>
              <div id="book-configurator"></div>
              <div class="book-actions"><button type="button" class="book-action-primary" data-book-next>Continue to your details →</button></div>
            </section>
            <section class="book-step" data-book-step="1" aria-label="Your business details" hidden>
              <p class="book-step-kicker">02 / THE DETAILS</p>
              <h2>Tell us about your business</h2>
              <p class="book-step-lead">A few details help us make your order feel like yours.</p>
            <div class="ga-hp" aria-hidden="true">
              <label for="swft_hp_confirm">Leave blank</label>
              <input type="hidden" id="swft_hp_confirm" name="swft_hp_confirm" value="">
            </div>
            <div class="ga-field">
              <label for="book-name">Name <span class="req">*</span></label>
              <input type="text" id="book-name" name="name" required autocomplete="name" placeholder="Jane Smith">
            </div>
            <div class="ga-field">
              <label for="book-email">Email <span class="req">*</span></label>
              <input type="email" id="book-email" name="email" required autocomplete="email" placeholder="name@example.com">
            </div>
            <div class="ga-field">
              <label for="book-phone">Phone <span style="text-transform:none;letter-spacing:0;font-weight:400">(optional)</span></label>
              <input type="tel" id="book-phone" name="phone" autocomplete="tel" placeholder="(201) 555-0123">
            </div>
            <div class="ga-field">
              <label for="book-business">Business name <span class="req">*</span></label>
              <input type="text" id="book-business" name="businessName" required autocomplete="organization" placeholder="Acme Corporation">
            </div>
            <div class="ga-field">
              <label for="book-website">Website or social</label>
              <input type="text" id="book-website" name="website" placeholder="https:// or @handle">
            </div>
            <div class="ga-field">
              <label for="book-timeline">When would you like to get started?</label>
              <select id="book-timeline" name="timeline"><option value="">Choose a timeline (optional)</option><option>As soon as possible</option><option>Within 2 to 4 weeks</option><option>Within 1 to 2 months</option><option>Just exploring</option></select>
            </div>
            <div class="ga-field">
              <label for="book-platform">Preferred platform (if applicable)</label>
              <select id="book-platform" name="platform"><option value="">Open to your recommendation</option><option>Webflow</option><option>Shopify</option><option>Keep my existing site</option><option>Not sure / not building a site</option></select>
            </div>
            <div class="ga-field">
              <label for="book-notes">Tell us what you&#39;re envisioning</label>
              <textarea id="book-notes" name="notes" rows="3" placeholder="Locations, timelines, content you already have…"></textarea>
            </div>
            <div class="book-actions"><button type="button" class="book-action-back" data-book-back>← Back</button><button type="button" class="book-action-primary" data-book-next>Review your order →</button></div>
            </section>
            <section class="book-step" data-book-step="2" aria-label="Review and confirm" hidden>
              <p class="book-step-kicker">03 / ALMOST THERE</p>
              <h2>Review your order</h2>
              <p class="book-step-lead">Make sure we have it right before sending your request.</p>
              <div class="book-base-review" aria-label="Included in your base package">
                <h3>Included in your base package <span>✓ No add-on charge</span></h3>
                ${renderBaseMetrics(tier)}
                ${renderIncludes(tier.includes)}
              </div>
              <div id="book-order-summary" aria-live="polite"></div>
              <label class="book-quote-option" for="book-quote-first"><input type="checkbox" id="book-quote-first"><span><strong>I&#39;d like a quote before paying</strong><small>No payment today. We&#39;ll review your request and email a scoped quote.</small></span></label>
              <p id="book-payment-explainer" class="book-payment-explainer"></p>
            <div class="ga-field">
              <label for="book-consent" style="text-transform:none;letter-spacing:0;font-weight:500;display:flex;gap:0.55rem;align-items:flex-start;line-height:1.4;">
                <input type="checkbox" id="book-consent" name="consent" required style="margin-top:0.2rem;flex:0 0 auto;width:auto;min-height:0;">
                <span id="book-consent-label">I understand this starts checkout at <strong>${escapeHtml(stripe.priceDisplay)}</strong> for the base ${stripe.mode === "subscription" ? "monthly plan" : "project"}; optional extras require my approval of a separate quote. <span class="req">*</span></span>
              </label>
            </div>
            <div class="book-actions"><button type="button" class="book-action-back" data-book-back>← Back</button>
            <button type="submit" id="book-submit" class="button is-course w-inline-block book-submit" style="flex:1;min-width:11rem;border:0;cursor:pointer;">
              <div class="button_bg"></div>
              <div class="button_text">${escapeHtml(cta)}</div>
            </button></div>
            </section>
          </form>
          <noscript><p class="book-note">JavaScript is needed to customize your order. <a href="/growth-guide.html">Tell us about your project here instead.</a></p></noscript>
        </div>
      </div>`;

  return pageShell({
    title,
    description,
    canonical,
    bodyClass: "ps-page book-page",
    body,
  }).replace(
    '<script src="/js/swft-nav.js?v=20261227-notes"></script>\n</body>',
    '<script src="/js/swft-nav.js?v=20261227-notes"></script>\n  <script src="/js/book-tier-form.js?v=20261104-pay"></script>\n</body>'
  );
}

function renderIndex(tiers) {
  const cards = tiers
    .map((tier) => {
      const stripe = tier.stripe;
      return (
        `<a class="book-hub-card" href="${escapeHtml(bookBasename(tier))}">` +
        `<h2>${escapeHtml(tier.name)}</h2>` +
        `<div class="book-hub-price">${escapeHtml(tier.priceLabel)}</div>` +
        `${tier.priceNote ? `<p>${escapeHtml(tier.priceNote)}</p>` : ""}` +
        `<p>${escapeHtml(tier.description)}</p>` +
        `</a>`
      );
    })
    .join("\n");

  const body = `
      <header class="ps-hero ps-hero--left">
        <p class="ps-eyebrow">Stripe booking</p>
        <h1 class="ps-title">Choose your <span class="ps-accent">offer</span></h1>
        <p class="ps-lead">Each page collects your details and opens Stripe Checkout at the starting price for that tier.</p>
      </header>
      <div class="book-hub-grid">
${cards}
      </div>
      <p class="book-alt">Prefer a recommendation first? <a href="/growth-guide.html">Get the Free SWFT Growth Guide</a>.</p>
`;

  return pageShell({
    title: "Book a SWFT Offer | SWFT Studios",
    description:
      "Book GBP Content Refresh, Website Only, Website + Content, or a growth retainer with secure Stripe Checkout.",
    canonical: "https://www.swftstudios.com/book/",
    bodyClass: "ps-page book-page",
    body,
  });
}

function renderThankYou() {
  const body = `
      <header class="ps-hero ps-hero--left">
        <p class="ps-eyebrow">Payment received</p>
        <h1 class="ps-title">You&rsquo;re booked. Let&rsquo;s get started.</h1>
        <p class="ps-lead">Your receipt is on its way to your inbox. Pick a time for your kickoff call now and we&rsquo;ll come prepared with a plan.</p>
        <div class="mf-actions" style="margin-top:1.5rem;">
          <a href="https://cal.com/swftstudios/swft-meeting" target="_blank" rel="noopener noreferrer" class="button is-course w-inline-block">
            <div class="button_bg"></div>
            <div class="button_text">Book your kickoff call</div>
          </a>
        </div>
      </header>
      <div class="ga-steps">
        <article class="ga-step">
          <div class="ga-step-num">01</div>
          <h3>Kickoff call</h3>
          <p>We confirm goals, the assets you already have and the exact scope. If we don&rsquo;t hear from you, we&rsquo;ll reach out within one business day.</p>
        </article>
        <article class="ga-step">
          <div class="ga-step-num">02</div>
          <h3>We lock the schedule</h3>
          <p>Shoot dates (if needed), milestones and launch targets get scheduled with you directly.</p>
        </article>
        <article class="ga-step">
          <div class="ga-step-num">03</div>
          <h3>We build and deliver</h3>
          <p>Paid a deposit? The balance is invoiced before delivery. Monthly plans can be updated or cancelled anytime from the link in your receipt.</p>
        </article>
      </div>
      <p class="book-alt" style="margin-top:1.5rem;">Questions? <a href="mailto:hello@swftstudios.com">hello@swftstudios.com</a></p>
`;

  return pageShell({
    title: "Booking Confirmed | SWFT Studios",
    description: "Your SWFT Stripe booking is confirmed. We'll follow up to lock scope and schedule.",
    canonical: "https://www.swftstudios.com/book/thank-you.html",
    bodyClass: "ps-page book-page ga-page",
    body,
  }).replace(
    '<meta name="description"',
    '<meta name="robots" content="noindex">\n  <meta name="description"'
  );
}

const pricing = readJson("data/pricing.json");
const tiers = collectTiers(pricing);
if (!tiers.length) {
  console.error("No tiers with stripe config found in data/pricing.json");
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, "index.html"), renderIndex(tiers));
writeFileSync(join(OUT_DIR, "thank-you.html"), renderThankYou());
for (const tier of tiers) {
  const file = bookBasename(tier);
  writeFileSync(join(OUT_DIR, file), renderTierPage(tier));
  console.log(`Wrote book/${file}`);
}

writeFileSync(
  join(OUT_DIR, "gbp-refresh.html"),
  `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>GBP Content Refresh | SWFT Studios</title>
  <link rel="canonical" href="https://www.swftstudios.com/book/gbp-content-refresh.html">
  <meta http-equiv="refresh" content="0;url=/book/gbp-content-refresh.html">
  <script>location.replace("/book/gbp-content-refresh.html" + location.search);</script>
</head>
<body>
  <p>This offer is at <a href="/book/gbp-content-refresh.html">GBP Content Refresh</a>.</p>
</body>
</html>
`
);
console.log("Wrote book/gbp-refresh.html (redirect to gbp-content-refresh.html)");
console.log(`Wrote book/index.html and book/thank-you.html (${tiers.length} tiers)`);
