#!/usr/bin/env node
/**
 * Build portfolio marquee, work gallery, and case study pages from data/portfolio-projects.json
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { buildRichText, escapeHtml, domain } from './lib/case-study-copy.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const projects = JSON.parse(readFileSync(join(ROOT, 'data/portfolio-projects.json'), 'utf8'));
const template = readFileSync(join(ROOT, 'case-study/hawthorne-global-ministries.html'), 'utf8');

function serviceTags(p) {
  var tags = [];
  if (p.website) tags.push("Website");
  if (p.branding) tags.push("Branding");
  if (p.film) tags.push("Film");
  return tags
    .map(function (t) {
      return '<span class="cs-tag-pill">' + escapeHtml(t) + "</span>";
    })
    .join("");
}

function servicesLabel(p) {
  const services = [];
  if (p.branding) services.push('Branding');
  if (p.website) services.push('Website');
  if (p.film) services.push('Film');
  return services.join(', ') || 'Digital';
}

function marqueeSpans(name, count = 8) {
  return Array(count)
    .fill(`<span>${escapeHtml(name)}</span>`)
    .join('');
}

function buildCaseStudySection(p, prev, next) {
  return `
      <section class="section_gallery cs-detail">
        <div class="cs-hero-marquee" aria-hidden="true">
          <div class="cs-hero-marquee-track">
            ${marqueeSpans(p.name)}
            ${marqueeSpans(p.name)}
          </div>
        </div>
        <figure class="cs-cover">
          <img src="../${p.image}" loading="eager" fetchpriority="high" alt="${escapeHtml(p.name)}" width="1600" height="900">
        </figure>
        <div class="cs-scroll-cue" aria-hidden="true">
          Scroll Down
          <span class="cs-scroll-arrow">↓</span>
        </div>
        <div class="padding-global">
          <div class="container-large">
            <div class="padding-section-large">
              <div class="cs-back-link">
                <a href="../work.html" class="swft-btn is-text">← Back to Case Studies</a>
              </div>
              <header class="cs-hero-head">
                <h1 class="cs-project-title">${escapeHtml(p.name)}</h1>
                <div class="cs-tag-row">${serviceTags(p)}</div>
              </header>
              <div class="cs-layout">
                <aside class="cs-sidebar">
                  <dl>
                    <div>
                      <dt>Client</dt>
                      <dd>${escapeHtml(p.name)}</dd>
                    </div>
                    <div>
                      <dt>Category</dt>
                      <dd>${escapeHtml(p.categoryLabel)}</dd>
                    </div>
                    <div>
                      <dt>Services</dt>
                      <dd>${escapeHtml(servicesLabel(p))}</dd>
                    </div>
                    <div>
                      <dt>Website</dt>
                      <dd><a href="${p.liveUrl}" target="_blank" rel="noopener">${domain(p.liveUrl)}</a></dd>
                    </div>
                  </dl>
                </aside>
                <div class="cs-body">
                  <div class="uui-text-rich-text w-richtext">
${buildRichText(p)}
                  </div>
                </div>
              </div>
              <nav class="cs-prev-next" aria-label="Case study navigation">
                ${
                  prev
                    ? `<a href="${prev.slug}.html" class="cs-prev">
                  <span class="cs-nav-label">Previous</span>
                  <span class="cs-nav-title">${escapeHtml(prev.name)}</span>
                </a>`
                    : '<div></div>'
                }
                ${
                  next
                    ? `<a href="${next.slug}.html" class="cs-next">
                  <span class="cs-nav-label">Next</span>
                  <span class="cs-nav-title">${escapeHtml(next.name)}</span>
                </a>`
                    : '<div></div>'
                }
              </nav>
            </div>
          </div>
        </div>
      </section>`;
}

function buildCaseStudyPage(p, prev, next) {
  let html = template;

  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(p.name)} Case Study | SWFT Studios</title>`);
  html = html.replace(
    /<meta content="[^"]*Case Study \| SWFT Studios" property="og:title">/,
    `<meta content="${escapeHtml(p.name)} Case Study | SWFT Studios" property="og:title">`
  );
  html = html.replace(
    /<meta content="[^"]*Case Study \| SWFT Studios" property="twitter:title">/,
    `<meta content="${escapeHtml(p.name)} Case Study | SWFT Studios" property="twitter:title">`
  );

  html = html.replace(/Hawthorne Global Ministries/g, p.name);
  html = html.replace(/hawthorne-global-ministries/g, p.slug);
  html = html.replace(/Videos &amp; Insights/g, 'Resources');
  html = html.replace(/Videos & Insights/g, 'Resources');

  html = html.replace(
    /<div class="background_image-wrappe"><img src="\.\.\/images\/[^"]+" loading="eager" alt="[^"]*" class="background_image">/,
    `<div class="background_image-wrappe"><img src="../${p.image}" loading="eager" alt="${escapeHtml(p.name)}" class="background_image">`
  );

  const sectionStart = html.indexOf('<section class="section_gallery');
  const sectionEnd = html.indexOf('</section>', sectionStart) + '</section>'.length;
  if (sectionStart !== -1 && sectionEnd > sectionStart) {
    html = html.slice(0, sectionStart) + buildCaseStudySection(p, prev, next) + html.slice(sectionEnd);
  }

  if (!html.includes('swft-buttons.css')) {
    html = html.replace(
      '<link href="../css/swftstudios000.css" rel="stylesheet" type="text/css">',
      '<link href="../css/swftstudios000.css" rel="stylesheet" type="text/css">\n  <link href="../css/swft-buttons.css" rel="stylesheet" type="text/css">'
    );
  }

  if (!html.includes('case-study.css')) {
    html = html.replace(
      '<link href="../css/swftstudios000.css" rel="stylesheet" type="text/css">',
      '<link href="../css/swftstudios000.css" rel="stylesheet" type="text/css">\n  <link href="../css/case-study.css" rel="stylesheet" type="text/css">'
    );
  }

  // Card -> case-study hero transition (see js/swft-page-transition.js)
  if (!html.includes('swft-page-transition.js')) {
    html = html.replace(
      /(<link href="(?:\.\.|)\/css\/case-study\.css" rel="stylesheet" type="text\/css">)/,
      '$1\n  <link href="/css/swft-page-transition.css" rel="stylesheet" type="text/css">\n  <script src="/js/swft-page-transition.js"></script>'
    );
  }

  const gsapTag = '<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.4/gsap.min.js"></script>';
  if (!html.includes('case-study-scroll.js')) {
    html = html.replace(
      gsapTag,
      `${gsapTag}
  <script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.4/ScrollTrigger.min.js"></script>
  <script src="../js/case-study-scroll.js" defer></script>`
    );
  } else if (!html.includes('ScrollTrigger')) {
    html = html.replace(
      gsapTag,
      `${gsapTag}
  <script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.4/ScrollTrigger.min.js"></script>`
    );
  }

  const floatingCta = `
  <a href="${p.liveUrl}" target="_blank" rel="noopener" class="cs-floating-cta swft-btn is-primary" aria-label="View Website: ${escapeHtml(p.name)}">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
    View Website
  </a>`;

  if (!html.includes('cs-floating-cta')) {
    html = html.replace('</body>', `${floatingCta}\n</body>`);
  } else {
    html = html.replace(/<a href="[^"]*" target="_blank" rel="noopener" class="cs-floating-cta[\s\S]*?<\/a>/, floatingCta.trim());
  }

  html = html.replace(/class="button-2 bigger-padding slide-into-view w-button"/g, 'class="swft-btn is-primary is-lg slide-into-view"');

  return html;
}


// --- Case study pages ---
// Hidden projects (public: false) keep their page but drop out of prev/next links.
const sortedProjects = [...projects].sort((a, b) => a.order - b.order);
const navProjects = sortedProjects.filter((p) => p.public !== false);
for (const p of sortedProjects) {
  const i = navProjects.indexOf(p);
  const prev = i > 0 ? navProjects[i - 1] : null;
  const next = i >= 0 && i < navProjects.length - 1 ? navProjects[i + 1] : null;
  const out = join(ROOT, 'case-study', `${p.slug}.html`);
  writeFileSync(out, buildCaseStudyPage(p, prev, next));
  console.log('Case study:', out);
}

// --- Homepage + Work carousel, Work index ---
// The Mono pages render their project tiles from data/portfolio-projects.json.
execFileSync(process.execPath, [join(ROOT, 'scripts/build-mono-sections.mjs')], { stdio: 'inherit' });

// websites.html was retired (2026-10-01); the work gallery lives on work.html.

// --- Update case-studies-index.json ---
const indexPath = join(ROOT, 'data/case-studies-index.json');
let hubIndex = JSON.parse(readFileSync(indexPath, 'utf8'));
const existingSlugs = new Set(hubIndex.map((e) => e.slug));

for (const p of projects) {
  const metric = p.highlight;
  const entry = {
    type: 'case-study',
    name: p.name,
    slug: p.slug,
    href: `case-study/${p.slug}.html`,
    image: p.image,
    details: p.hubDetails,
    branding: p.branding,
    website: p.website,
    film: p.film,
    ...(metric ? { metric } : {}),
  };
  const idx = hubIndex.findIndex((e) => e.slug === p.slug);
  if (idx >= 0) {
    hubIndex[idx] = entry;
  } else if (!existingSlugs.has(p.slug)) {
    hubIndex.push(entry);
    existingSlugs.add(p.slug);
  }
}

writeFileSync(indexPath, JSON.stringify(hubIndex, null, 2) + '\n');
console.log('Updated case-studies-index.json');

console.log('Done.');
