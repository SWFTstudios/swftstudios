/**
 * Admin > Site health: every website's score, worst first. admin.js passes in its helpers.
 * The report itself is /portal/health.html. See docs/SITE_HEALTH.md
 */
window.SWFTHealthAdmin = (function () {
  var P = window.SWFTPortal, URL_ = "/api/admin/health";
  function post(body) { return P.api(URL_, { method: "POST", body: JSON.stringify(body) }).then(function (x) { return x.res.ok && x.data.ok ? x.data : { error: (x.data && x.data.error) || "That didn't work. Please try again." }; }, function () { return { error: "That didn't work. Check your connection." }; }); }

  function mount(root, H) {
    var el = H.el, card = H.card, notice = H.notice, button = H.button, sites = [], busy = {}, errors = {}, running = false, info = {};
    root.replaceChildren(card("Site health", [el("p", { class: "admin-muted", text: "Loading…" })]));

    function open(s) { return "/portal/health.html?site=" + encodeURIComponent(s.id); }
    function check(s) {
      busy[s.id] = true; delete errors[s.id]; draw();
      return post({ action: "check", id: s.id }).then(function (d) {
        busy[s.id] = false;
        if (d.error) errors[s.id] = d.error;
        else s.report = { score: d.report.score, down: !!d.report.down, checkedAt: d.report.checkedAt, top: d.report.down ? d.report.say : ((d.report.fixes || [])[0] || {}).say || "" };
        draw();
      });
    }
    function checkAll() {
      var queue = sites.slice(), next = function () { var s = queue.shift(); return s ? check(s).then(next) : null; };
      running = true; draw();
      return Promise.all([next(), next(), next()]).then(function () { running = false; draw(); });
    }
    function share(s) {
      if (!s.shared && !confirm("Show " + s.name + "'s client their website health? It appears on their dashboard right away.")) return;
      return post({ action: "share", id: s.id, on: !s.shared }).then(function (d) { if (d.error) alert(d.error); else { s.shared = d.shared; draw(); } });
    }
    function row(s) {
      var r = s.report, why = errors[s.id] || (busy[s.id] ? "Checking…" : r ? r.top || "Nothing stands out." : "");
      return el("li", { class: "admin-health" }, [
        SWFTHealth.badge(r),
        el("div", { class: "admin-health__what" }, [
          el("strong", { text: s.name }),
          el("small", { class: "admin-muted", text: why }),
          r ? el("small", { class: "admin-muted", text: "Checked " + H.date(r.checkedAt) }) : null,
        ]),
        el("div", { class: "admin-health__do" }, [
          r ? el("a", { class: "admin-row-btn", href: open(s), text: "Open report", "aria-label": "Open report for " + s.name }) : null,
          el("button", Object.assign({ class: "admin-row-btn", type: "button", text: busy[s.id] ? "Checking…" : "Check now", "aria-label": "Check " + s.name + " now", onclick: function () { check(s); } }, busy[s.id] ? { disabled: "disabled" } : {})),
          s.hasClient && info.saves ? button(s.shared ? "Hide from client" : "Show to client", function () { return share(s); }) : null,
          s.hasClient ? el("span", { class: "admin-tag", text: s.shared ? "Client can see it" : "Hidden from client" }) : null,
        ]),
      ]);
    }
    function draw() {
      var list = sites.slice().sort(function (a, b) { return (a.report ? a.report.score : 101) - (b.report ? b.report.score : 101); });
      var any = el("input", { type: "text", placeholder: "example.com", "aria-label": "Website address", required: "required", inputmode: "url", autocapitalize: "off", maxlength: "300" });
      var old = root.querySelector("form input"); if (old) any.value = old.value;
      root.replaceChildren(
        card("Site health", [
          el("div", { class: "admin-health__top" }, [el("p", { class: "admin-muted", text: "Speed, Google, AI robots, security and ease of use for each website. Lowest score first." }), running ? el("span", { class: "admin-muted", role: "status", text: "Checking them all…" }) : button("Check all", checkAll, true)]),
          info.saves ? null : notice("This is a preview, so results aren't saved. They disappear when you leave this page."),
          info.googleSpeed ? null : notice("Speed is a quick check for now. Add the free PAGESPEED_API_KEY to get Google's full phone test (docs/SITE_HEALTH.md)."),
          el("ul", { class: "admin-healths" }, list.map(row)),
        ]),
        card("Check any website", [
          el("p", { class: "admin-muted", text: "Good for a sales call. Type a prospect's address and present the report. It isn't saved." }),
          el("form", { class: "admin-inline-form", onsubmit: function (e) { e.preventDefault(); location.href = "/portal/health.html?url=" + encodeURIComponent(any.value.trim()); } }, [any, el("button", { class: "mf-btn mf-btn--sm", type: "submit", text: "Check it" })]),
        ])
      );
    }
    P.api(URL_).then(function (x) {
      if (!x.res.ok || !x.data.ok) { root.replaceChildren(card("Site health", [notice((x.data && x.data.error) || "Site health didn't load.")])); return; }
      sites = x.data.sites; info = x.data; draw();
    });
  }
  return { mount: mount };
})();
