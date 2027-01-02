/* ============================================================
   The workflow that solves it, drawn in front of the visitor.
   Same shape as the SWFT Method diagrams: three inputs, three steps, the
   outcome, then a learning loop back to step one. When there is a client
   story it is drawn as that client's first; then their name is crossed out,
   the visitor's goes in, and every box is rewritten for them.
   Words: data/workflows.json. Styles: css/swft-workflow.css (loaded here).
   Used by js/swft-finder.js.

     SWFTWorkflow.load()                      -> Promise(data)
     SWFTWorkflow.mount(el, opts)             -> { setPerson, destroy }
       opts: data, workflow (an entry, or any object of the same shape),
             person (people[].id), name (optional, instead of "You"),
             diy (element for the do-it-yourself steps), onPerson(id)
   Reduced motion: everything is shown finished, already about the visitor.
   ============================================================ */
(function () {
  "use strict";
  var V = "20270102-read", NS = "http://www.w3.org/2000/svg";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ---------- Words (pure, so tests and the page builder can call them) ---------- */
  function person(data, id) { return data.people.filter(function (p) { return p.id === id; })[0] || data.people[0]; }
  function fill(text, who) {
    return String(text == null ? "" : text).replace(/\{(\w+)\}/g, function (all, k) {
      var v = who.say[k.toLowerCase()];
      return v == null ? all : k.charAt(0) === k.charAt(0).toUpperCase() ? v.charAt(0).toUpperCase() + v.slice(1) : v;
    });
  }
  /** Who is speaking, from what they typed: "I'm a roofer…" -> contractor. "" when they didn't say. */
  function guess(text, data) {
    var said = String(text || "").toLowerCase().replace(/['’]/g, "").split(/[^a-z0-9]+/).filter(Boolean), best = "", top = 0;
    data.people.forEach(function (p) {
      var list = p.words.split(" "), n = said.filter(function (w) { return list.indexOf(w) !== -1; }).length;
      if (n > top) { top = n; best = p.id; }
    });
    return best;
  }
  /** The workflows for a list of need ids, in that order, each one once. */
  function forNeeds(ids, data) {
    var out = [];
    ids.forEach(function (id) { data.workflows.forEach(function (w) { if (w.needs.indexOf(id) !== -1 && out.indexOf(w) === -1) out.push(w); }); });
    return out;
  }

  /* ---------- Loading ---------- */
  var dataP = null, cssP = null;
  function css() {
    if (!cssP) cssP = new Promise(function (go) {
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/css/swft-workflow.css?v=" + V;
      l.onload = l.onerror = go; document.head.appendChild(l);
    });
    return cssP;
  }
  function load() {
    if (!dataP) dataP = Promise.all([
      fetch("/data/workflows.json?v=" + V, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw Error("workflows"); return r.json(); }), css()
    ]).then(function (d) { return d[0]; }).catch(function (e) { dataP = null; throw e; });
    return dataP;
  }

  /* ---------- Drawing ---------- */
  // Slightly uneven lines, the same every time for the same box
  function hand(seed) { var s = seed * 9301 + 7; return function (n) { s = (s * 9301 + 49297) % 233280; return (s / 233280 - 0.5) * 2 * n; }; }
  function n1(n) { return Math.round(n * 10) / 10; }
  function boxPath(b, r, j) {
    var x = b.x, y = b.y, X = b.x + b.w, Y = b.y + b.h, p = function (a, c) { return n1(a + j(1.6)) + " " + n1(c + j(1.6)); };
    return "M" + p(x + r, y) + " Q" + p((x + X) / 2, y) + " " + p(X - r, y) + " Q" + n1(X) + " " + n1(y) + " " + p(X, y + r) +
      " Q" + p(X, (y + Y) / 2) + " " + p(X, Y - r) + " Q" + n1(X) + " " + n1(Y) + " " + p(X - r, Y) +
      " Q" + p((x + X) / 2, Y) + " " + p(x + r, Y) + " Q" + n1(x) + " " + n1(Y) + " " + p(x, Y - r) +
      " Q" + p(x, (y + Y) / 2) + " " + p(x, y + r) + " Q" + n1(x) + " " + n1(y) + " " + n1(x + r + 5) + " " + n1(y + j(1.4));
  }
  // A line through square corners, rounded. pts: [[x,y],…]
  function linePath(pts) {
    var d = "M" + n1(pts[0][0]) + " " + n1(pts[0][1]);
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], c = pts[i + 1];
      if (!c) { d += " L" + n1(b[0]) + " " + n1(b[1]); break; }
      var l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(14, l1 / 2, l2 / 2);
      if (r < 0.5) { d += " L" + n1(b[0]) + " " + n1(b[1]); continue; }
      d += " L" + n1(b[0] - (b[0] - a[0]) / l1 * r) + " " + n1(b[1] - (b[1] - a[1]) / l1 * r) + " Q" + n1(b[0]) + " " + n1(b[1]) + " " + n1(b[0] + (c[0] - b[0]) / l2 * r) + " " + n1(b[1] + (c[1] - b[1]) / l2 * r);
    }
    return d;
  }
  function headPath(pts) {
    var b = pts[pts.length - 1], a = pts[pts.length - 2], t = Math.atan2(b[1] - a[1], b[0] - a[0]), s = 9;
    var q = function (o) { return n1(b[0] - s * Math.cos(t + o)) + " " + n1(b[1] - s * Math.sin(t + o)); };
    return "M" + q(0.5) + " L" + n1(b[0]) + " " + n1(b[1]) + " L" + q(-0.5);
  }
  function el(name, attrs, parent) { var e = document.createElementNS(NS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }

  // When each piece is drawn, in ms
  var AT = { in0: 0, in1: 180, in2: 360, feed: 620, st0: 900, a0: 1250, st1: 1350, a1: 1700, st2: 1800, toOut: 2150, out: 2350, toLoop: 2750, lp0: 2900, a2: 3200, lp1: 3300, back: 3650 };
  var DRAWN = 4300, HOLD = 2600;
  var ids = 0;

  function mount(root, opts) {
    var data = opts.data, w = opts.workflow, story = w.story || null, client = story && data.clients[story.case];
    var who = person(data, opts.person || "any"), name = opts.name || "You", uid = "wk" + (++ids);
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window);
    var timers = [], raf = 0, dead = false, view = "you", io = null, ro = null;
    var keys = ["in0", "in1", "in2", "st0", "st1", "st2", "out", "lp0", "lp1"];
    var boxes = w.inputs.concat(w.steps, [w.outcome], w.loop);
    var told = story ? story.inputs.concat(story.steps, [story.outcome], story.loop || [null, null]) : [];

    function node(i) {
      return '<li class="wk-node wk-node--' + keys[i].slice(0, 2) + '" data-k="' + keys[i] + '" style="--at:' + AT[keys[i]] + 'ms">' +
        '<b data-t></b><span class="wk-text" data-x></span></li>';
    }
    function zone(cls, label, from, to) {
      var s = ""; for (var i = from; i < to; i++) s += node(i);
      return '<div class="wk-zone wk-zone--' + cls + '"><p class="wk-zone__l">' + label + '</p><ol>' + s + "</ol></div>";
    }
    root.innerHTML =
      '<section class="wk' + (story ? " has-story" : "") + '" aria-labelledby="' + uid + '-t">' +
        '<header class="wk-head"><div><p class="mf-label">(Your workflow)</p><h3 class="wk-title" id="' + uid + '-t"></h3><p class="wk-promise">' + "</p></div>" +
          '<div class="wk-ctrl">' +
            '<label class="wk-pick"><span>For</span><select aria-label="What kind of business is it for?">' + data.people.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p === who ? " selected" : "") + ">" + esc(p.label) + "</option>"; }).join("") + "</select></label>" +
            (story ? '<div class="wk-tabs" role="group" aria-label="Whose workflow to show"><button type="button" data-view="them" aria-pressed="false">' + esc(client.first) + '</button><button type="button" data-view="you" aria-pressed="true">' + esc(name) + "</button></div>" : "") +
          "</div></header>" +
        '<div class="wk-board">' +
          '<svg class="wk-ink" aria-hidden="true" focusable="false"></svg>' +
          (story ? '<p class="wk-for" aria-hidden="true"><span class="wk-for__them">' + esc(client.name) + '</span> <span class="wk-for__you"></span></p>' : "") +
          zone("in", "What we start with", 0, 3) + zone("st", "What gets built", 3, 6) + zone("out", "What you get", 6, 7) + zone("lp", "What keeps it working", 7, 9) +
          '<span class="wk-drop" aria-hidden="true"></span>' +
        "</div>" +
        '<div class="wk-foot">' +
          (story ? '<p>We drew this one for <a href="' + esc(client.url) + '">' + esc(client.name) + "</a>, " + esc(client.who) + ". Same steps, your business.</p>" : "<p>This is the plan we’d start you on. We’ll fit it to you on a call.</p>") +
          (calm ? "" : '<button type="button" class="wk-again" data-again>Draw it again</button>') +
        "</div>" +
        '<p class="mf-visually-hidden" aria-live="polite" data-say></p>' +
      "</section>";
    var sec = root.firstChild, board = sec.querySelector(".wk-board"), ink = sec.querySelector(".wk-ink"), drop = sec.querySelector(".wk-drop"), route = null, stops = [];
    var nodes = keys.map(function (k) { return sec.querySelector('[data-k="' + k + '"]'); });

    function write(i) {
      var them = view === "them", t = them ? told[i] : boxes[i].text, n = nodes[i];
      n.querySelector("[data-t]").textContent = fill(boxes[i].title, them ? person(data, client.person) : who);
      n.querySelector("[data-x]").textContent = t == null ? "" : fill(t, who);
      n.classList.toggle("is-quiet", them && t == null);
    }
    function words() {
      sec.querySelector(".wk-title").textContent = fill(w.title, who);
      sec.querySelector(".wk-promise").textContent = fill(w.promise, who);
      var y = sec.querySelector(".wk-for__you"); if (y) y.textContent = name + (who.id === "any" ? "" : ", " + who.label);
      for (var i = 0; i < nodes.length; i++) write(i);
      if (opts.diy) opts.diy.innerHTML = '<h4 class="wk-h">Do it yourself, <span class="an an-hl is-drawn">free</span></h4><ol class="wk-diy">' + w.diy.map(function (s) {
        return "<li>" + esc(fill(s.text, who)) + (s.link ? ' <a href="' + esc(s.link.href) + '" target="_blank" rel="noopener">' + esc(s.link.label) + "</a>" : "") + "</li>";
      }).join("") + "</ol>";
    }

    // Boxes and arrows, measured from where the words ended up
    function draw() {
      if (dead) return;
      var W = board.clientWidth, H = board.clientHeight, b = {}, o = board.getBoundingClientRect();
      if (!W) return;
      nodes.forEach(function (n, i) { var r = n.getBoundingClientRect(); b[keys[i]] = { x: r.left - o.left - board.clientLeft, y: r.top - o.top - board.clientTop, w: r.width, h: r.height }; });
      ink.setAttribute("viewBox", "0 0 " + W + " " + H); ink.textContent = "";
      var defs = el("defs", {}, ink);
      var cx = function (k) { return b[k].x + b[k].w / 2; }, cy = function (k) { return b[k].y + b[k].h / 2; }, L = function (k) { return b[k].x; }, R = function (k) { return b[k].x + b[k].w; }, T = function (k) { return b[k].y; }, B = function (k) { return b[k].y + b[k].h; };
      keys.forEach(function (k, i) { el("path", { d: boxPath(b[k], k === "out" ? 26 : 10, hand(i + 1)), "class": "wk-line wk-line--" + k.slice(0, 2), pathLength: 1, style: "--at:" + AT[k] + "ms" }, ink); });
      function arrow(pts, at, dashed) {
        var d = linePath(pts), st = "--at:" + at + "ms";
        if (dashed) { // a solid line uncovers the dashed one
          var m = el("mask", { id: uid + "-m", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, defs);
          el("path", { d: d, "class": "wk-line wk-line--mask", pathLength: 1, style: st }, m);
          el("path", { d: d, "class": "wk-dash", mask: "url(#" + uid + "-m)" }, ink);
        } else el("path", { d: d, "class": "wk-line wk-line--arrow", pathLength: 1, style: st }, ink);
        el("path", { d: headPath(pts), "class": "wk-line wk-line--arrow wk-line--head", pathLength: 1, style: "--at:" + (at + 330) + "ms" }, ink);
        return pts;
      }
      var g = 7, wide = Math.abs(T("st0") - T("st1")) < 4, run = [];
      if (wide) {
        var mid = (B("in0") + T("st0")) / 2 + 4;
        [0, 1, 2].forEach(function (i) { var k = "in" + i, tx = cx("st0") + (i - 1) * 26; arrow(Math.abs(tx - cx(k)) < 34 ? [[cx(k), B(k) + g], [cx(k), T("st0") - g]] : [[cx(k), B(k) + g], [cx(k), mid], [tx, mid], [tx, T("st0") - g]], AT.feed + i * 60); });
        run.push(arrow([[R("st0") + g, cy("st0")], [L("st1") - g, cy("st0")]], AT.a0), arrow([[R("st1") + g, cy("st0")], [L("st2") - g, cy("st0")]], AT.a1));
        var ox = Math.max(L("out"), L("st2")) + 46; run.push(arrow([[ox, B("st2") + g], [ox, T("out") - g]], AT.toOut));
        run.push(arrow([[L("out") - g, cy("lp0")], [R("lp0") + g, cy("lp0")]], AT.toLoop), arrow([[L("lp0") - g, cy("lp0")], [R("lp1") + g, cy("lp0")]], AT.a2));
        run.push(arrow([[cx("lp1"), T("lp1") - g], [cx("lp1"), B("st0") + g]], AT.back, true));
      } else {
        var down = function (a, z, at) { var x = R(a) - 20; return arrow([[x, B(a) + 4], [x, T(z) - 5]], at); };
        down("in2", "st0", AT.feed);
        run.push(down("st0", "st1", AT.a0), down("st1", "st2", AT.a1), down("st2", "out", AT.toOut), down("out", "lp0", AT.toLoop), down("lp0", "lp1", AT.a2));
        var ex = W - 13; run.push(arrow([[R("lp1") + 3, cy("lp1")], [ex, cy("lp1")], [ex, cy("st0")], [R("st0") + 5, cy("st0")]], AT.back, true));
      }
      board.classList.toggle("is-wide", wide);
      // The route a customer takes: through the middle of each box
      var pts = [[cx("st0"), cy("st0")]], order = ["st1", "st2", "out", "lp0", "lp1"]; stops = [["st0", 0]];
      run.forEach(function (seg, i) { pts = pts.concat(seg); pts.push(order[i] ? [cx(order[i]), cy(order[i])] : [cx("st0"), cy("st0")]); });
      route = el("path", { d: "M" + pts.map(function (p) { return n1(p[0]) + " " + n1(p[1]); }).join(" L"), fill: "none", stroke: "none" }, ink);
      var acc = 0, at = 0;
      run.forEach(function (seg, i) { for (var k = 0; k <= seg.length; k++) { acc += Math.hypot(pts[at + 1][0] - pts[at][0], pts[at + 1][1] - pts[at][1]); at++; } if (order[i]) stops.push([order[i], acc]); });
    }

    /* ---------- The show ---------- */
    function later(fn, ms) { timers.push(setTimeout(function () { if (!dead) fn(); }, ms)); }
    function stop() { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf); drop.classList.remove("is-on"); nodes.forEach(function (n) { n.classList.remove("is-hit", "is-turning"); }); }
    function press() { sec.querySelectorAll("[data-view]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-view") === view ? "true" : "false"); }); sec.classList.toggle("is-them", view === "them"); }
    // Put the visitor (or the client) in the picture, box by box
    function show(v, slow) {
      view = v; press();
      if (!slow) { words(); draw(); return 0; }
      nodes.forEach(function (n, i) { later(function () { n.classList.add("is-turning"); }, 500 + i * 130); later(function () { write(i); n.classList.remove("is-turning"); }, 700 + i * 130); });
      later(draw, 760 + nodes.length * 130);
      return 900 + nodes.length * 130;
    }
    // One customer travels the whole loop
    function lap() {
      if (!route) return;
      var len = route.getTotalLength(), t0 = 0, ms = 4200, next = 0;
      drop.classList.add("is-on");
      (function step(now) {
        if (dead) return;
        t0 = t0 || now; var t = Math.min(1, (now - t0) / ms), at = len * (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), p = route.getPointAtLength(at);
        drop.style.transform = "translate(" + n1(p.x) + "px," + n1(p.y) + "px)";
        while (stops[next] && at >= stops[next][1] - 30) { nodes[keys.indexOf(stops[next][0])].classList.add("is-hit"); next++; }
        if (t < 1) raf = requestAnimationFrame(step);
        else { drop.classList.remove("is-on"); nodes.forEach(function (n) { n.classList.remove("is-hit"); }); sec.classList.add("is-done"); }
      })(performance.now());
    }
    function play() {
      stop(); sec.classList.remove("is-drawing", "is-done", "is-wait");
      view = story ? "them" : "you"; press(); words(); draw();
      void sec.offsetWidth; sec.classList.add("is-drawing");
      if (story) later(function () { later(lap, show("you", true)); }, DRAWN + HOLD);
      else later(lap, DRAWN);
      later(function () { sec.classList.remove("is-drawing"); }, DRAWN); // so a later redraw doesn't start over
    }

    words(); press();
    sec.addEventListener("click", function (e) {
      var b = e.target.closest("[data-view]");
      if (b) { stop(); sec.classList.remove("is-drawing"); sec.classList.add("is-done"); show(b.getAttribute("data-view")); sec.querySelector("[data-say]").textContent = view === "them" ? "Showing how it worked for " + client.name : "Showing your workflow"; }
      if (e.target.closest("[data-again]")) play();
    });
    function setPerson(id) {
      if (id === who.id) return;
      who = person(data, id); sec.querySelector("select").value = who.id;
      stop(); sec.classList.remove("is-drawing"); sec.classList.add("is-done"); show("you");
    }
    sec.querySelector("select").addEventListener("change", function () { setPerson(this.value); if (opts.onPerson) opts.onPerson(this.value); });

    draw();
    if (calm) sec.classList.add("is-done");
    else {
      sec.classList.add("is-wait");
      io = new IntersectionObserver(function (es) { if (es[es.length - 1].isIntersecting) { io.disconnect(); play(); } }, { threshold: 0, rootMargin: "0px 0px -30% 0px" });
      io.observe(board);
    }
    var lastW = board.clientWidth;
    if ("ResizeObserver" in window) { ro = new ResizeObserver(function () { if (board.clientWidth !== lastW) { lastW = board.clientWidth; draw(); } }); ro.observe(board); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    return { setPerson: setPerson, destroy: function () { stop(); dead = true; if (io) io.disconnect(); if (ro) ro.disconnect(); root.innerHTML = ""; if (opts.diy) opts.diy.innerHTML = ""; } };
  }

  window.SWFTWorkflow = { load: load, mount: mount, fill: fill, guess: guess, person: person, forNeeds: forNeeds };
  document.dispatchEvent(new CustomEvent("swft:workflow-ready"));
})();
