/* ============================================================
   "Tell us what you need" ([data-finder]) and the same answers inside the
   site search. People describe the problem in their own words; the offers
   that fix it surface with the reason and an Add button.
   Words and reasons: data/needs.json. Prices: data/pricing.json, through
   js/cart.js. Nothing typed here leaves the browser.
   ============================================================ */
(function () {
  "use strict";
  var CAL = "https://cal.com/swftstudios/swft-meeting";
  var STOP = /^(i|im|ive|a|an|the|my|me|we|our|us|to|of|and|or|for|is|are|be|it|its|in|on|at|with|that|this|want|wants|need|needs|would|like|get|getting|can|could|you|your|really|just|some|so|but|do|does|have|has|people|please|when|they|them|am|was|if|as|by|from|more|up|looking)$/;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function words(s) { return String(s || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean); }
  function same(a, b) { // "review" and "reviews", or a word still being typed
    return a === b || (a.length > 3 && b.indexOf(a) === 0) || (b.length > 3 && a.indexOf(b) === 0 && a.length - b.length < 4);
  }

  /** Which needs a sentence points at, strongest first. Pure, so tests can call it. */
  function read(text, data) {
    var said = words(text).filter(function (w) { return !STOP.test(w); });
    if (!said.length) return [];
    var hits = data.needs.map(function (n) {
      var list = words(n.words), title = words(n.label);
      var pts = said.reduce(function (sum, w) {
        if (!list.some(function (x) { return same(w, x); })) return sum;
        // A word that few needs share says more than one that many do
        var shared = data.needs.filter(function (o) { return words(o.words).some(function (x) { return same(w, x); }); }).length;
        return sum + 1 / shared + (title.indexOf(w) !== -1 ? 0.15 : 0);
      }, 0);
      return { need: n, points: pts };
    }).filter(function (h) { return h.points > 0; }).sort(function (a, b) { return b.points - a.points; });
    if (!hits.length) return [];
    var top = hits[0].points;
    return hits.filter(function (h) { return h.points >= top * 0.5; }).slice(0, 4).map(function (h) { return h.need; });
  }

  /** Offers for a set of needs: one Site Plan at most (the fullest one asked for), up to three in all. */
  function answer(needs, cat) {
    var by = {}, also = [];
    needs.forEach(function (n, i) {
      if (n.also) also.push(n.also);
      (n.offers || []).forEach(function (o) {
        if (!cat[o.id]) return;
        var e = by[o.id] = by[o.id] || { id: o.id, points: 0, why: [], needs: [] };
        e.points += o.weight - i * 0.1; e.why.push(o.why); e.needs.push(n.label);
      });
    });
    var list = Object.keys(by).map(function (k) { return by[k]; });
    var plans = list.filter(function (e) { return cat[e.id].group; }).sort(function (a, b) { return cat[b.id].rank - cat[a.id].rank; });
    if (plans.length > 1) { // the fuller plan includes the smaller one, so it takes over its reasons
      plans.slice(1).forEach(function (e) { plans[0].points += e.points; plans[0].why = plans[0].why.concat(e.why); });
      list = list.filter(function (e) { return plans.indexOf(e) < 1; });
    }
    if (plans.length && needs.length > 1) list = list.filter(function (e) { return e.id !== "launch-site" || e.points >= plans[0].points; });
    list.sort(function (a, b) { return b.points - a.points; });
    return { offers: list.slice(0, 3), also: also };
  }

  var dataP = null;
  function load() {
    if (!dataP) dataP = Promise.all([
      fetch("/data/needs.json", { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw Error("needs"); return r.json(); }),
      window.SWFTCart.catalog()
    ]).then(function (d) { return { data: d[0], cat: d[1] }; }).catch(function (e) { dataP = null; throw e; });
    return dataP;
  }

  function card(e, cat, i) {
    var o = cat[e.id], have = window.SWFTCart.has(e.id);
    return '<li class="fd-card" style="--i:' + i + '"><div class="fd-card__top"><h3>' + esc(o.name) + '</h3><p class="fd-card__price">' + esc(o.priceLabel) + "</p></div>" +
      '<ul class="fd-why">' + e.why.filter(function (w, k, a) { return a.indexOf(w) === k; }).slice(0, 3).map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" +
      '<div class="fd-card__act">' + window.SWFTCart.toggle(e.id, have) + '<a class="mf-link" href="' + esc(o.url) + '">What you get</a></div></li>';
  }
  function html(res, cat) {
    var ids = res.offers.map(function (e) { return e.id; });
    var out = "";
    if (ids.length) out += '<ul class="fd-cards">' + res.offers.map(function (e, i) { return card(e, cat, i); }).join("") + "</ul>";
    if (res.also.length) out += '<ul class="fd-also">' + res.also.map(function (a) { return '<li><b>' + esc(a.name) + "</b> " + esc(a.why) + ' <a class="mf-link" href="' + esc(a.url) + '">See it</a></li>'; }).join("") + "</ul>";
    if (ids.length > 1) out += '<div class="fd-total"><p>Together: <b>' + esc(window.SWFTCart.totalLabel(ids)) + '</b></p><button type="button" class="mf-btn mf-btn--sm" data-fd-all="' + esc(ids.join(",")) + '">Yes, add ' + (ids.length === 2 ? "both" : "all three") + "</button></div>";
    return out;
  }

  // The words and prices are fetched as the finder comes near, or when it is used
  function near(root) {
    return new Promise(function (go) {
      if (!("IntersectionObserver" in window)) return go();
      var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); go(); } }, { rootMargin: "800px 0px" });
      io.observe(root); root.addEventListener("focusin", go, { once: true });
    });
  }

  function mount(root) {
    if (root.__finder) return; root.__finder = true;
    var input = root.querySelector("input"), chips = root.querySelector("[data-fd-chips]"), out = root.querySelector("[data-fd-out]"), say = root.querySelector("[data-fd-say]");
    var picked = [], shown = "", sent;
    root.hidden = false;
    near(root).then(load).then(function (d) {
      chips.innerHTML = d.data.chips.map(function (id) {
        var n = d.data.needs.filter(function (x) { return x.id === id; })[0];
        return n ? '<button type="button" class="fd-chip" aria-pressed="false" data-need="' + esc(id) + '">' + esc(n.label) + "</button>" : "";
      }).join("");
      function draw() {
        var needs = d.data.needs.filter(function (n) { return picked.indexOf(n.id) !== -1; });
        read(input.value, d.data).forEach(function (n) { if (needs.indexOf(n) === -1) needs.push(n); });
        chips.querySelectorAll("[data-need]").forEach(function (b) {
          var id = b.getAttribute("data-need");
          b.setAttribute("aria-pressed", picked.indexOf(id) !== -1 ? "true" : "false");
          b.classList.toggle("is-heard", picked.indexOf(id) === -1 && needs.some(function (n) { return n.id === id; }));
        });
        var res = answer(needs, d.cat), key = JSON.stringify(res);
        if (key === shown && out.innerHTML) return; shown = key;
        var typed = words(input.value).filter(function (w) { return !STOP.test(w); }).length;
        out.innerHTML = needs.length ? html(res, d.cat)
          : typed && input.value.trim().length > 3 ? '<p class="fd-none">We don’t have a set price for that yet. <a class="mf-link" href="/contact.html">Tell us about it</a> or <a class="mf-link" href="' + CAL + '" target="_blank" rel="noopener">book a free call</a>.</p>' : "";
        root.classList.toggle("has-answer", !!needs.length);
        say.textContent = res.offers.length ? "This is what we’d bring: " + res.offers.map(function (e) { return d.cat[e.id].name; }).join(", ") + "." : "";
        clearTimeout(sent);
        if (needs.length) sent = setTimeout(function () { try { window.SWFTAnalytics.track("finder_answer", { needs: needs.map(function (n) { return n.id; }).join(","), offers: res.offers.map(function (e) { return e.id; }).join(",") }); } catch (e) { /* optional */ } }, 1200);
      }
      var t; input.addEventListener("input", function () { clearTimeout(t); t = setTimeout(draw, 160); });
      root.addEventListener("submit", function (e) { e.preventDefault(); draw(); });
      root.addEventListener("click", function (e) {
        var b = e.target.closest("[data-need]");
        if (!b) return;
        var id = b.getAttribute("data-need"), k = picked.indexOf(id);
        if (k === -1) picked.push(id); else picked.splice(k, 1);
        draw();
      });
      draw();
    }).catch(function () { root.hidden = true; });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-fd-all]");
    if (b) { window.SWFTCart.addAll(b.getAttribute("data-fd-all").split(",")); b.textContent = "Added"; b.disabled = true; }
  });

  function init() { if (window.SWFTCart) document.querySelectorAll("[data-finder]").forEach(mount); }
  window.SWFTFinder = { read: read, answer: answer, html: html, load: load, init: init };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  document.addEventListener("swft:cart-ready", init);
  document.addEventListener("swft:page", init);
})();
