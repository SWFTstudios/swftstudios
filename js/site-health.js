/**
 * Draws one site health report. Used by the admin tab, the presentable page (/portal/health.html)
 * and the client's card. Everything from a report goes in as text, never as HTML.
 *   SWFTHealth.draw(root, report, { name, mode: "full" | "simple", history, ask })
 */
window.SWFTHealth = (function () {
  var NS = "http://www.w3.org/2000/svg";
  function el(tag, props, kids) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === "text") n.textContent = props[k];
      else if (k === "class") n.className = props[k];
      else if (k === "style") n.style.cssText = props[k];
      else n.setAttribute(k, props[k]);
    });
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  // Fixed drawings only, no report data in here.
  function svg(cls, box, inner) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("class", cls); s.setAttribute("viewBox", box); s.setAttribute("aria-hidden", "true");
    s.innerHTML = inner;
    if (cls === "sh-glass__wave") s.setAttribute("preserveAspectRatio", "none");
    return s;
  }
  var ICON = {
    pass: '<circle cx="12" cy="12" r="10"/><path d="m7.5 12.4 3 3 6-6.6"/>',
    warn: '<path d="M12 2.5 22.5 21h-21z"/><path d="M12 9v5.5M12 17.6v.1"/>',
    fail: '<rect x="2.5" y="2.5" width="19" height="19" rx="4"/><path d="m8 8 8 8M16 8l-8 8"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7.2v.1"/>',
  };
  var SAID = { pass: "Good", warn: "Could be better", fail: "Needs fixing", info: "Good to know" };
  function icon(st) { return svg("sh-i sh-i--" + st, "0 0 24 24", ICON[st]); }
  function level(n) { return n >= 90 ? "great" : n >= 75 ? "good" : n >= 50 ? "work" : "poor"; }
  var VERDICT = { great: "In great shape", good: "In good shape, with room to improve", work: "Needs some work", poor: "Needs attention now" };
  var FINE = { found: "Google can find it and show it.", robots: "AI assistants can read it.", speed: "It loads quickly.", safe: "It's online and protected.", ease: "People can use it easily." };
  var RANK = { fail: 0, warn: 1, info: 2, pass: 3 };
  function problems(a) { return a.checks.filter(function (c) { return c.status === "fail" || c.status === "warn"; }).sort(function (x, y) { return RANK[x.status] - RANK[y.status] || y.weight - x.weight; }); }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
  function day(s) { var d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }); }
  function cut(s, n) { return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s; }

  /** One glass per area, filled to its score. */
  function glass(a) {
    var lv = level(a.score);
    return el("li", { class: "sh-glass sh-glass--" + lv }, [
      el("div", { class: "sh-glass__jar", "aria-hidden": "true" }, [
        el("div", { class: "sh-glass__water", style: "height:" + Math.max(4, Math.min(100, a.score)) + "%" }, [
          svg("sh-glass__wave", "0 0 200 12", '<path d="M0 6q12.500-7 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0V12H0z"/>'),
        ]),
        el("span", { class: "sh-glass__num", text: String(a.score) }),
      ]),
      el("strong", { text: a.name }),
      el("span", { class: "sh-sr", text: a.score + " out of 100." }),
      el("span", { class: "sh-glass__say", text: problems(a).length ? problems(a)[0].say : FINE[a.id] }),
    ]);
  }

  function robot(b) {
    var art = '<path class="d" d="M8 92V22a30 30 0 0 1 60 0v70z"/>' + (b.allowed ? '<path class="l" d="M14 92V24a24 24 0 0 1 48 0v68z"/>' : '<path class="s" d="M38 0v92M8 50h60"/>') +
      '<g class="r"><path d="M38 34v-8"/><circle cx="38" cy="23.500" r="3"/><rect x="22" y="34" width="32" height="24" rx="8"/><rect x="26" y="62" width="24" height="18" rx="6"/><path d="M26 68l-7 6M50 68l7 6M32 80v9M44 80v9"/></g>' +
      '<g class="e"><circle cx="31.500" cy="45" r="2.600"/><circle cx="44.500" cy="45" r="2.600"/>' + (b.allowed ? '<path d="M33 51.500q5 4 10 0"/>' : '<path d="M33 53q5-3.500 10 0"/>') + "</g>";
    return el("li", { class: "sh-bot" + (b.allowed ? "" : " is-out") }, [svg("sh-bot__art", "0 -9 76 102", art), el("strong", { text: b.name }), el("span", { text: b.allowed ? "Welcome" : "Asked to stay out" })]);
  }
  function crew(list) { return el("ul", { class: "sh-bots" }, list.map(robot)); }
  function kind(r, k) { return r.bots.filter(function (b) { return b.kind === k; }); }
  function section(title, lead, kids) { return el("section", { class: "sh-sec" }, [el("h2", { text: title }), lead ? el("p", { class: "sh-lead", text: lead }) : null].concat(kids)); }

  function botSection(r, simple) {
    var s = kind(r, "search"), inside = s.filter(function (b) { return b.allowed; }).length;
    var lead = inside === s.length ? "People ask Google, ChatGPT and Siri for businesses like yours. All " + s.length + " of these robots are welcome to read the site and send people to it."
      : inside + " of " + s.length + " of the robots that help people find a business are allowed to read the site.";
    return section("Can the robots read it?", lead, [
      crew(s),
      simple ? null : el("h3", { text: "Robots that train AI" }),
      simple ? null : el("p", { class: "sh-lead", text: "These collect pages to teach AI models. Letting them in is the owner's choice, so it never changes the score." }),
      simple ? null : crew(kind(r, "training")),
    ]);
  }

  function seesSection(r) {
    var s = r.sees;
    return section("What Google and robots see", "", [el("div", { class: "sh-two" }, [
      el("figure", { class: "sh-google" }, [
        el("figcaption", { text: "About how it looks in Google" }),
        el("div", {}, [el("small", { text: host(r.finalUrl) }), el("b", { text: s.title ? cut(s.title, 62) : "No title" }), el("p", { text: s.description ? cut(s.description, 158) : "No description. Google will pick its own words." })]),
      ]),
      el("div", { class: "sh-words" }, [el("strong", { text: s.words.toLocaleString("en-US") }), el("p", { text: "words on the home page that a robot can read without running any code." }), s.headline ? el("p", { class: "sh-soft", text: "The main headline it reads: “" + cut(s.headline, 120) + "”" }) : null]),
    ])]);
  }

  function checkRow(c) {
    return el("li", { class: "sh-check" }, [icon(c.status), el("div", {}, [
      el("strong", { text: c.label }), el("span", { class: "sh-sr", text: " " + SAID[c.status] + "." }), el("p", { text: c.say }),
      c.fix ? el("details", {}, [el("summary", { text: "How we'd fix it" }), el("p", { text: c.fix })]) : null,
    ])]);
  }
  function areaBlock(a) {
    var list = a.checks.slice().sort(function (x, y) { return RANK[x.status] - RANK[y.status]; });
    return el("section", { class: "sh-area" }, [
      el("header", {}, [el("h3", { text: a.name }), el("span", { class: "sh-area__n sh-t--" + level(a.score), text: String(a.score) })]),
      el("div", { class: "sh-bar", "aria-hidden": "true" }, [el("i", { class: "sh-b--" + level(a.score), style: "width:" + a.score + "%" })]),
      el("ul", {}, list.map(checkRow)),
    ]);
  }

  function visitorSection(v) {
    var groups = [["booked", "Took the next step"], ["later", "Saved it for later"], ["left", "Left"]];
    var total = groups.reduce(function (a, g) { return a + (v[g[0]] || 0); }, 0);
    var people = [];
    groups.forEach(function (g) { for (var i = 0; i < (v[g[0]] || 0); i++) people.push(svg("sh-person sh-person--" + g[0], "0 0 40 70", '<circle cx="20" cy="13" r="10"/><path d="M4 66V42a16 16 0 0 1 32 0v24z"/>')); });
    return section("AI customers tried it", "We sent " + total + " AI customers through the site on " + day(v.ran) + ", each with their own job to get done. They show what confuses people. They can't predict how many will buy.", [
      el("div", { class: "sh-people", role: "img", "aria-label": groups.map(function (g) { return (v[g[0]] || 0) + " " + g[1].toLowerCase(); }).join(", ") }, people),
      el("ul", { class: "sh-key" }, groups.map(function (g) { return el("li", { class: "sh-key--" + g[0] }, [el("strong", { text: String(v[g[0]] || 0) }), " " + g[1]]); })),
      (v.stuck || []).length ? el("h3", { text: "What held them back that day" }) : null,
      (v.stuck || []).length ? el("ul", { class: "sh-stuck" }, v.stuck.map(function (s) { return el("li", { text: s }); })) : null,
    ]);
  }

  function history(list) {
    if (!list || list.length < 2) return null;
    var a = list[list.length - 2].score, b = list[list.length - 1].score, d = b - a;
    return el("p", { class: "sh-soft", text: d === 0 ? "Same score as the last check." : (d > 0 ? "Up " : "Down ") + Math.abs(d) + (Math.abs(d) === 1 ? " point" : " points") + " since the last check." });
  }

  function fixList(r, simple) {
    var f = r.fixes || [];
    if (!f.length) return section(simple ? "What could be better" : "What to fix first", "Nothing stands out. We'll keep an eye on it.", []);
    return section(simple ? "What could be better" : "What to fix first", simple ? "" : "In the order that helps the score most.", [
      el("ol", { class: "sh-fixes" }, f.map(function (c) { return el("li", {}, [icon(c.status), el("div", {}, [el("strong", { text: c.label }), el("p", { text: c.say }), c.fix ? el("p", { class: "sh-soft", text: c.fix }) : null])]); })),
    ]);
  }

  var SPEED = { google: "Speed and accessibility come from Google's own phone test.", lab: "Speed and accessibility come from Google's Lighthouse phone test, run by us. Visitor tracking was off during it, so real speed can be a little slower.", basic: "Speed is a quick check of size and answer time, not a full phone test." };

  function draw(root, r, o) {
    o = o || {};
    var simple = o.mode === "simple", name = o.name || host(r.url);
    root.classList.add("sh"); root.classList.toggle("sh--simple", simple);
    var when = "Checked " + day(r.checkedAt);
    if (r.down) {
      root.replaceChildren(el("header", { class: "sh-hero" }, [el("div", { class: "sh-hero__say" }, [el("h1", { text: name }), el("p", { class: "sh-verdict sh-t--poor", text: "We couldn't open this site" }), el("p", { class: "sh-lead", text: r.say }), el("p", { class: "sh-soft", text: host(r.url) + " · " + when })])]));
      return;
    }
    var lv = level(r.score);
    var ok = 0, all = 0;
    r.areas.forEach(function (a) { a.checks.forEach(function (c) { if (c.status !== "info") { all++; if (c.status === "pass") ok++; } }); });
    var out = [
      el("header", { class: "sh-hero" }, [
        el("div", { class: "sh-hero__say" }, [
          el("h1", { text: simple ? "Your website's health" : name }),
          el("p", { class: "sh-score sh-t--" + lv }, [String(r.score), el("small", { text: " out of 100" })]),
          el("p", { class: "sh-verdict", text: VERDICT[lv] }),
          el("p", { class: "sh-lead", text: ok + " of " + all + " checks look good." }),
          history(o.history),
          el("p", { class: "sh-soft", text: host(r.finalUrl) + " · " + when }),
        ]),
        el("ul", { class: "sh-glasses" }, r.areas.map(glass)),
      ]),
      fixList(r, simple),
      simple && o.ask ? el("p", { class: "sh-ask" }, [el("a", { class: "mf-btn", href: o.ask, text: "Ask us about this" })]) : null,
      botSection(r, simple),
      simple ? null : seesSection(r),
      !simple && r.visitors ? visitorSection(r.visitors) : null,
      simple ? null : section("Every check", "", [el("div", { class: "sh-areas" }, r.areas.map(areaBlock))]),
      el("footer", { class: "sh-foot" }, [el("p", { text: "We look at the home page and the links on it. " + (SPEED[r.speedFrom] || "") + " A good score means fewer things are in the way. It doesn't promise a place on Google." })]),
    ];
    root.replaceChildren.apply(root, out.filter(Boolean));
  }

  /** A small score for lists: a little glass and the number. */
  function badge(r) {
    if (!r) return el("span", { class: "sh-mini sh-mini--none", text: "Not checked" });
    if (r.down) return el("span", { class: "sh-mini sh-t--poor", text: "Didn't open" });
    return el("span", { class: "sh-mini sh-t--" + level(r.score) }, [el("span", { class: "sh-mini__jar", "aria-hidden": "true" }, [el("i", { class: "sh-b--" + level(r.score), style: "height:" + r.score + "%" })]), String(r.score), el("span", { class: "sh-sr", text: " out of 100" })]);
  }
  return { draw: draw, badge: badge, level: level, verdict: function (n) { return VERDICT[level(n)]; }, day: day };
})();
