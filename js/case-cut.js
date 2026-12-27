/* Case study before/after (css/case-cut.css). When it scrolls into view the
   problem shows for a beat, then one swift cut opens the outcome. After that
   the visitor can drag it, or use the arrow keys. Reduced motion: it simply
   rests in the middle. */
(function () {
  "use strict";
  var REST = 26, HOLD = 1100, SWING = 480;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.querySelectorAll("[data-ccut]").forEach(function (root) {
    var stage = root.querySelector(".ccut__stage"), range = root.querySelector(".ccut__range");
    var raf = 0, timer = 0, touched = false;
    function set(v) {
      stage.style.setProperty("--c", v);
      range.value = v;
      range.setAttribute("aria-valuetext", Math.round(100 - v) + "% after");
    }
    range.addEventListener("input", function () {
      touched = true; clearTimeout(timer); cancelAnimationFrame(raf);
      set(+range.value);
    });
    if (calm || !("IntersectionObserver" in window)) { set(50); return; }

    set(108); // past the edge, so the slanted line starts out of sight
    var io = new IntersectionObserver(function (es) {
      if (!es[es.length - 1].isIntersecting) return;
      io.disconnect();
      timer = setTimeout(function () {
        if (touched) return;
        var t0 = performance.now();
        (function swing(now) {
          var t = Math.min(1, Math.max(0, (now - t0) / SWING));
          var e = t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
          set(108 + (REST - 108) * e);
          if (t < 1) raf = requestAnimationFrame(swing);
        })(t0);
      }, HOLD);
    }, { threshold: 0.55 });
    io.observe(stage);
  });
})();
