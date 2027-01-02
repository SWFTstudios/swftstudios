import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
const slugs = ["websites","apps","software","marketing","content","automations","analytics","photography","videography","social-media","live-streaming"];
const read = (p) => readFileSync(new URL("../../"+p, import.meta.url),"utf8");
test("homepage offers immediate booking, real work and a concise service route",()=>{
  const html=read("index.html");
  assert.ok(html.indexOf('id="work"') < html.indexOf('id="services"'));
  assert.ok(html.indexOf('id="services"') < html.indexOf('id="book"'));
  assert.match(html,/Book a free discovery call/);
  assert.doesNotMatch(html,/data-swft-flow|swft-start-title|data-mf-carousel/);
});
for(const slug of slugs){
  test("campaign "+slug+" has booking and attribution",()=>{
    const html=read("campaigns/"+slug+".html");
    assert.match(html,/name="robots" content="noindex,follow"/);
    assert.match(html,/name="description"/);
    assert.match(html,/data-funnel-cta="calendar"/);
    assert.match(html,/data-funnel-cta="inquiry"/);
    assert.match(html,/js\/funnel-attribution\.js/);
    assert.match(html,/cal\.com\/swftstudios\/swft-meeting/);
    assert.equal((html.match(/<section\b/g)||[]).length,(html.match(/<\/section>/g)||[]).length);
    assert.match(html,/\/services\.html/);
  });
}

test("booked notification bubble opens the existing this-could-be-you dialog",()=>{
  const homepage=read("index.html");
  const script=read("js/notify-badge.js");
  const nav=read("js/swft-nav.js");
  assert.match(homepage, /class="mf-notify" data-mf-notify/);
  assert.match(homepage, /<span class="mf-script">Get booked\.<\/span>/);
  assert.match(nav, /\[data-mf-notify\].*notify-badge\.js/);
  assert.match(script, /This could be you\./);
  assert.match(script, /aria-haspopup.*dialog/);
});
test("featured project names stay grouped during word animations",()=>{
  const homepage=read("index.html");
  const css=read("css/conversion-funnel.css");
  for (const name of ["Built By Me EZ","Blurred Lines Entertainment","Western HP"]) {
    assert.ok(homepage.includes('<span class="fnl-project__name">'+name+'</span>'));
  }
  assert.match(css, /\.fnl-project h3 \.fnl-project__name/);
  assert.match(css, /\.fnl-project h3 \.fnl-project__arrow/);
  assert.doesNotMatch(css, /\.fnl-project h3 span \{/);
});

test("mobile hero leaves a skyline break and uses shorter copy",()=>{
  const html=read("index.html");
  const css=read("css/conversion-funnel.css");
  assert.match(html, /fnl-hero-copy--mobile/);
  assert.match(css, /fnl-home-hero \.mf-hero__foot/);
  assert.match(css, /27svh/);
  assert.match(css, /fnl-home-hero \.mf-hero__media::after/);
});
test("navigation renders a magnifying-glass search field and single-line menu actions",()=>{
  const js=read("js/swft-nav.js");
  const searchCss=read("css/site-search.css");
  const navCss=read("css/swft-nav.css");
  new Script(js, {filename:"swft-nav.js"});
  new Script(read("js/site-search.js"), {filename:"site-search.js"});
  assert.match(js, /svg\("search", "sn-search__icon"\)/);
  assert.match(js, /sn-search__text/);
  assert.match(js, /sn-ptile--feature/);
  assert.match(js, /label: "Growth Guide"/);
  assert.match(searchCss, /\.sn-search__icon svg/);
  assert.doesNotMatch(searchCss, /\.sn-search span\{display:none\}/);
  assert.match(navCss, /\.sn-ptile--feature/);
  assert.match(navCss, /\.sn-panel-ghost > span:last-child/);
});

test("three offers with prices replace the package builder", () => {
  const home = read("index.html");
  const pricingPage = read("pricing.html");
  const pricing = JSON.parse(read("data/pricing.json"));
  const shown = pricing.categories.filter((c) => !c.retired && !c.alsoAvailable);
  assert.deepEqual(shown.map((c) => c.id), ["site-plan", "content", "quick-wins"]);
  for (const c of shown) {
    assert.match(home, new RegExp(`id="home-${c.id}"`));
    for (const o of c.services.flatMap((s) => s.offers)) {
      assert.match(pricingPage, new RegExp(`id="${o.id}"`), "pricing card missing: " + o.id);
      assert.ok(o.delivers && o.where && o.cta && o.ctaUrl, "offer needs who, where and a button: " + o.id);
    }
  }
  for (const html of [home, pricingPage]) {
    assert.doesNotMatch(html, /\/build\.html/);
    assert.doesNotMatch(html, /\$400\b|\$2,000|\$3,000/);
    assert.match(html, /Elombe Kisala/);
    assert.doesNotMatch(html, /Stephen|two founders/i);
  }
  const retired = pricing.categories.find((c) => c.retired).services.flatMap((s) => s.offers).map((o) => o.id);
  for (const id of retired) assert.doesNotMatch(pricingPage, new RegExp(`id="${id}"`));
  assert.match(read("also-available.html"), /Quoted on request/);
});

test("the one-cut scene sits between the work and the offers, and works without scripts", () => {
  const home = read("index.html");
  assert.ok(home.indexOf('id="work"') < home.indexOf('id="how"'));
  assert.ok(home.indexOf('id="how"') < home.indexOf('id="services"'));
  assert.doesNotMatch(home, /class="cut is-live/); // pinned only once js/swft-cut.js runs
  assert.match(read("js/swft-cut.js"), /prefers-reduced-motion: reduce/);
  // The water is decoration: hidden from screen readers, loaded before the scene that draws it
  assert.equal((home.match(/<canvas class="cut__water" aria-hidden="true">/g) || []).length, 2);
  assert.match(home, /js\/swft-water\.js[^\n]*\n[^\n]*js\/swft-cut\.js/);
  // The skyline video stays, with a caption that says why it is there
  assert.match(home, /data-mf-hero-video/);
  assert.match(home, /class="fnl-river"[\s\S]*Hudson[\s\S]*Jersey City/);
  assert.match(read("css/swft-nav.css"), /prefers-reduced-motion: no-preference\) \{\s*@view-transition/);
  for (const f of ["admin", "portal"]) assert.match(read("css/" + f + ".css"), /@view-transition \{ navigation: none; \}/);
});
test("every public case study opens with the problem, the cut and the outcome", () => {
  const { cases } = JSON.parse(read("data/case-cuts.json"));
  const projects = JSON.parse(read("data/portfolio-projects.json")).filter((p) => p.public !== false);
  for (const p of projects) {
    assert.ok(cases[p.slug], "no cut for " + p.slug);
    const html = read("case-study/" + p.slug + ".html");
    assert.equal((html.match(/data-ccut/g) || []).length, 1, p.slug);
    assert.match(html, /css\/case-cut\.css[\s\S]*js\/case-cut\.js/);
  }
});
