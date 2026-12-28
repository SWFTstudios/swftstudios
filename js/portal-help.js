/**
 * "Need help?" on the client dashboard: common questions, search, a pointer to the right spot on the
 * page, a first look around, and a way to ask SWFT. The words live in data/portal-help.json.
 *
 *   var help = SWFTHelp.mount({ tab: selectTab, preview: false });
 *   help.welcome();   // offers the look around once per browser, after the dashboard has loaded
 */
(function () {
  var SEEN = "swft-help-seen";
  var STOP = /^(a|an|and|are|at|can|could|do|does|for|how|i|im|in|is|it|me|my|of|on|or|please|that|the|this|to|u|we|what|where|with|you|your|want|need|help|get)$/;

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(cls, text, fn) { var b = h("button", cls, text); b.type = "button"; b.onclick = fn; return b; }

  // ---------- Search: whole words, light on endings, so "photo" finds "photos" and "publishing" finds "publish" ----------
  function words(s) {
    return String(s || "").toLowerCase().replace(/['\u2019]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  }
  function stem(w) { return w.length > 4 ? w.replace(/(ing|ed|es|s|e)$/, "") : w.replace(/s$/, ""); }
  function has(list, w) { return list.some(function (x) { return x === w || (w.length > 3 && x.indexOf(w) === 0); }); }
  function find(topics, text) {
    var asked = words(text).filter(function (w) { return !STOP.test(w); }).map(stem);
    if (!asked.length) return [];
    return topics.map(function (t, i) {
      var q = words(t.q).map(stem), more = words(t.words).map(stem);
      var score = asked.reduce(function (n, w) { return n + (has(q, w) ? 3 : has(more, w) ? 2 : 0); }, 0);
      return { t: t, i: i, score: score };
    }).filter(function (x) { return x.score; })
      .sort(function (a, b) { return b.score - a.score || a.i - b.i; })
      .slice(0, 5).map(function (x) { return x.t; });
  }

  function mount(opts) {
    var data = null, tip = null;

    // ---------- Finding a spot on the page ----------
    function spot(sel) {
      return [].slice.call(document.querySelectorAll(sel)).filter(function (n) { return n.getClientRects().length && getComputedStyle(n).visibility !== "hidden"; })[0] || null;
    }
    /** Is it on this client's dashboard? A card on the other tab counts; a card that is switched off doesn't. */
    function available(x) {
      if (!x.target) return false;
      return [].slice.call(document.querySelectorAll(x.target)).some(function (n) {
        for (var p = n; p; p = p.parentElement) if (p.hidden && p.getAttribute("role") !== "tabpanel") return false;
        return n.closest("[role=tabpanel]") || n.getClientRects().length;
      });
    }

    // ---------- Pointer: a light around the spot, a note beside it ----------
    function closeTip(focusBack) {
      if (!tip) return;
      cancelAnimationFrame(tip.frame);
      document.removeEventListener("keydown", tip.key);
      tip.ring.remove(); tip.note.remove(); tip = null;
      if (focusBack) open.focus({ preventScroll: true });
    }
    function point(x, step) {
      closeTip();
      if (x.tab) opts.tab(x.tab);
      var el = spot(x.target);
      if (!el) return;
      var ring = h("div", "help-ring"), note = h("div", "help-note");
      note.setAttribute("role", "dialog"); note.setAttribute("aria-label", x.title || x.q); note.tabIndex = -1;
      if (step) note.append(h("p", "help-note__count", (step.i + 1) + " of " + step.of));
      note.append(h("p", "help-note__title", x.title || x.q), h("p", "help-note__text", x.tip));
      var row = h("div", "help-note__row");
      if (step) {
        if (step.i) row.append(btn("portal-btn-ghost", "Back", function () { step.go(step.i - 1); }));
        var last = step.i === step.of - 1;
        row.append(btn("mf-btn mf-btn--sm", last ? "Done" : "Next", function () { if (last) closeTip(true); else step.go(step.i + 1); }));
        if (!last) row.append(btn("help-plain", "Skip", function () { closeTip(true); }));
      } else {
        row.append(btn("mf-btn mf-btn--sm", "Got It", function () { closeTip(true); }), btn("help-plain", "Still Stuck?", function () { closeTip(); ask(); }));
      }
      note.append(row);
      document.body.append(ring, note);

      var box = el.getBoundingClientRect(), room = innerHeight - note.offsetHeight - 140;
      // Put short things mid-screen and tall ones near the top, so the note always has space.
      if (getComputedStyle(el).position !== "fixed" && !el.closest(".sn-nav, .sd")) scrollTo({ top: Math.max(0, scrollY + box.top - (box.height < room ? (innerHeight - box.height - note.offsetHeight) / 2 : 90)), behavior: "instant" });

      function place() {
        if (!tip) return;
        if (!el.getClientRects().length) { closeTip(); return; } // they switched tabs
        var r = el.getBoundingClientRect(), nw = note.offsetWidth, nh = note.offsetHeight, pad = 8, gap = 14;
        var top = r.top - pad, bottom = r.bottom + pad;
        ring.style.cssText = "top:" + top + "px;left:" + (r.left - pad) + "px;width:" + (r.width + pad * 2) + "px;height:" + (bottom - top) + "px";
        var y = bottom + gap;
        if (y + nh > innerHeight - 12) y = top - gap - nh;
        if (y < 12) y = innerHeight - nh - 12; // taller than the screen: sit over its lower part
        note.style.top = y + "px";
        note.style.left = Math.max(12, Math.min(r.left - pad, innerWidth - nw - 12)) + "px";
        tip.frame = requestAnimationFrame(place);
      }
      tip = { ring: ring, note: note, key: function (e) { if (e.key === "Escape") closeTip(true); } };
      document.addEventListener("keydown", tip.key);
      place();
      note.focus({ preventScroll: true });
    }
    function tour() {
      var steps = data.tour.filter(available);
      panel.close();
      (function go(i) { point(steps[i], { i: i, of: steps.length, go: go }); })(0);
    }

    // ---------- Panel ----------
    var open = btn("mf-btn help-open", null, function () { closeTip(); show(); home(); });
    open.id = "help-btn"; open.setAttribute("aria-haspopup", "dialog");
    open.append(h("span", "help-open__mark", "?"), document.createTextNode("Need help?"));
    open.firstChild.setAttribute("aria-hidden", "true");
    var panel = h("dialog", "help-panel"), body = h("div", "help-panel__body");
    panel.setAttribute("aria-labelledby", "help-title");
    panel.append(btn("help-panel__close", "Close", function () { panel.close(); }), body);
    panel.addEventListener("click", function (e) { if (e.target === panel) panel.close(); });
    document.body.append(open, panel);

    function show() { hideWelcome(); if (!panel.open) panel.showModal(); }
    function view(title, nodes, back) {
      var t = h("h2", "help-title", title);
      t.id = "help-title"; t.tabIndex = -1;
      body.replaceChildren();
      if (back) body.append(btn("help-plain help-back", "\u2190 All questions", function () { home(); }));
      body.append.apply(body, [t].concat(nodes));
      body.scrollTop = 0;
      t.focus({ preventScroll: true });
    }
    function list(topics) {
      var ul = h("ul", "help-list");
      topics.forEach(function (t) { var li = h("li"); li.append(btn("help-q", t.q, function () { answer(t); })); ul.append(li); });
      return ul;
    }

    function load() {
      return data ? Promise.resolve(true) : fetch("/data/portal-help.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) { data = d; return true; }, function () { return false; });
    }

    function home(text) {
      load().then(function (ok) {
        if (!ok) { ask(text); return; }
        var input = h("input", "help-search"), results = h("div"), foot = h("div", "help-foot");
        input.type = "search"; input.placeholder = "Try: change a photo"; input.value = text || "";
        input.setAttribute("aria-label", "What do you need help with?"); input.enterKeyHint = "search";
        var count = h("p", "help-sr"); count.setAttribute("role", "status");
        function draw() {
          var q = input.value.trim();
          foot.hidden = !!q; // search results carry their own Ask Us
          if (!q) {
            var rest = data.topics.filter(function (t) { return !t.top; }), groups = [];
            rest.forEach(function (t) { if (groups.indexOf(t.group) < 0) groups.push(t.group); });
            var more = h("details", "help-more"); more.append(h("summary", null, "More questions"));
            groups.forEach(function (g) { more.append(h("h3", "portal-stat-label", g), list(rest.filter(function (t) { return t.group === g; }))); });
            count.textContent = "";
            results.replaceChildren(list(data.topics.filter(function (t) { return t.top; })), more);
            return;
          }
          var hits = find(data.topics, q);
          count.textContent = hits.length === 1 ? "1 answer" : hits.length + " answers";
          results.replaceChildren(hits.length ? list(hits) : h("p", "portal-muted", "We don't have an answer for that here yet. Send it to us and we'll help."));
          results.append(btn("mf-btn mf-btn--sm help-gap" + (hits.length ? " mf-btn--ghost" : ""), hits.length ? "None of these? Ask Us" : "Ask Us This", function () { ask(q); }));
        }
        input.oninput = draw;
        input.onkeydown = function (e) { if (e.key === "Enter") { var first = results.querySelector("button"); if (first) first.click(); } };
        draw();
        if (data.tour.filter(available).length > 2) foot.append(btn("mf-btn mf-btn--sm mf-btn--ghost", "Show Me Around", tour));
        foot.append(btn("mf-btn mf-btn--sm mf-btn--ghost", "Ask Us", function () { ask(); }));
        view("What do you need help with?", [input, count, results, foot]);
        // On a phone the keyboard would cover the questions, so leave the box for them to tap.
        if (matchMedia("(hover: hover)").matches) input.focus();
      });
    }

    function answer(t) {
      var here = available(t), lines = !t.target || here ? t.a : t.without || t.a, other = data.topics.filter(function (x) { return x.id === t.instead; })[0];
      var to = here ? t : other && available(other) ? other : null; // what Show Me Where points at
      var out = lines.length > 1 && lines === t.a && here ? h("ol", "help-steps") : h("div", "help-steps");
      lines.forEach(function (x) { out.append(h(out.tagName === "OL" ? "li" : "p", null, x)); });
      var row = h("div", "help-foot");
      if (to) row.append(btn("mf-btn mf-btn--sm", "Show Me Where", function () { panel.close(); point(to); }));
      row.append(btn("mf-btn mf-btn--sm" + (to || !(t.ask || lines === t.without) ? " mf-btn--ghost" : ""), to ? "Still Stuck? Ask Us" : "Ask Us", function () { ask(); }));
      view(t.q, [out, row], true);
    }

    /** Hand over to the Ask a Question tab, with what they typed. Without a project there is no such tab. */
    function ask(text) {
      if (spot("#tab-question")) {
        panel.close();
        opts.tab("question");
        var box = document.querySelector("#question-text");
        if (text && !box.value.trim()) box.value = text;
        box.scrollIntoView({ block: "center", behavior: "instant" });
        box.focus({ preventScroll: true });
        return;
      }
      if (!panel.open) show();
      var p = h("p", "portal-muted", "Email us at hello@swftstudios.com and we'll help. You can also "), a = h("a", "portal-link", "book a call");
      a.href = "https://cal.com/swftstudios/swft-meeting"; a.target = "_blank"; a.rel = "noopener";
      p.append(a, ".");
      view("Ask us", [p], !!data);
    }

    // ---------- First visit ----------
    var card = null;
    function hideWelcome() {
      if (card) card.remove();
      card = null;
      try { localStorage.setItem(SEEN, "1"); } catch (e) { /* private mode */ }
    }
    function welcome() {
      var seen = opts.preview;
      try { seen = seen || localStorage.getItem(SEEN); } catch (e) { /* private mode */ }
      if (seen || panel.open || tip) return;
      load().then(function (ok) {
        if (!ok || panel.open || tip || data.tour.filter(available).length < 3) return;
        card = h("section", "help-note help-welcome");
        card.setAttribute("aria-label", "Welcome");
        var row = h("div", "help-note__row");
        row.append(btn("mf-btn mf-btn--sm", "Show Me Around", function () { hideWelcome(); tour(); }), btn("help-plain", "Not Now", hideWelcome));
        card.append(h("p", "help-note__title", "New here?"), h("p", "help-note__text", "Take a quick look at where everything is. If you ever get lost, press Need help?"), row);
        document.body.append(card);
      });
    }
    return { welcome: welcome };
  }

  window.SWFTHelp = { mount: mount, find: find };
})();
