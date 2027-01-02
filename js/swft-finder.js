/* ============================================================
   "Tell us what you need" ([data-finder]) and the same answers inside the
   site search. People describe the problem in their own words; the offers
   that fix it surface with the reason and an Add button, under the workflow
   that solves it (js/swft-workflow.js draws it, words in data/workflows.json).
   /workflows.html#booking opens one directly; ?who=coach sets the business.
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
      if (n.strong && said.some(function (w) { return words(n.strong).indexOf(w) !== -1; })) pts += 1;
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

  // The workflow drawing is its own script, fetched the first time it's needed
  var flowP = null;
  function flows() {
    if (!flowP) flowP = new Promise(function (go, no) {
      if (window.SWFTWorkflow) return go();
      var s = document.createElement("script"); s.src = "/js/swft-workflow.js?v=20270102-read"; s.onload = go; s.onerror = no; document.head.appendChild(s);
    }).then(function () { return window.SWFTWorkflow.load(); }).catch(function (e) { flowP = null; throw e; });
    return flowP;
  }
  /** The short version for site search: the promise, the steps, and a way to the drawing. */
  function strip(needs, text) {
    return flows().then(function (d) {
      var W = window.SWFTWorkflow, w = W.forNeeds(needs.map(function (n) { return n.id; }), d)[0];
      if (!w) return "";
      var id = W.guess(text, d), who = W.person(d, id);
      return '<div class="wk-strip"><b>' + esc(W.fill(w.title, who)) + "</b><ol>" + w.steps.concat([w.outcome]).map(function (s) { return "<li>" + esc(W.fill(s.title, who)) + "</li>"; }).join("") +
        '</ol><a class="mf-link" href="/workflows.html' + (id ? "?who=" + id : "") + "#" + esc(w.id) + '">See it drawn out, with the steps to do it yourself</a></div>';
    }).catch(function () { return ""; });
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
      out.innerHTML = '<div class="wk-heard" data-fd-heard hidden></div><div data-fd-flow></div><div class="wk-both" hidden><div data-fd-diy></div><div data-fd-offers></div></div>';
      var heard = out.querySelector("[data-fd-heard]"), flowBox = out.querySelector("[data-fd-flow]"), both = out.querySelector(".wk-both"), diy = out.querySelector("[data-fd-diy]"), offers = out.querySelector("[data-fd-offers]");
      var flow = null, flowId = "", chosen = "", who = "", whoSet = false, flowT, asked = 0;
      chips.innerHTML = d.data.chips.map(function (id) {
        var n = d.data.needs.filter(function (x) { return x.id === id; })[0];
        return n ? '<button type="button" class="fd-chip" aria-pressed="false" data-need="' + esc(id) + '">' + esc(n.label) + "</button>" : "";
      }).join("");

      // The workflow for the newest thing they said; the others stay one tap away
      function drawFlow(list) {
        var mine = ++asked;
        if (!list.length) { clear(); return; }
        flows().then(function (f) {
          if (mine !== asked) return;
          var W = window.SWFTWorkflow, all = W.forNeeds(list.map(function (n) { return n.id; }), f);
          var w = all.filter(function (x) { return x.id === chosen; })[0] || all[0];
          if (!w) { clear(); return; }
          var g = W.guess(input.value, f); if (g && !whoSet) who = g;
          var me = W.person(f, who);
          heard.hidden = all.length < 2;
          heard.innerHTML = all.length < 2 ? "" : "<span>We heard " + all.length + " things:</span>" + all.map(function (x) { return '<button type="button" data-flow="' + esc(x.id) + '" aria-pressed="' + (x === w) + '">' + esc(W.fill(x.title, me)) + "</button>"; }).join("");
          if (flow && flowId === w.id) { flow.setPerson(me.id); return; }
          if (flow) flow.destroy();
          flowId = w.id; both.hidden = false;
          flow = W.mount(flowBox, { data: f, workflow: w, person: me.id, diy: diy, onPerson: function (id) { who = id; whoSet = true; drawFlow(list); } });
        }).catch(function () { clear(); });
      }
      function clear() { if (flow) flow.destroy(); flow = null; flowId = ""; heard.hidden = true; heard.innerHTML = ""; both.hidden = !offers.innerHTML; }

      function draw(now) {
        var needs = d.data.needs.filter(function (n) { return picked.indexOf(n.id) !== -1; }), said = read(input.value, d.data);
        said.forEach(function (n) { if (needs.indexOf(n) === -1) needs.push(n); });
        chips.querySelectorAll("[data-need]").forEach(function (b) {
          var id = b.getAttribute("data-need");
          b.setAttribute("aria-pressed", picked.indexOf(id) !== -1 ? "true" : "false");
          b.classList.toggle("is-heard", picked.indexOf(id) === -1 && needs.some(function (n) { return n.id === id; }));
        });
        var typed = words(input.value).filter(function (w) { return !STOP.test(w); }).length;
        var lost = !needs.length && typed && input.value.trim().length > 3;
        // Newest tap first, then what they typed. Nothing matched: show where we'd start.
        var order = picked.slice().reverse().map(function (id) { return d.data.needs.filter(function (n) { return n.id === id; })[0]; }).filter(Boolean).concat(said);
        if (lost) order = d.data.needs.filter(function (n) { return n.id === "unsure"; });
        clearTimeout(flowT); flowT = setTimeout(function () { drawFlow(order); }, now === true ? 0 : 420);
        var res = answer(needs, d.cat), key = JSON.stringify(res) + lost;
        if (key === shown) return; shown = key;
        offers.innerHTML = needs.length ? '<h4 class="wk-h">Or have us do it</h4>' + html(res, d.cat)
          : lost ? '<h4 class="wk-h">Or just ask us</h4><p class="fd-none">We haven’t drawn that one yet, so this is how we’d start. <a class="mf-link" href="/contact.html">Tell us about it</a> or <a class="mf-link" href="' + CAL + '" target="_blank" rel="noopener">book a free call</a>.</p>' : "";
        both.hidden = !offers.innerHTML;
        root.classList.toggle("has-answer", !!needs.length);
        say.textContent = res.offers.length ? "This is what we’d bring: " + res.offers.map(function (e) { return d.cat[e.id].name; }).join(", ") + "." : "";
        clearTimeout(sent);
        if (needs.length) sent = setTimeout(function () { try { window.SWFTAnalytics.track("finder_answer", { needs: needs.map(function (n) { return n.id; }).join(","), offers: res.offers.map(function (e) { return e.id; }).join(",") }); } catch (e) { /* optional */ } }, 1200);
      }
      function open(id, go) { // a workflow by name, from a link
        return flows().then(function (f) {
          var w = f.workflows.filter(function (x) { return x.id === id; })[0]; if (!w) return;
          input.value = ""; picked = [w.needs[0]]; chosen = w.id; draw(true);
          if (go) root.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        }).catch(function () { /* the page lists every workflow anyway */ });
      }
      var t; input.addEventListener("input", function () { chosen = ""; clearTimeout(t); t = setTimeout(draw, 160); });
      root.addEventListener("submit", function (e) { e.preventDefault(); draw(true); });
      root.addEventListener("click", function (e) {
        var f = e.target.closest("[data-flow]");
        if (f) { chosen = f.getAttribute("data-flow"); draw(true); var again = heard.querySelector('[data-flow="' + chosen + '"]'); if (again) again.focus(); return; }
        var b = e.target.closest("[data-need]");
        if (!b) return;
        var id = b.getAttribute("data-need"), k = picked.indexOf(id);
        if (k === -1) picked.push(id); else picked.splice(k, 1);
        chosen = ""; draw(true);
      });
      if (root.hasAttribute("data-fd-links")) {
        var q = new URLSearchParams(location.search).get("who"); if (q) { who = q; whoSet = true; }
        window.addEventListener("hashchange", function () { if (root.isConnected) open(location.hash.slice(1), true); });
        document.addEventListener("click", function (e) { var a = e.target.closest('a[href^="#"]'); if (a && a.hash === location.hash && root.isConnected) open(a.hash.slice(1), true); });
        if (location.hash.length > 1) open(location.hash.slice(1), true);
      }
      draw();
    }).catch(function () { root.hidden = true; });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-fd-all]");
    if (b) { window.SWFTCart.addAll(b.getAttribute("data-fd-all").split(",")); b.textContent = "Added"; b.disabled = true; }
  });

  function init() { if (window.SWFTCart) document.querySelectorAll("[data-finder]").forEach(mount); }
  window.SWFTFinder = { read: read, answer: answer, html: html, strip: strip, load: load, init: init };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  document.addEventListener("swft:cart-ready", init);
  document.addEventListener("swft:page", init);
})();
