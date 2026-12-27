/* ============================================================
   SWFT motion: one flow through the whole site.
   - Page transitions (Barba.js + GSAP): the page is cut along the blade's
     line, the halves part, and the next page is already there. The blade is
     a Blender render filmed with a 180 degree shutter (images/scene/slash.webp).
   - Scroll: cards surface as you reach them (GSAP ScrollTrigger).
   - The homepage 3D scene (js/swft-scene.js) is loaded from here.
   Loaded by js/swft-nav.js on every page whose <main> is a Barba container.
   Other pages, and people who prefer reduced motion, navigate normally.
   Build: npm run build:motion
   ============================================================ */
import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";
import barba from "@barba/core";

gsap.registerPlugin(ScrollTrigger);
window.gsap = window.gsap || gsap; window.ScrollTrigger = window.ScrollTrigger || ScrollTrigger;
ScrollTrigger.config({ ignoreMobileResize: true });

const SCENE = "/js/swft-scene.js?v=20261227-real";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clean = (p) => p.replace(/index\.html$/, "").replace(/\.html$/, "").replace(/(.)\/$/, "$1") || "/";
// Pages built as Barba containers (scripts/build-motion.mjs keeps this list and the HTML in step)
const PAGES = new Set(__BARBA_PAGES__);
// Scripts that set up one page and must run again each time it opens
const PER_PAGE = /\/(project-carousel|swft-flow|funnel-attribution|swft-cut|growth-guide|swft-finder)\.js/;

/* ---------- The 3D scene ---------- */
let scene = null, sceneRoot = null;
function canRun3D() {
  if (reduce || !("DecompressionStream" in window) || (navigator.connection && navigator.connection.saveData)) return false;
  if (navigator.deviceMemory && navigator.deviceMemory < 3) return false;
  try { const g = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: !/[?&]gl=1/.test(location.search) }); if (!g) return false; const x = g.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); return true; } catch (e) { return false; }
}
function startScene(container) {
  const root = container.querySelector("[data-cut]");
  if (!root || !canRun3D()) return;
  sceneRoot = root;
  const go = () => import(SCENE).then((m) => m.mount(root, { gsap, ScrollTrigger, before: () => { if (root.__cut2d) root.__cut2d(); } })).then((s) => {
    if (sceneRoot !== root) { s.destroy(); return; }
    scene = s; window.__swftScene = s; ScrollTrigger.refresh();
  }).catch((e) => { console.warn("3D scene off:", e && e.message); });
  // It is heavy, so it waits: the page itself first, then a visitor who starts to move down it
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (sceneRoot === root) go(); } }, { rootMargin: "120% 0px" });
  const watch = () => io.observe(root);
  const loaded = () => { if (scrollY > 8) return watch(); addEventListener("scroll", watch, { once: true, passive: true }); };
  if (document.readyState === "complete") loaded(); else addEventListener("load", loaded, { once: true });
}

/* ---------- Scroll: things surface ---------- */
let ctx = null;
function startScroll(container) {
  if (reduce) return;
  ctx = gsap.context(() => {
    const sel = ".fnl-project, .of-card, .fnl-testimonial__visual, .of-also__row";
    const fold = innerHeight;
    const els = gsap.utils.toArray(sel, container).filter((el) => el.getBoundingClientRect().top > fold);
    if (!els.length) return;
    gsap.set(els, { y: 90, rotateX: -16, opacity: 0, transformPerspective: 1100, transformOrigin: "50% 100%" });
    ScrollTrigger.batch(els, { start: "top 92%", once: true, onEnter: (b) => gsap.to(b, { y: 0, rotateX: 0, opacity: 1, duration: 1.1, ease: "expo.out", stagger: 0.09, clearProps: "transform,opacity" }) });
    const media = container.querySelector(".mf-hero__media");
    if (media) gsap.to(media, { yPercent: 14, scale: 1.06, ease: "none", scrollTrigger: { trigger: media.parentNode, start: "top top", end: "bottom top", scrub: true } });
  }, container);
}
function stopPage() { if (ctx) ctx.revert(); ctx = null; if (scene) scene.destroy(); scene = null; sceneRoot = null; window.__swftScene = null; }

/* ---------- Page transition ---------- */
const COLS = 3, FRAMES = 12;
const sheet = new Image(); let sheetReady = false;
const FW = innerWidth <= 860 ? 480 : 960, FH = FW * 9 / 16;
function warm() { if (!sheet.src && !reduce) { sheet.src = `/images/scene/slash${FW === 480 ? "-s" : ""}.webp?v=20261227-real`; sheet.decode().then(() => { sheetReady = true; }, () => {}); } }
// Fetched when someone reaches for a link, or once the page has been quiet for a while
function warmLater() {
  const hint = (e) => { const a = e.target.closest && e.target.closest("a[href]"); if (a && a.origin === location.origin) { warm(); ["pointerover", "touchstart", "focusin"].forEach((t) => removeEventListener(t, hint, true)); } };
  ["pointerover", "touchstart", "focusin"].forEach((t) => addEventListener(t, hint, { capture: true, passive: true }));
  const quiet = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(warm) : warm()), 3500);
  if (navigator.connection && navigator.connection.saveData) return;
  if (document.readyState === "complete") quiet(); else addEventListener("load", quiet, { once: true });
}
function slash(tl, at) {
  if (!sheetReady) return;
  const c = document.createElement("canvas"); c.width = FW; c.height = FH; c.className = "pt-blade"; document.body.appendChild(c);
  const g = c.getContext("2d"), o = { f: 0 }; let shown = -1;
  tl.to(o, { f: FRAMES - 0.01, duration: 0.46, ease: "none", onUpdate() {
    const f = Math.floor(o.f); if (f === shown) return; shown = f;
    g.clearRect(0, 0, FW, FH); g.drawImage(sheet, (f % COLS) * FW, Math.floor(f / COLS) * FH, FW, FH, 0, 0, FW, FH);
  }, onComplete() { c.remove(); } }, at);
}
// Two halves of the page being left, frozen exactly where they were
function halves(old) {
  const r = old.getBoundingClientRect(), w = innerWidth, h = innerHeight;
  if (scene) scene.redraw();
  const live = [...old.querySelectorAll("canvas")];
  const box = document.createElement("div"); box.className = "pt-old"; box.setAttribute("aria-hidden", "true"); box.inert = true;
  const cut = [`polygon(-20% -20%, 120% -20%, 120% 30%, 100% 32%, 0 68%, -20% 75%)`, `polygon(0 68%, 100% 32%, 120% 25%, 120% 120%, -20% 120%, -20% 75%)`];
  const parts = cut.map((clip) => {
    const part = document.createElement("div"), copy = old.cloneNode(true);
    part.className = "pt-half"; part.style.clipPath = clip;
    copy.removeAttribute("data-barba"); copy.removeAttribute("id"); copy.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    copy.querySelectorAll("canvas").forEach((c, i) => { const s = live[i]; if (s && s.width) { c.width = s.width; c.height = s.height; try { c.getContext("2d").drawImage(s, 0, 0); } catch (e) { /* leave it blank */ } } });
    copy.querySelectorAll("video").forEach((v) => { const s = document.createElement("img"); s.src = v.poster; s.className = v.className; s.alt = ""; v.replaceWith(s); });
    // Pinned scenes are sticky, which stops working in a fixed box: hold them in place by hand
    copy.querySelectorAll(".cut.is-live .cut__stage").forEach((s, i) => { const live2 = old.querySelectorAll(".cut.is-live .cut__stage")[i]; const a = live2.getBoundingClientRect(), b = live2.parentNode.getBoundingClientRect(); s.style.position = "relative"; s.style.top = a.top - b.top + "px"; });
    copy.style.cssText += `;position:absolute;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;`;
    part.appendChild(copy);
    // Daylight catches the edge of the cut
    const seam = document.createElement("i"); seam.className = "pt-seam"; seam.style.cssText = `width:${Math.hypot(w, h * 0.36)}px;transform:rotate(${-Math.atan2(h * 0.36, w)}rad)`;
    part.appendChild(seam); box.appendChild(part); return part;
  });
  document.body.appendChild(box);
  return { box, parts };
}

function loadCSS(doc) {
  const have = new Set([...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.href));
  return Promise.all([...doc.querySelectorAll('head link[rel="stylesheet"]')].map((l) => {
    const href = new URL(l.getAttribute("href"), location.origin).href; if (have.has(href)) return null;
    return new Promise((done) => { const n = document.createElement("link"); n.rel = "stylesheet"; n.href = href; n.onload = n.onerror = done; document.head.appendChild(n); setTimeout(done, 3000); });
  }));
}
function syncHead(doc) {
  document.title = doc.title;
  for (const s of ['meta[name="description"]', 'link[rel="canonical"]', 'meta[name="robots"]', 'meta[property="og:title"]', 'meta[property="og:url"]']) {
    const a = document.head.querySelector(s), b = doc.head.querySelector(s);
    if (a && b) a.replaceWith(b.cloneNode()); else if (a) a.remove(); else if (b) document.head.appendChild(b.cloneNode());
  }
  document.body.className = doc.body.className;
  const f = doc.body.getAttribute("data-funnel-service");
  if (f) document.body.setAttribute("data-funnel-service", f); else document.body.removeAttribute("data-funnel-service");
}
function markLinks() {
  const here = clean(location.pathname);
  document.querySelectorAll(".sn-nav a[href], .sn-panel a[href], .sd a[href], .sa-tabs a[href]").forEach((a) => {
    if (a.origin !== location.origin || a.matches(".sn-brand, .sn-skip")) return;
    const on = clean(a.pathname) === here && !a.hash;
    a.classList.toggle("is-active", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  // The Services group (sidebar) and button (top bar) light up on any of their pages
  const svc = document.querySelector(".sd summary.sd-link"); if (svc) svc.classList.toggle("is-active", !!svc.parentNode.querySelector("a.is-active"));
  const btn = document.getElementById("sn-menu-btn"); if (btn) btn.classList.toggle("is-active", !!document.querySelector("#sn-mega a.is-active, .sd details a.is-active"));
}
async function runScripts(doc) {
  const have = new Set([...document.querySelectorAll("script[src]")].map((s) => new URL(s.src).pathname));
  for (const s of doc.querySelectorAll("script")) {
    if (s.id === "swft-mode" || (s.type && !/javascript|module/.test(s.type))) continue;
    const src = s.getAttribute("src"), n = document.createElement("script");
    if (src) {
      const u = new URL(src, location.origin);
      if (u.origin !== location.origin || (have.has(u.pathname) && !PER_PAGE.test(u.pathname))) continue;
      await new Promise((done) => { n.src = u.href; n.async = false; n.onload = n.onerror = done; document.body.appendChild(n); });
      if (PER_PAGE.test(u.pathname)) n.remove();
    } else if (doc.body.contains(s)) { n.textContent = s.textContent; document.body.appendChild(n); n.remove(); }
  }
}
function goTo(data) {
  const id = decodeURIComponent((data.next.url.hash || location.hash || "").replace("#", "")), el = id && document.getElementById(id);
  const saved = data.trigger === "popstate" || data.trigger === "back" || data.trigger === "forward" ? places[location.pathname] : 0;
  scrollTo({ top: el ? el.getBoundingClientRect().top + scrollY - 24 : saved || 0, behavior: "instant" });
}
const places = {};
const announcer = document.createElement("p"); announcer.className = "mf-visually-hidden"; announcer.setAttribute("aria-live", "polite");

function startBarba() {
  if (reduce || !document.querySelector('[data-barba="wrapper"]')) return;
  document.body.appendChild(announcer);
  // Ours while moving between pages; the browser's own on a reload
  if ("scrollRestoration" in history) { history.scrollRestoration = "manual"; addEventListener("pagehide", () => { history.scrollRestoration = "auto"; }); }
  addEventListener("scroll", () => { places[location.pathname] = scrollY; }, { passive: true });
  let doc = null;
  barba.init({
    timeout: 9000, preventRunning: true,
    prevent: ({ el, href }) => {
      const u = new URL(href, location.href);
      // A link within this page, a download, or a page without a container: let the browser do it
      return !PAGES.has(clean(u.pathname)) || (clean(u.pathname) === clean(location.pathname) && !!u.hash) || el.hasAttribute("download") || el.closest("[data-barba-prevent]") !== null;
    },
    requestError: (trigger, action, url) => { location.assign(url); return false; },
    transitions: [{
      name: "cut", sync: true,
      async beforeLeave() { document.documentElement.classList.remove("sn-locked"); },
      leave() {}, enter() {},
      async before(data) { data.from = halves(data.current.container); document.documentElement.classList.add("pt-on"); },
      async beforeEnter(data) {
        doc = new DOMParser().parseFromString(data.next.html, "text/html");
        const next = data.next.container; next.style.visibility = "hidden";
        await loadCSS(doc);
        stopPage(); data.current.container.remove(); syncHead(doc);
        next.style.visibility = "";
      },
      async after(data) {
        const next = data.next.container; next.id = "main";
        goTo(data); markLinks();
        document.dispatchEvent(new CustomEvent("swft:page", { detail: { container: next, path: location.pathname } }));
        const { box, parts } = data.from, line = Math.atan2(innerHeight * 0.36, innerWidth);
        const tl = gsap.timeline({ onComplete() { box.remove(); document.documentElement.classList.remove("pt-on"); gsap.set(next, { clearProps: "transform,filter,transformOrigin" }); ScrollTrigger.refresh(); } });
        slash(tl, 0);
        tl.fromTo(box.querySelectorAll(".pt-seam"), { scaleX: 0 }, { scaleX: 1, duration: 0.34, ease: "power2.in" }, 0);
        tl.to(parts[0], { yPercent: -82, xPercent: -8, rotation: -5, duration: 0.78, ease: "power4.inOut" }, 0.14)
          .to(parts[1], { yPercent: 82, xPercent: 8, rotation: -5, duration: 0.78, ease: "power4.inOut" }, 0.14)
          .fromTo(next, { scale: 1.07, filter: "brightness(1.5)", transformOrigin: `50% ${scrollY + innerHeight / 2}px` }, { scale: 1, filter: "brightness(1)", duration: 0.95, ease: "power3.out" }, 0.3);
        await runScripts(doc);
        startPage(next);
        announcer.textContent = document.title;
        const h = next.querySelector("h1"); if (h && data.trigger !== "popstate") { h.setAttribute("tabindex", "-1"); h.style.outline = "none"; h.focus({ preventScroll: true }); }
      }
    }]
  });
  warmLater();
}
function startPage(container) { startScroll(container); startScene(container); }

function init() {
  const main = document.querySelector('[data-barba="container"]') || document.getElementById("main") || document.body;
  startPage(main); startBarba();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
