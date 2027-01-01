#!/usr/bin/env node
/**
 * Add case study pages for projects in data/portfolio-projects.json that don't have one yet,
 * and refresh the Previous / Next links on every public case study.
 *   npm run build:case-pages
 * A new page starts as a copy of a current one, so it carries today's head tags, styles and
 * footer. Existing pages keep their layout. Copy then comes from update-case-study-copy.mjs,
 * and the problem / cut / outcome visual from data/case-cuts.json (build:cuts).
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml as esc, domain } from "./lib/case-study-copy.mjs";
import { publicProjects } from "./build-mono-sections.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODEL = "snooze-lane";
const projects = JSON.parse(readFileSync(join(ROOT, "data/portfolio-projects.json"), "utf8"));
const page = (slug) => join(ROOT, "case-study", `${slug}.html`);
const model = projects.find((p) => p.slug === MODEL);

function swap(html, find, put) {
  if (!html.includes(find)) throw new Error(`${MODEL}.html no longer contains: ${find}`);
  return html.split(find).join(put);
}

const row = (html, label, value) => {
  const re = new RegExp(`(<dt>)${label}(</dt>\\s*<dd>)[\\s\\S]*?(</dd>)`);
  if (!re.test(html)) throw new Error(`${MODEL}.html has no "${label}" row`);
  return html.replace(re, (_, a, b, c) => a + value[0] + b + value[1] + c);
};

function create(p) {
  let html = readFileSync(page(MODEL), "utf8");
  html = html.replace(/<!-- case-cut:start -->[\s\S]*?<!-- case-cut:end -->\s*/, "");
  html = swap(html, `/${model.image}`, `/${p.image}`);
  html = swap(html, model.liveUrl, esc(p.liveUrl));
  html = swap(html, model.name, esc(p.name));
  return facts(html, p);
}

/** Tags, sidebar and floating button. Runs on new pages, and every time on SWFT's own products and businesses. */
function facts(html, p) {
  html = html.replace(/(<div class="cs-tag-row">)[\s\S]*?(<\/div>)/, (_, a, b) => a + p.tags.map((t) => `<span class="cs-tag-pill">${esc(t)}</span>`).join("") + b);
  html = row(html, "(?:Client|Made by|Owned by)", p.ownBusiness ? ["Owned by", "SWFT Studios"] : p.ownProduct ? ["Made by", "SWFT Studios"] : ["Client", esc(p.name)]);
  html = row(html, "Category", ["Category", esc(p.categoryLabel)]);
  html = row(html, "Services", ["Services", esc(p.services)]);
  html = row(html, "(?:Website|Live at)", [p.ownProduct ? "Live at" : "Website", `<a href="${esc(p.liveUrl)}" target="_blank" rel="noopener">${domain(p.liveUrl)}</a>`]);
  const cta = p.cta || "View Website";
  return html.replace(/(class="cs-floating-cta[^>]*aria-label=")[^"]*("[\s\S]*?<\/svg>\s*)[^<]*?(\s*<\/a>)/, (_, a, b, c) => `${a}${esc(p.name)}: ${esc(cta)}${b}${esc(cta)}${c}`);
}

/** Links to the rest of what SWFT owns, above Previous / Next. A business also shows the other businesses. */
function family(html, p, ours) {
  const S = "<!-- own-products:start -->", E = "<!-- own-products:end -->";
  html = html.replace(new RegExp(`${S}[\\s\\S]*?${E}\\s*`), "");
  const cards = ours.filter((x) => x !== p && (x.ownProduct || p.ownBusiness)).map((x) => `<li><a href="${x.slug}.html"><img src="/${x.image.replace(/\.webp$/, "-p-500.webp")}" alt="" loading="lazy" decoding="async"><span class="cs-nav-title">${esc(x.name)}</span><span class="cs-own__line">${esc(x.highlight)}</span></a></li>`);
  return html.replace(/<nav class="cs-prev-next"/, (m) => `${S}
              <section class="cs-own" aria-labelledby="cs-own-title">
                <div class="cs-own__head"><h2 id="cs-own-title">${p.ownBusiness ? "More SWFT businesses and products" : "More of our own products"}</h2><a href="/products.html">See them all</a></div>
                <ul>
                  ${cards.join("\n                  ")}
                </ul>
              </section>
              ${E}
              ${m}`);
}

for (const p of projects) {
  if (existsSync(page(p.slug))) continue;
  writeFileSync(page(p.slug), create(p));
  console.log("created", p.slug);
}

const list = publicProjects(projects);
const ours = [...list.filter((p) => p.ownBusiness), ...list.filter((p) => p.ownProduct)];
for (const p of ours) {
  const before = readFileSync(page(p.slug), "utf8");
  const html = family(facts(before, p), p, ours);
  if (html !== before) { writeFileSync(page(p.slug), html); console.log("ours", p.slug); }
}
const link = (p, cls, label) =>
  p ? `<a href="${p.slug}.html" class="cs-${cls}">
                  <span class="cs-nav-label">${label}</span>
                  <span class="cs-nav-title">${esc(p.name)}</span>
                </a>` : "<div></div>";
list.forEach((p, i) => {
  const before = readFileSync(page(p.slug), "utf8");
  const html = before.replace(/(<nav class="cs-prev-next"[^>]*>)[\s\S]*?(\s*<\/nav>)/, (_, a, b) =>
    `${a}\n                ${link(list[i - 1], "prev", "Previous")}\n                ${link(list[i + 1], "next", "Next")}${b}`);
  if (html !== before) { writeFileSync(page(p.slug), html); console.log("linked", p.slug); }
});
