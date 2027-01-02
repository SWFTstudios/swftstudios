/* ============================================================
   "One cut" scene on the homepage (#how, css/swft-cut.css).
   Scroll does the preparing: scattered pieces line up one by one while the
   river under them (js/swft-water.js) goes from restless to still. The cut
   does not follow the scroll. Once everything is in place it fires on its
   own and takes half a second. Scrolling back up closes it again.
   Reduced motion or no JavaScript: a plain before and after.
   ============================================================ */
(function () {
  "use strict";
  var root = document.querySelector("[data-cut]");
  if (!root || root.classList.contains("is-3d")) return;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches || !root.animate || !window.IntersectionObserver;

  var stage = root.querySelector(".cut__stage");
  var night = root.querySelector(".cut__layer--night");
  var day = root.querySelector(".cut__layer--day");
  var blade = root.querySelector(".cut__blade");
  var meter = root.querySelector(".cut__meter div");
  var nightSea = night.querySelector(".cut__water"), daySea = day.querySelector(".cut__water");
  var water = window.SwftWater ? window.SwftWater() : null;
  var beats = Array.prototype.slice.call(root.querySelectorAll(".cut__beat"));
  var CUT_AT = 0.8, LINE = [68, 32]; // where the cut fires; the blade's height in % at the left and right edge

  var narrow = window.matchMedia("(max-width: 860px)").matches;

  // Scattered positions, as offsets from each piece's place (dx, dy in % of the
  // board width, r in degrees). "s" is how big it looks while it's loose.
  var pieces = Array.prototype.slice.call(root.querySelectorAll(".cut__scrap")).map(function (el, i) {
    var v = (el.getAttribute(narrow ? "data-loose-m" : "data-loose") || "0 0 0 1").split(" ").map(Number);
    return { el: el, x: v[0], y: v[1], r: v[2], s: v[3], start: 0.14 + i * 0.065, seed: i * 1.7 };
  });

  // The sky stays above the words: shallow on phones, short windows and the static version
  function horizon() { return narrow && window.innerHeight < 720 ? 0 : narrow || calm || window.innerHeight < 760 ? 0.06 : 0.17; }
  function sea(p, time, wake) {
    if (!water) return;
    var t = time / 1000;
    if (isCut) water.draw(daySea, { day: 1, chop: 0.55, time: t, horizon: horizon(), wake: wake });
    // The river settles as the pieces do, and is flat by the time the blade is due
    else water.draw(nightSea, { day: 0, chop: 1.15 * (1 - ease(clamp((p - 0.1) / 0.62))) + 0.05, time: t, horizon: horizon() });
  }

  var gone = false, cutAt = 0, slow = 0, lastT = 0;
  var isCut = false, busy = [], halves = [], raf = 0, seen = false;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function progress() {
    var r = root.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - stage.offsetHeight));
  }

  function place(p, time) {
    pieces.forEach(function (o) {
      var loose = 1 - ease(clamp((p - o.start) / 0.17));
      var sway = loose * Math.sin(time / 1400 + o.seed);
      var st = o.el.style;
      st.setProperty("--dx", (o.x * loose + sway * 0.5).toFixed(3));
      st.setProperty("--dy", (o.y * loose + sway * 0.8).toFixed(3));
      st.setProperty("--dr", (o.r * loose + sway * 1.2).toFixed(3));
      st.setProperty("--ds", (1 + (o.s - 1) * loose).toFixed(3));
    });
    var beat = p < 0.16 ? 0 : p < 0.7 ? 1 : 2;
    beats.forEach(function (b, i) { b.classList.toggle("is-on", i === beat); });
    root.classList.toggle("is-ready", p >= 0.7);
    meter.style.setProperty("--p", clamp(p / CUT_AT).toFixed(4));
  }

  // No motion: leave the "before" board scattered, above the finished one
  if (calm) {
    place(0, 0);
    var still = function () { sea(0, 9000); isCut = true; sea(0, 9000); isCut = false; };
    still();
    window.addEventListener("resize", still);
    return;
  }
  root.classList.add("is-live");

  function clean() {
    busy.forEach(function (a) { a.onfinish = null; a.cancel(); });
    halves.forEach(function (h) { h.remove(); });
    busy = []; halves = [];
  }

  // Two copies of the night, one on each side of the blade
  function split() {
    var top = "polygon(0 0, 100% 0, 100% " + LINE[1] + "%, 0 " + LINE[0] + "%)";
    var low = "polygon(0 " + LINE[0] + "%, 100% " + LINE[1] + "%, 100% 100%, 0 100%)";
    halves = [top, low].map(function (clip) {
      var h = document.createElement("div"), copy = night.cloneNode(true);
      h.className = "cut__half";
      h.setAttribute("aria-hidden", "true");
      h.style.clipPath = clip;
      copy.className = "cut__layer cut__layer--night";
      var c = copy.querySelector(".cut__water"); // a cloned canvas is blank: copy the picture too
      if (water && nightSea.width) { c.width = nightSea.width; c.height = nightSea.height; c.getContext("2d").drawImage(nightSea, 0, 0); }
      Array.prototype.forEach.call(copy.querySelectorAll("[id]"), function (n) { n.removeAttribute("id"); });
      h.appendChild(copy);
      return h;
    });
  }

  function cut(open, instant) {
    if (open === isCut) return;
    clean();
    isCut = open;
    cutAt = open && !instant ? performance.now() + 130 : 0;
    if (instant) { root.classList.toggle("is-cut", open); return; }
    root.classList.remove("is-cut");
    split();
    halves.forEach(function (h) { stage.appendChild(h); });
    root.classList.add("is-cut");
    var away = ["translate(-9%, -78%) rotate(-5deg)", "translate(9%, 78%) rotate(-5deg)"];
    halves.forEach(function (h, i) {
      var frames = [{ transform: "none" }, { transform: away[i] }];
      busy.push(h.animate(open ? frames : frames.reverse(), {
        duration: open ? 560 : 380, delay: open ? 130 : 0, fill: "both",
        easing: open ? "cubic-bezier(0.75, 0, 0.1, 1)" : "cubic-bezier(0.3, 0, 0.2, 1)"
      }));
    });
    if (open) {
      var a = "0 68%", b = "100% 32%";
      blade.animate([
        { opacity: 1, clipPath: "polygon(" + [a, a, a, a].join(",") + ")" },
        { opacity: 1, clipPath: "polygon(" + [a, "50% 49.5%", b, "50% 50.5%"].join(",") + ")", offset: 0.45 },
        { opacity: 1, clipPath: "polygon(" + [b, b, b, b].join(",") + ")" }
      ], { duration: 320, easing: "cubic-bezier(0.5, 0, 0.2, 1)" });
    }
    busy[1].onfinish = function () {
      clean();
      if (!isCut) root.classList.remove("is-cut");
    };
  }

  var heldAt = 0;
  function frame(time) {
    raf = 0;
    if (gone) return;
    // "Pause motion" holds the water; the scene still follows the scroll
    if (document.documentElement.hasAttribute("data-still")) time = heldAt || (heldAt = time); else heldAt = 0;
    var p = progress();
    if (!isCut || p < CUT_AT) place(p, time);
    // Hysteresis, so resting right on the line never flickers
    if (!isCut && p >= CUT_AT) cut(true);
    else if (isCut && p < CUT_AT - 0.03) cut(false);
    sea(p, time, cutAt && time > cutAt && time - cutAt < 5000 ? (time - cutAt) / 1000 : -1);
    if (time - lastT > 26 && time - lastT < 200) { if (++slow > 20 && water) { water.slower(); slow = 0; } } else if (slow > 0) slow -= 0.5;
    lastT = time;
    if (seen) raf = requestAnimationFrame(frame);
  }

  var io = new IntersectionObserver(function (es) {
    seen = es[es.length - 1].isIntersecting;
    if (seen) { if (!raf) raf = requestAnimationFrame(frame); return; }
    // Off screen: settle on the right side without playing it
    var p = progress();
    place(p, 0);
    cut(p >= CUT_AT, true);
  });
  io.observe(root);

  // The 3D scene (src/scene) takes over when the device can run it
  root.__cut2d = function () {
    gone = true; io.disconnect(); cancelAnimationFrame(raf); clean();
    root.classList.remove("is-live", "is-cut", "is-ready");
  };

  // Tabbing to the button in the finished half brings that half into view
  day.addEventListener("focusin", function () {
    if (isCut || gone) return;
    var r = root.getBoundingClientRect();
    window.scrollTo(0, window.pageYOffset + r.bottom - stage.offsetHeight - 2);
  });

  place(progress(), 0);
  if (progress() >= CUT_AT) cut(true, true);
})();

/* The stream over the first-call steps draws itself once, on scroll */
(function () {
  "use strict";
  var flow = document.querySelector("[data-flow]");
  if (!flow || !window.IntersectionObserver || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  flow.classList.add("is-dry");
  new IntersectionObserver(function (es, io) {
    if (!es[es.length - 1].isIntersecting) return;
    io.disconnect();
    flow.classList.add("is-running");
    flow.classList.remove("is-dry");
  }, { threshold: 0.8 }).observe(flow);
})();
