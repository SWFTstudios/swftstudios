/* ============================================================
   Sketch annotations, drawn by hand as you scroll (css/annotate.css).
     .an-hl      highlighter swipes across the phrase
     .an-ul      pen underline is drawn left to right, then a quick second pass
     .an-circle  pen loop is drawn around the word, then a looser second loop
     .an-strike  a wavy line goes under the problem
     .an-note    handwritten margin note drops in
     .nb         glass note board: title, then arrows and ticks, in reading order
   Long articles with several marks also get a "Just the highlights" button.
   Every pen mark gets its own slightly different path, so no two look alike.
   Nothing draws until the visitor first scrolls (or after a short pause for
   marks already on screen); then each mark draws once, the first time it is
   in view. Marks entering together go top to bottom.
   Loaded by js/swft-nav.js on pages that have annotations.
   Reduced motion or no IntersectionObserver: everything is shown drawn.
   ============================================================ */
(function () {
  "use strict";
  function setup() {
  var marks = Array.prototype.slice.call(document.querySelectorAll(".an-hl, .an-ul, .an-circle, .an-strike, .an-note, .nb, .nb__gap, .nb__ticks li")).filter(function (m) { return !m.__an; });
  skim();
  if (!marks.length) return;
  marks.forEach(function (m) { m.__an = true; });
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) return; // CSS shows them drawn

  var NS = "http://www.w3.org/2000/svg";
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function r1(n) { return Math.round(n * 10) / 10; }

  // A loose underline across a 200×14 box, with a little wobble
  function underlinePath() {
    var y = rnd(7, 9);
    return "M" + r1(rnd(1, 5)) + " " + r1(y + rnd(-1, 1)) +
      " C " + r1(rnd(35, 50)) + " " + r1(y - rnd(2, 4)) + ", " + r1(rnd(70, 90)) + " " + r1(y + rnd(2, 4)) + ", " + r1(rnd(110, 125)) + " " + r1(y + rnd(-1, 1)) +
      " S " + r1(rnd(170, 182)) + " " + r1(y - rnd(2, 4)) + ", " + r1(rnd(194, 199)) + " " + r1(y + rnd(-0.5, 1.5));
  }
  // A short flick under the end, like going back over it
  function flickPath() {
    var y = rnd(10, 12);
    return "M" + r1(rnd(60, 90)) + " " + r1(y) + " Q " + r1(rnd(120, 140)) + " " + r1(y + rnd(-2, 1)) + ", " + r1(rnd(170, 192)) + " " + r1(y - rnd(1, 3));
  }
  // An overshooting loop around a word in a 200×64 box. `loose` = second pass.
  function loopPath(loose) {
    var j = loose ? 7 : 3;
    var sx = rnd(28, 46), sy = rnd(4, 10);
    return "M" + r1(sx) + " " + r1(sy) +
      " C " + r1(86 + rnd(-j, j)) + " " + r1(rnd(-3, 2)) + ", " + r1(170 + rnd(-j, j)) + " " + r1(rnd(0, 6)) + ", " + r1(193 + rnd(-j, j / 2)) + " " + r1(23 + rnd(-j, j)) +
      " C " + r1(206 + rnd(-j, 0)) + " " + r1(41 + rnd(-j, j)) + ", " + r1(160 + rnd(-j, j)) + " " + r1(59 + rnd(-2, 3)) + ", " + r1(100 + rnd(-j, j)) + " " + r1(59 + rnd(-2, 3)) +
      " C " + r1(38 + rnd(-j, j)) + " " + r1(59 + rnd(-2, 3)) + ", " + r1(4 + rnd(-2, j)) + " " + r1(49 + rnd(-j, j)) + ", " + r1(6 + rnd(-2, j)) + " " + r1(32 + rnd(-j, j)) +
      " C " + r1(8 + rnd(-2, j)) + " " + r1(16 + rnd(-j, j)) + ", " + r1(46 + rnd(-j, j)) + " " + r1(6 + rnd(-j, 2)) + ", " + r1(sx + rnd(30, 52)) + " " + r1(sy + rnd(-4, 2));
  }

  function svg(viewBox, paths) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", viewBox);
    s.setAttribute("preserveAspectRatio", "none");
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("focusable", "false");
    s.classList.add("an-ink");
    paths.forEach(function (p, i) {
      var el = document.createElementNS(NS, "path");
      el.setAttribute("d", p.d);
      el.setAttribute("class", "an-stroke" + (i ? " an-stroke--2" : ""));
      if (p.w) el.style.strokeWidth = p.w;
      s.appendChild(el);
    });
    return s;
  }

  // Pen marks that sit on one line get a real drawn SVG stroke. An underline
  // that wraps across lines keeps the CSS stroke (it wipes in instead).
  marks.forEach(function (m) {
    if (m.classList.contains("an-circle")) {
      m.classList.add("an-svg");
      m.appendChild(svg("0 0 200 64", [{ d: loopPath(false) }, { d: loopPath(true), w: "1.6px" }]));
    } else if (m.classList.contains("an-ul") && m.getClientRects().length === 1) {
      m.classList.add("an-svg");
      m.appendChild(svg("0 0 200 14", [{ d: underlinePath() }, { d: flickPath(), w: "1.8px" }]));
    }
  });

  document.documentElement.classList.add("an-js");

  // A loop only works around one line; a phrase that wraps gets underlined instead
  // (checked when it's drawn, once the real fonts are in place).
  function draw(el) {
    if (el.classList.contains("is-drawn")) return;
    if (el.classList.contains("an-circle") && el.offsetHeight > parseFloat(getComputedStyle(el).fontSize) * 2.1) {
      var ink = el.querySelector(".an-ink");
      if (ink) ink.remove();
      el.classList.remove("an-circle", "an-svg");
      el.classList.add("an-ul", "an-was-circle");
      el.offsetWidth; // so the underline still wipes in
    }
    // The strokes keep their width while the drawing stretches, so browsers measure
    // their dashes in screen pixels: work out how long each stroke really is.
    var strokes = Array.prototype.slice.call(el.querySelectorAll(":scope > .an-ink > .an-stroke"));
    strokes.forEach(function (p) {
      var box = p.ownerSVGElement, v = box.viewBox.baseVal, sx = box.clientWidth / v.width, sy = box.clientHeight / v.height;
      var total = p.getTotalLength(), len = 0, a = p.getPointAtLength(0);
      for (var i = 1; i <= 24; i++) { var b = p.getPointAtLength(total * i / 24); len += Math.hypot((b.x - a.x) * sx, (b.y - a.y) * sy); a = b; }
      p.style.transition = "none";
      p.style.setProperty("--len", Math.ceil(len * 1.03) + "px");
      p.getBoundingClientRect();
      p.style.transition = "";
    });
    el.classList.add("is-drawn");
    if (strokes.length) setTimeout(function () { el.classList.add("is-inked"); }, 2200);
  }
  marks.forEach(function (m) { m.__draw = function () { draw(m); }; });

  var io = new IntersectionObserver(function (entries) {
    // Someone scrolling fast never gives a mark its moment: draw what they already passed.
    entries.forEach(function (e) { if (!e.isIntersecting && e.boundingClientRect.bottom < 0) { io.unobserve(e.target); draw(e.target); } });
    var hits = entries.filter(function (e) { return e.isIntersecting; })
      .sort(function (a, b) { return a.boundingClientRect.top - b.boundingClientRect.top; });
    hits.forEach(function (e, i) {
      io.unobserve(e.target);
      setTimeout(function () { draw(e.target); }, 140 + i * 260);
    });
  }, { rootMargin: "0px 0px -10% 0px", threshold: [0, 0.35] });

  // Wait for the first scroll (or a short pause, for marks already on screen),
  // so the drawing happens while the visitor is watching.
  var started = false;
  function start() {
    if (started) return;
    started = true;
    window.removeEventListener("scroll", start);
    marks.forEach(function (m) { io.observe(m); });
  }
  window.addEventListener("scroll", start, { passive: true });
  setTimeout(start, 1200);
  }

  // "Just the highlights": on an article with enough marks, dim everything else.
  function skim() {
    Array.prototype.forEach.call(document.querySelectorAll(".uui-text-rich-text"), function (body) {
      if (body.__skim || body.querySelectorAll(".an-hl, .an-ul, .an-circle").length < 4) return;
      body.__skim = true;
      var b = document.createElement("button");
      b.type = "button"; b.className = "an-skim"; b.setAttribute("aria-pressed", "false");
      b.innerHTML = '<i aria-hidden="true"></i><span>Just the highlights</span>';
      b.addEventListener("click", function () {
        var on = body.classList.toggle("an-only");
        b.setAttribute("aria-pressed", String(on));
        b.lastChild.textContent = on ? "Show everything" : "Just the highlights";
        if (on) Array.prototype.forEach.call(body.querySelectorAll(".an, .an-note, .nb, .nb__ticks li"), function (m) { if (m.__draw) m.__draw(); });
      });
      body.parentNode.insertBefore(b, body);
    });
  }
  setup();
  document.addEventListener("swft:page", setup);
})();
