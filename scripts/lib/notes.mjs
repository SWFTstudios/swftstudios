/**
 * The notebook layer: highlighter and pen marks in body copy, handwritten margin
 * notes, and the "notes" sheet: a dark glass board with white marker writing. Copy lives in data/notes.json, styles in
 * css/annotate.css, drawing in js/annotate.js.
 *
 *   ==phrase==  neon yellow highlighter: how SWFT helps
 *   __phrase__  neon blue underline: worth remembering
 *   ((phrase))  neon green circle: the result
 *   ~~phrase~~  neon pink strike: the problem that goes away
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const NOTES = JSON.parse(readFileSync(join(ROOT, "data/notes.json"), "utf8"));

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const KINDS = [["==", "==", "hl", "mark"], ["((", "))", "circle", "span"], ["__", "__", "ul", "span"], ["~~", "~~", "strike", "span"]];
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Turn the four marks into markup. `s` must already be escaped. */
export function inkEscaped(s) {
  return KINDS.reduce((out, [a, b, cls, tag]) => out.replace(new RegExp(`${rx(a)}(.+?)${rx(b)}`, "g"), `<${tag} class="an an-${cls}">$1</${tag}>`), s);
}
export const ink = (s) => inkEscaped(esc(s));
/** The same text without marks (meta tags, search index). */
export const plainInk = (s) => KINDS.reduce((out, [a, b]) => out.replace(new RegExp(`${rx(a)}(.+?)${rx(b)}`, "g"), "$1"), String(s));

const ARROW = '<svg class="nb__arrow" viewBox="0 0 64 28" aria-hidden="true"><path pathLength="1" d="M3 17 C 17 6, 37 5, 58 13"/><path pathLength="1" d="M47 4 C 51 8, 55 11, 59 13.5 C 53 15, 48 18, 44 23"/></svg>';
const TICK = '<svg class="nb__tick" viewBox="0 0 28 24" aria-hidden="true"><path pathLength="1" d="M4 13 C 7 15, 9 18, 11 21 C 14 13, 19 7, 25 3"/></svg>';

export const tickList = (items) => `<ul class="nb__ticks">${items.map((x) => `<li>${TICK}<span>${ink(x)}</span></li>`).join("")}</ul>`;

/** The glass note board: right now → what we do → what changes, then the do-it-yourself version. */
export function sheet(id, { level = 2, cls = "" } = {}) {
  const s = NOTES.sheets[id];
  if (!s) throw new Error(`data/notes.json: no sheet "${id}"`);
  const h = `h${level}`, sub = `h${level + 1}`;
  const step = (name, label, text) => `<li class="nb__step nb__step--${name}"><p class="nb__tag">${label}</p><p class="nb__line">${ink(text)}</p></li>`;
  return `<article class="nb${cls ? " " + cls : ""}" aria-labelledby="nb-${id}">
          <${h} class="nb__title" id="nb-${id}">${esc(s.title || "How this helps you")}</${h}>
          <ol class="nb__flow">
            ${step("now", "Right now", s.now)}
            ${ARROW.replace("<svg", '<li class="nb__gap" aria-hidden="true"><svg').concat("</li>")}
            ${step("we", "What we do", s.we)}
            ${ARROW.replace("<svg", '<li class="nb__gap" aria-hidden="true"><svg').concat("</li>")}
            ${step("then", "What changes", s.then)}
          </ol>
          <div class="nb__diy">
            <${sub} class="nb__sub">Try it yourself first</${sub}>
            ${tickList(s.diy)}
            <p class="nb__or"><span>Rather hand it over?</span> <a href="${esc(s.href)}">${esc(s.cta || "We'll do it for you")} <span aria-hidden="true">→</span></a></p>
          </div>
        </article>`;
}

export const sheetSection = (id) => `<section class="mf-section mf-section--tight nb-section">
      <div class="mf-wrap">
        ${sheet(id)}
      </div>
    </section>`;

const SKIP = new Set(["script", "style", "title", "h1", "h2", "h3", "button", "option", "label", "svg", "mark", "textarea", "noscript"]);
const VOID = /^(img|br|hr|input|link|meta|source|path|circle|rect|wbr)$/;

/** Wrap one phrase in its mark, in body text only (never headings, links or buttons). */
function wrap(html, entry, file) {
  const kind = KINDS.find(([a]) => entry.startsWith(a));
  if (!kind) throw new Error(`data/notes.json ${file}: "${entry}" needs ==, __, (( or ~~`);
  const phrase = esc(entry.slice(2, -2)).replace(/&quot;/g, '"');
  const from = Math.max(0, html.search(/<main[\s>]/));
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)([^>]*)>|[^<]+/g;
  re.lastIndex = from;
  const stack = [];
  let m;
  while ((m = re.exec(html))) {
    if (m[2]) {
      const tag = m[2].toLowerCase();
      if (m[1]) { const i = stack.map((s) => s[0]).lastIndexOf(tag); if (i >= 0) stack.length = i; }
      else if (!VOID.test(tag) && !m[3].endsWith("/")) stack.push([tag, SKIP.has(tag) || /class="[^"]*\ban\b|\baria-hidden="true"/.test(m[3])]);
      continue;
    }
    if (m[0].startsWith("<!--") || stack.some((s) => s[1])) continue;
    const at = m[0].indexOf(phrase);
    if (at < 0) continue;
    const i = m.index + at;
    return `${html.slice(0, i)}<${kind[3]} class="an an-${kind[2]}" data-n>${phrase}</${kind[3]}>${html.slice(i + phrase.length)}`;
  }
  throw new Error(`data/notes.json ${file}: couldn't find "${phrase}" in the page's body text`);
}

/**
 * Apply data/notes.json pages[file] to a page: marks, margin notes and any
 * <!-- notes:sheet id --> … <!-- notes:end --> block. Safe to run again.
 * Every generator that writes a page calls this last, so rebuilds keep the ink.
 */
export function withNotes(file, html) {
  const page = NOTES.pages[file];
  html = html.replace(/<!-- notes:sheet ([\w-]+) -->[\s\S]*?<!-- notes:end -->/g, (_, id) => `<!-- notes:sheet ${id} -->\n        ${sheet(id)}\n        <!-- notes:end -->`);
  html = html.replace(/<(mark|span) class="an an-\w+" data-n>([^<]*)<\/\1>/g, "$2").replace(/\s*<p class="an-note" role="note" data-n>[^<]*<\/p>/g, "");
  if (!page) return html;
  for (const entry of page.marks || []) html = wrap(html, entry, file);
  for (const [id, text] of Object.entries(page.margin || {})) {
    const re = new RegExp(`(<(h[1-3])[^>]*\\bid="${rx(id)}"[^>]*>[\\s\\S]*?</\\2>)`);
    if (!re.test(html)) throw new Error(`data/notes.json ${file}: no heading #${id}`);
    html = html.replace(re, (h) => `${h}\n          <p class="an-note" role="note" data-n>${esc(text)}</p>`);
  }
  return html;
}
