/* Writes the problem / cut / outcome visual into each case study, between the
   "case-cut" markers, from data/case-cuts.json. Styles: css/case-cut.css,
   behavior: js/case-cut.js. Safe to run again: output only changes with the data. */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ink } from "./lib/notes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const V = "20261227";
const START = "<!-- case-cut:start -->", END = "<!-- case-cut:end -->";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function section(c, img, name) {
  return `${START}
              <section class="ccut" data-ccut aria-label="${esc(name)}: the problem, the cut and the outcome">
                <ol class="ccut__story">
                  <li><span class="mf-label">(The problem)</span><p>${ink(c.problem)}</p></li>
                  <li><span class="mf-label">(The cut)</span><p>${ink(c.cut)}</p></li>
                  <li><span class="mf-label">(The outcome)</span><p>${ink(c.outcome)}</p></li>
                </ol>
                <div class="ccut__stage">
                  <div class="ccut__after">
                    <img src="${esc(img)}" alt="" loading="lazy" decoding="async">
                    <ul>${c.outcomes.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>
                  </div>
                  <div class="ccut__before">
                    <ul>${c.loose.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>
                  </div>
                  <span class="ccut__tag ccut__tag--before" aria-hidden="true">Before</span>
                  <span class="ccut__tag ccut__tag--after" aria-hidden="true">After</span>
                  <span class="ccut__line" aria-hidden="true"></span>
                  <input class="ccut__range" type="range" min="0" max="100" value="50" aria-label="Move the cut between before and after">
                </div>
              </section>
              ${END}`;
}

const { cases } = JSON.parse(readFileSync(join(ROOT, "data/case-cuts.json"), "utf8"));
for (const [slug, c] of Object.entries(cases)) {
  const file = join(ROOT, "case-study", slug + ".html");
  const before = readFileSync(file, "utf8");
  let html = before;
  const img = html.match(/<figure class="cs-cover">\s*<img src="([^"]+)"/)[1];
  const name = html.match(/<h1 class="cs-project-title">([^<]+)</)[1];
  const block = section(c, img, name);
  if (html.includes(START)) html = html.slice(0, html.indexOf(START)) + block + html.slice(html.indexOf(END) + END.length);
  else html = html.replace(/(<header class="cs-hero-head">[\s\S]*?<\/header>\n)(\s*)/, (m, head, pad) => `${head}${pad}${block}\n${pad}`);
  if (!html.includes("css/case-cut.css")) {
    html = html.replace(/(\s*<link href="\/css\/swft-site\.css[^>]*>)/, `$1\n  <link href="/css/case-cut.css?v=${V}" rel="stylesheet" type="text/css">\n  <script src="/js/case-cut.js?v=${V}" defer></script>`);
  }
  if (!html.includes("css/case-cut.css") || !html.includes(START)) throw new Error("Couldn't place the cut in " + slug);
  if (html !== before) { writeFileSync(file, html); console.log("updated", slug); }
}
