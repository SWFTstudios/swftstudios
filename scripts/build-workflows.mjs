#!/usr/bin/env node
/**
 * Builds /workflows.html from data/workflows.json: the "tell us what you need"
 * box, then every workflow written out (so it reads without JavaScript and
 * search engines see it). Each one opens in the box at /workflows.html#<id>.
 *   npm run build:workflows     (also refreshes the site search index)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(readFileSync(join(ROOT, "data/workflows.json"), "utf8"));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const say = data.people[0].say;
const fill = (t) => esc(t.replace(/\{(\w+)\}/g, (m, k) => { const v = say[k.toLowerCase()]; return k[0] === k[0].toUpperCase() ? v[0].toUpperCase() + v.slice(1) : v; }));

const item = (w) => {
  const c = w.story && data.clients[w.story.case];
  return `        <li class="wk-lib__i" id="about-${w.id}">
          <div>
            <h3>${fill(w.title)}</h3>
            <p>${fill(w.promise)}${c ? ` We drew it for <a class="mf-link" href="${c.url}">${esc(c.name)}</a>.` : ""}</p>
            <a class="mf-btn mf-btn--sm mf-btn--ghost" href="#${w.id}">Draw it for me</a>
          </div>
          <div>
            <ol class="wk-lib__s">
${[...w.steps, w.outcome].map((s) => `              <li><b>${fill(s.title)}.</b> ${fill(s.text)}</li>`).join("\n")}
            </ol>
            <details><summary>Do it yourself, free</summary>
              <ol class="wk-diy">
${w.diy.map((s) => `                <li>${fill(s.text)}${s.link ? ` <a href="${esc(s.link.href)}" target="_blank" rel="noopener">${esc(s.link.label)}</a>` : ""}</li>`).join("\n")}
              </ol>
            </details>
          </div>
        </li>`;
};

const nav = readFileSync(join(ROOT, "also-available.html"), "utf8");
const ver = (re) => nav.match(re)[0]; // same asset versions as the other pages
writeFileSync(join(ROOT, "workflows.html"), `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Built by scripts/build-workflows.mjs from data/workflows.json. Do not edit. -->
  ${nav.match(/<script id="swft-mode">.*?<\/script>/)[0]}
  <meta charset="utf-8">
  <title>Find Your Problem, See the Workflow That Solves It | SWFT Studios</title>
  <meta name="description" content="Say what's slowing your business down and see the workflow that fixes it, drawn step by step. Do it yourself for free, or have SWFT Studios do it for you.">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="canonical" href="https://www.swftstudios.com/workflows.html">
  <meta property="og:title" content="Find your problem. See it solved. | SWFT Studios">
  <meta property="og:description" content="The workflows we use, drawn step by step. Do it yourself for free, or have us do it.">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://www.swftstudios.com/workflows.html">
  <meta property="og:image" content="https://www.swftstudios.com/images/swft-thumbnail.webp">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="preload" href="/fonts/InterTight-Variable.woff2" as="font" type="font/woff2" crossorigin>
  ${ver(/<link rel="stylesheet" href="\/css\/swft-site\.css[^>]*>/)}
  <link rel="stylesheet" href="/css/offers.css?v=20270102-read">
  <link rel="stylesheet" href="/css/swft-workflow.css?v=20270102-read">
  <link href="/images/favicon.webp" rel="shortcut icon" type="image/x-icon">
  <link href="/images/webclip.webp" rel="apple-touch-icon">
</head>
<body class="mf-page">
  <div id="swft-nav" data-active="services"></div>

  <main id="main">
    <section class="mf-hero mf-hero--page" aria-labelledby="flows-title">
      <div class="mf-wrap">
        <h1 class="mf-h1" id="flows-title">Say the problem. Watch it get <span class="mf-script">solved.</span></h1>
        <p class="mf-lead">Every step is here, free to use. <span class="is-muted">When you&rsquo;d rather have it done for you, that&rsquo;s our job.</span></p>
      </div>
    </section>

    <div class="mf-wrap">
      <form class="fd" data-finder data-fd-links role="search" aria-label="Tell us what you need" hidden>
        <label class="fd-ask" for="finder-flows"><span class="mf-label">(Tell us what you need)</span>
          <input id="finder-flows" type="search" autocomplete="off" enterkeyhint="search" maxlength="160" placeholder="I'm a trainer and booking takes all day"></label>
        <div class="fd-chips" data-fd-chips role="group" aria-label="Or pick what sounds like you"></div>
        <div class="fd-out" data-fd-out></div>
        <p class="mf-visually-hidden" data-fd-say aria-live="polite"></p>
      </form>
    </div>

    <section class="mf-section mf-section--tight" aria-labelledby="all-title">
      <div class="mf-wrap">
        <h2 class="mf-h2" id="all-title">Every workflow we use</h2>
        <ul class="wk-lib">
${data.workflows.map(item).join("\n")}
        </ul>
      </div>
    </section>
  </main>

  <script src="/js/swft-analytics.js?v=20261104-ga4" defer></script>
  ${ver(/<script src="\/js\/swft-nav\.js[^>]*><\/script>/)}
  <script src="/js/funnel-attribution.js?v=20261115" defer></script>
</body>
</html>
`);
console.log("workflows.html:", data.workflows.length, "workflows");
