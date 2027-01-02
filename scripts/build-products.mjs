#!/usr/bin/env node
/**
 * Build products.html: every project in data/portfolio-projects.json marked "ownProduct"
 * (apps) or "ownBusiness" (businesses), each with its case study and a button to the product itself.
 *   npm run build:products   (part of build:case-pages)
 * Head, menu and scripts come from work.html, so the page follows the rest of the site.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml as esc } from "./lib/case-study-copy.mjs";
import { publicProjects } from "./build-mono-sections.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://www.swftstudios.com";
const all = publicProjects(JSON.parse(readFileSync(join(ROOT, "data/portfolio-projects.json"), "utf8")));
const products = all.filter((p) => p.ownProduct);
const businesses = all.filter((p) => p.ownBusiness);
const ours = [...products, ...businesses];
const work = readFileSync(join(ROOT, "work.html"), "utf8");
const pick = (re) => {
  const m = work.match(re);
  if (!m) throw new Error(`work.html no longer matches ${re}`);
  return m[0];
};

const TITLE = "Our Products | Apps &amp; Businesses by SWFT Studios";
const DESC = `Apps and businesses SWFT Studios built and runs, from ${products[0].name} and ${products[1].name} to ${businesses.map((p) => p.name).join(" and ")}. Open one, or read how we made it.`;
const small = (img, w) => img.replace(/\.webp$/, `-p-${w}.webp`);

const card = (p) => `<li class="pr-card">
  <a class="pr-card__media" href="/case-study/${p.slug}.html" tabindex="-1" aria-hidden="true"><img src="/${esc(p.image)}" srcset="/${esc(small(p.image, 500))} 500w, /${esc(small(p.image, 800))} 800w, /${esc(p.image)} 1440w" sizes="(max-width: 760px) 92vw, 480px" alt="" loading="lazy" decoding="async"></a>
  <div class="pr-card__row"><h3>${esc(p.name)}</h3><span class="mf-label mf-label--muted">${esc(p.ownBusiness ? "SWFT business" : p.stage)}</span></div>
  <p>${esc(p.highlight)}</p>
  <div class="mf-actions"><a class="mf-btn mf-btn--sm" href="${esc(p.liveUrl)}" target="_blank" rel="noopener" aria-label="${esc(p.name)}: ${esc(p.cta)}">${esc(p.cta)} <span class="mf-arrow" aria-hidden="true">↗</span></a><a class="mf-btn mf-btn--sm mf-btn--ghost" href="/case-study/${p.slug}.html" aria-label="${esc(p.name)} case study">Case study</a></div>
</li>`;

const group = (list, label, id) => `    <section class="mf-section mf-section--tight" aria-labelledby="${id}">
      <div class="mf-wrap">
        <h2 class="mf-label" id="${id}">(${label})</h2>
        <ul class="pr-list">
${list.map(card).join("\n")}
        </ul>
      </div>
    </section>`;

const ld = JSON.stringify({
  "@context": "https://schema.org", "@type": "ItemList", name: "SWFT Studios products",
  itemListElement: ours.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: `${SITE}/case-study/${p.slug}.html` })),
}).replace(/</g, "\\u003c");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  ${pick(/<script id="swft-mode">[\s\S]*?<\/script>/)}
  <meta charset="utf-8">
  <title>${TITLE}</title>
  <meta name="description" content="${esc(DESC)}">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="canonical" href="${SITE}/products.html">
  <meta property="og:title" content="Our Products | SWFT Studios">
  <meta property="og:description" content="Apps and businesses we built and run ourselves.">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE}/products.html">
  <meta property="og:image" content="${SITE}/${products[0].image}">
  <meta name="twitter:card" content="summary_large_image">
  ${pick(/<link rel="preload"[\s\S]*?(?=\s*<\/head>)/)}
  <link rel="stylesheet" href="/css/products.css?v=20270101">
  <script type="application/ld+json">${ld}</script>
</head>
<body data-barba="wrapper" class="mf-page">
  <div id="swft-nav" data-active="work"></div>

  <main id="main" data-barba="container" data-barba-namespace="products">
    <section class="mf-hero mf-hero--page" aria-labelledby="products-title">
      <div class="mf-wrap">
        <p class="mf-label">(Our own products)</p>
        <h1 class="mf-h1" id="products-title">We build for ourselves <span class="mf-script">too.</span></h1>
        <p class="mf-lead">${products.length} apps and ${businesses.length} businesses of our own. <mark class="an an-hl">Open one and try it</mark>, then see how we made it. <span class="is-muted">What we learn on ours goes into yours.</span></p>
      </div>
    </section>

${group(products.filter((p) => p.category === "webapp"), "Web apps", "products-web")}

${group(products.filter((p) => p.category === "iosapp"), "iOS apps", "products-ios")}

${group(businesses, "SWFT businesses", "products-businesses")}

    <section class="mf-section mf-section--tight" aria-labelledby="products-cta-title">
      <div class="mf-wrap">
        <div class="mf-band" data-mf-reveal>
          <p class="mf-label">(Your product next?)</p>
          <h2 class="mf-h2" id="products-cta-title">Have an app <span class="mf-script">in mind?</span></h2>
          <p class="mf-body">Tell us who it's for and what it should do. We'll send back a scope.</p>
          <div class="mf-actions">
            <a class="mf-btn" href="/contact.html?service=apps&amp;source=products">Start a project <span class="mf-arrow" aria-hidden="true">↗</span></a>
            <a class="mf-btn mf-btn--ghost" href="/apps.html">How we build apps</a>
          </div>
        </div>
      </div>
    </section>
  </main>

${pick(/  <script src="\/js\/swft-analytics[\s\S]*<\/html>\s*$/).replace(/\s*<script src="\/js\/project-carousel[^>]*><\/script>/, "")}`;
writeFileSync(join(ROOT, "products.html"), html);
console.log(`products.html: ${products.length} products, ${businesses.length} businesses`);
