/**
 * The client portal (portal/dashboard.html): Home, Website, Files, Help and Updates.
 * How it works: docs/CLIENT_PORTAL.md. All text from the server goes through textContent.
 * Nothing shows a number, a status or a card the client doesn't really have.
 */
(function () {
  var P = window.SWFTPortal, $ = P.qs;
  var VIEWS = ["home", "website", "files", "help", "updates"];
  var OLD = { notifications: "updates", question: "help", overview: "home" }; // addresses in emails already sent
  var previewMode = false, unread = 0, help = null;

  function all(sel) { return [].slice.call(document.querySelectorAll(sel)); }
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(cls, text, fn) { var b = h("button", cls, text); b.type = "button"; b.onclick = fn; return b; }
  function link(cls, text, href, out) { var a = h("a", cls, text); a.href = href; if (out) { a.target = "_blank"; a.rel = "noopener"; } return a; }
  function show(id, on) { $(id).hidden = !on; }
  function get(path) { return P.api(path).catch(function () { return { res: {}, data: {} }; }); }
  function day(s) {
    if (!s) return "";
    // A bare YYYY-MM-DD is a calendar day: build it in local time, or it shows a day early in the US.
    var ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    var d = ymd ? new Date(+ymd[1], +ymd[2] - 1, +ymd[3]) : new Date(/T|Z/.test(s) ? s : String(s).replace(" ", "T") + "Z");
    return isNaN(d) ? "" : d.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  // ---------- Views ----------
  function go(name, focus) {
    if (VIEWS.indexOf(name) < 0) name = OLD[name] || "home";
    document.body.setAttribute("data-view", name);
    VIEWS.forEach(function (v) { show("#view-" + v, v === name); });
    all(".pa-tab, #bell").forEach(function (a) { if (a.getAttribute("data-go") === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    if ("#" + name !== location.hash && !(name === "home" && !location.hash)) history.pushState(null, "", "#" + name);
    if (focus) { scrollTo(0, 0); $("#view").focus({ preventScroll: true }); }
    if (name === "home") spark();
    drawShot(name);
    if (name === "updates") seen();
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-go]");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    go(a.getAttribute("data-go"), true);
  });
  // Back and Forward, and links typed or opened with a # address
  addEventListener("popstate", function () { if ($("#sheet").open) $("#sheet").close(); go(location.hash.slice(1), true); });

  // ---------- Pop-up sheet ----------
  function sheet(title, nodes) {
    $("#sheet-title").textContent = title;
    $("#sheet-body").replaceChildren.apply($("#sheet-body"), nodes);
    if (!$("#sheet").open) $("#sheet").showModal();
    $("#sheet-title").focus();
  }
  $("#sheet-close").onclick = function () { $("#sheet").close(); };
  $("#sheet").addEventListener("click", function (e) { if (e.target === $("#sheet")) $("#sheet").close(); });

  // ---------- Save it to a phone or computer ----------
  var ua = navigator.userAgent, installEvent = null;
  var installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  var device = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "iphone" : /android/i.test(ua) ? "android" : "computer";
  var HOW = {
    iphone: ["iPhone", ["Open this page in Safari.", "Tap the Share button, a square with an arrow. On newer iPhones, tap the three dots first.", "Tap Add to Home Screen, then Add."]],
    android: ["Android", ["Open this page in Chrome.", "Tap the three dots at the top.", "Tap Add to Home screen, then Install."]],
    computer: ["Computer", ["Open this page in Chrome, Edge or Safari.", "Chrome or Edge: click the install icon at the end of the address bar. Safari on a Mac: click File, then Add to Dock.", "Open it from your desktop, like any program."]]
  };
  function drawSave() {
    all("[data-save]").forEach(function (b) { b.hidden = installed; });
    if (device === "computer") $("#save-card strong").textContent = "Save this to your computer";
  }
  function saveSheet(which) {
    which = which || device;
    var seg = h("div", "pa-seg"), ol = h("ol", "pa-how"), nodes = [seg];
    seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Your device");
    Object.keys(HOW).forEach(function (k) { var b = btn("", HOW[k][0], function () { saveSheet(k); }); b.setAttribute("aria-pressed", String(k === which)); seg.append(b); });
    if (installEvent && which === device) {
      nodes.push(h("p", "pa-soft", "One press and it's done."), btn("pa-btn", device === "computer" ? "Save to My Computer" : "Save to My Phone", function () {
        var ev = installEvent; installEvent = null; // the browser lets us ask once
        ev.prompt();
        ev.userChoice.then(function () { $("#sheet").close(); });
      }));
    } else {
      HOW[which][1].forEach(function (s) { ol.append(h("li", null, s)); });
      nodes.push(ol, h("p", "pa-small", "You may need to sign in once more the first time you open it."));
    }
    sheet("Save it to your " + (which === "computer" ? "computer" : "phone"), nodes);
  }
  addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); installEvent = e; });
  addEventListener("appinstalled", function () { installed = true; installEvent = null; drawSave(); });
  all("[data-save]").forEach(function (b) { b.onclick = function () { saveSheet(); }; });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("/sw.js").catch(function () { /* the portal works without it */ });
  drawSave();

  // ---------- Account: bigger words, appearance, sign out ----------
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode: this visit only */ } }
  function setMode(m, fromServer) {
    if (["system", "light", "dark"].indexOf(m) < 0) return;
    document.documentElement.setAttribute("data-mode", m);
    store("swft-mode", m);
    var light = m === "light" || (m === "system" && matchMedia("(prefers-color-scheme: light)").matches);
    $('meta[name="theme-color"]').content = light ? "#f6f6f3" : "#010101";
    if (!fromServer && !previewMode) P.api("/api/portal/prefs", { method: "POST", body: JSON.stringify({ mode: m }) }).catch(function () { /* this browser keeps it */ });
  }
  function accountSheet(email) {
    var root = document.documentElement;
    var big = h("label", "pa-check"), box = h("input", "portal-switch"), t = h("span");
    box.type = "checkbox"; box.setAttribute("role", "switch"); box.id = "big-words"; box.checked = root.classList.contains("pa-big");
    box.onchange = function () { root.classList.toggle("pa-big", box.checked); store("swft-big", box.checked ? "1" : "0"); };
    t.append(h("strong", null, "Bigger words")); big.append(t, box);
    var modes = h("div", "pa-seg");
    modes.setAttribute("role", "group"); modes.setAttribute("aria-label", "Appearance");
    [["dark", "Dark"], ["light", "Light"], ["system", "Match my device"]].forEach(function (m) {
      var b = btn("", m[1], function () { setMode(m[0]); all("#sheet .pa-seg button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); });
      b.setAttribute("aria-pressed", String(root.getAttribute("data-mode") === m[0]));
      modes.append(b);
    });
    var list = h("ul", "pa-list pa-links");
    function row(node) { var li = h("li"); li.append(node); list.append(li); }
    if (!installed) row(btn("", "Save this to your phone or computer", function () { saveSheet(); }));
    row(link("", "Email preferences", "/account.html"));
    row(link("", "Go to swftstudios.com", "/"));
    if (previewMode) row(link("", "Back to Admin", "/admin/#clients"));
    else row(btn("", "Sign out", function () {
      P.api("/api/portal/logout", { method: "POST", body: "{}" }).catch(function () {}).then(function () { location.href = "/portal/login.html"; });
    }));
    sheet("Your account", [h("p", "pa-soft pa-email", email), big, modes, list]);
  }

  // ---------- Website: live picture, Edit, Visit, photos ----------
  var site = null, editorOpen = null, drawShot = function () {};
  function drawSite() {
    var on = !!site;
    show("#home-site", on); show("#editor-card", on); show("#no-site", !on);
    if (!on) return;
    $("#editor-host").textContent = site.host;
    show("#editor-hint", !!editorOpen);
    all("[data-site-actions]").forEach(function (row) {
      var nodes = [];
      if (editorOpen) { var b = btn("pa-btn", "Edit My Website", function () { editorOpen(b); }); b.setAttribute("data-edit", ""); nodes.push(b); }
      nodes.push(link("pa-btn" + (editorOpen ? " pa-btn--line" : ""), "Visit", site.url, true));
      var msg = h("p", "portal-msg portal-msg--error"); msg.hidden = true; msg.setAttribute("role", "alert");
      row.replaceChildren.apply(row, nodes.concat(msg));
    });
    if (!editorOpen) all("[data-shot]").forEach(function (box) {
      box.hidden = !site.thumb;
      if (!site.thumb) return;
      var img = h("img"); img.src = site.thumb; img.alt = ""; box.replaceChildren(img);
    });
  }
  function setSite(s) { if (!s || !s.url) return; site = Object.assign(site || {}, s, { host: s.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") }); drawSite(); }

  function loadEditor(projectId) {
    var path = "/api/portal/site-editor", who = projectId ? "project=" + encodeURIComponent(projectId) : "";
    function ticket(view) {
      return P.api(path + "?" + who + (view ? "&view=1" : ""), { method: "POST", body: "{}" }).catch(function () { return { data: {} }; });
    }
    return get(path + "?" + who).then(function (r) {
      if (!r.res.ok || !r.data.site) return;
      editorOpen = function (b) {
        var msg = b.parentNode.querySelector(".portal-msg");
        b.disabled = true; b.textContent = "Opening\u2026"; msg.hidden = true;
        ticket().then(function (x) {
          if (x.data.url) { location.href = x.data.url; return; }
          b.disabled = false; b.textContent = "Edit My Website";
          P.showMsg(msg, x.data.error || "Couldn't open the editor. Please try again.", "error");
        });
      };
      setSite({ url: "https://" + r.data.site.host });
      // The real site, drawn at desktop size and scaled to fit. Its link only lasts two minutes, so each view
      // asks for its own the first time it's on screen.
      drawShot = function (name) {
        var box = $("#view-" + name + " [data-shot]");
        if (!box || box.firstChild) return;
        var f = h("iframe");
        f.title = "Your website"; f.tabIndex = -1; f.setAttribute("aria-hidden", "true");
        f.setAttribute("sandbox", "allow-scripts allow-same-origin");
        f.onload = function () { if (f.src) f.classList.add("is-ready"); };
        box.append(f);
        ticket(true).then(function (x) { if (x.data.url) f.src = x.data.url; else { box.replaceChildren(); box.hidden = true; } });
      };
      function showSite() {
        all("[data-shot]").forEach(function (box) { box.hidden = false; box.replaceChildren(); });
        drawShot(document.body.getAttribute("data-view"));
      }
      all("[data-shot]").forEach(function (box) {
        new ResizeObserver(function () { if (box.clientWidth) box.style.setProperty("--fit", box.clientWidth / 1280); }).observe(box);
      });
      showSite();
      loadPhotos(path + "?" + who + "&photos=1");
      // Coming back with the browser's Back button restores the page as it was left.
      addEventListener("pageshow", function (e) { if (e.persisted) { drawSite(); showSite(); } });
    });
  }
  function loadPhotos(path) {
    return get(path).then(function (r) {
      var photos = (r.res.ok && r.data.photos) || [], FEW = 8, open = false, more = $("#photos-all");
      if (!photos.length) return;
      function grid(items) {
        var ul = h("ul", "portal-photos");
        items.forEach(function (p) {
          var li = h("li"), a = link("", null, p.src, true), img = h("img");
          a.title = p.name; img.src = p.src; img.alt = ""; img.loading = "lazy";
          a.append(img, h("span", null, p.name)); li.append(a); ul.append(li);
        });
        return ul;
      }
      function draw() {
        var box = $("#photos-list");
        box.replaceChildren();
        if (!open) box.append(grid(photos.slice(0, FEW)));
        else photos.map(function (p) { return p.group; }).filter(function (g, i, a) { return a.indexOf(g) === i; }).forEach(function (g) {
          box.append(h("h3", "portal-photos__group", g), grid(photos.filter(function (p) { return p.group === g; })));
        });
        more.textContent = open ? "Show Fewer" : "Show All " + photos.length;
        more.setAttribute("aria-expanded", String(open));
      }
      more.hidden = photos.length <= FEW;
      more.onclick = function () { open = !open; draw(); };
      show("#site-photos", true);
      draw();
    });
  }

  // ---------- Change requests (functions/api/portal/requests.js) ----------
  function loadRequests(projectId) {
    return get("/api/portal/requests" + (projectId ? "?project=" + encodeURIComponent(projectId) : "")).then(function (r) {
      if (!r.res.ok || !r.data.link) return;
      ["#request-link", "#kind-change"].forEach(function (id) { $(id).href = r.data.link; show(id, true); });
      setSite(r.data.site);
      var rows = r.data.requests || [];
      show("#requests-card", rows.length > 0);
      $("#requests").replaceChildren.apply($("#requests"), rows.map(function (q) {
        var li = h("li", "pa-req"), t = h("span");
        t.append(h("strong", null, q.text), h("small", null, day(q.createdAt)));
        li.append(t, h("span", "pa-chip" + (q.status === "sent" || q.status === "published" ? " is-done" : ""), q.label));
        return li;
      }));
    });
  }

  // ---------- Project: progress, steps, schedule, billing ----------
  var cal = null, filesMounted = false, openSteps = {};
  function badge(status, billing) {
    var b = $("#status-badge"), BILL = { past_due: "Past due", canceled: "Canceled" };
    var text = BILL[status] || (billing === "none" ? "" : billing === "subscription" ? "Active subscription" : status === "paid" || status === "active" ? "Payment received" : "");
    b.hidden = !BILL[status]; b.textContent = BILL[status] || "";
    show("#billing-row", !!text);
    $("#billing-status").textContent = text;
  }
  function drawProject(view) {
    if (!view) return;
    var ms = view.milestones || [], p = view.progress || {}, LIVE = /launch|go[- ]?live/i;
    $("#tier-name").textContent = view.project.name;
    badge(view.project.status, view.project.billing);

    var launch = ms.filter(function (m) { return LIVE.test(m.title); }).pop(), state = $("#site-state");
    state.textContent = !launch ? "Your website" : launch.status === "done" ? "Your website is live" : "Your website is being built";
    state.classList.toggle("is-live", !!launch && launch.status === "done");

    show("#progress-card", ms.length > 0); show("#schedule-card", ms.length > 0);
    if (ms.length) {
      var bar = h("div", "pa-meter"), fill = h("i");
      fill.style.width = p.percent + "%"; bar.append(fill);
      bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-label", "Project progress");
      bar.setAttribute("aria-valuenow", p.percent); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", "100");
      $("#progress-bar").replaceChildren(bar, h("p", "pa-soft", p.done + " of " + p.total + " steps done"), h("p", "pa-now", p.current ? "Now: " + p.current : "All done. Nice work!"));
      $("#timeline").replaceChildren.apply($("#timeline"), ms.map(function (m) {
        var li = h("li", "is-" + m.status), d = h("details"), s = h("summary"), t = h("span");
        var when = m.status === "done" ? "Done" + (m.completedAt ? " " + day(m.completedAt) : "") : (m.status === "in_progress" ? "In progress" : "Up next") + (m.dueDate ? ", planned for " + day(m.dueDate) : "");
        t.append(h("strong", null, m.title), h("small", null, when));
        s.append(h("i", "pa-tick"), t); s.firstChild.setAttribute("aria-hidden", "true");
        d.append(s, h("p", "pa-soft", m.detail || "Nothing more to add on this one yet."));
        d.open = !!openSteps[m.id]; d.ontoggle = function () { openSteps[m.id] = d.open; };
        li.append(d);
        return li;
      }));
      var sum = SWFTCalendar.summary(ms);
      $("#schedule-eta").textContent = sum.eta; $("#schedule-sub").textContent = sum.sub;
      if (cal) cal.update(ms); else cal = SWFTCalendar.mount($("#schedule-cal"), { milestones: ms });
    } else {
      $("#progress-bar").replaceChildren();
    }
    show("#no-files", false); show("#files-card", true);
    // Files mount once: a background refresh must not reset an upload in progress.
    if (filesMounted) return;
    filesMounted = true;
    SWFTFiles.mount($("#files-box"), previewMode ? { base: "/api/admin/files", project: view.project.id, admin: true, readOnly: true } : { base: "/api/portal/files" });
  }

  // ---------- Visitors: only when there are real ones ----------
  var daily = [];
  function drawMetrics(m) {
    if (!m || !m.ok || m.empty) return;
    show("#metrics-card", true);
    $("#visitors").textContent = Number(m.visitors).toLocaleString();
    $("#visitors-say").textContent = (m.visitors === 1 ? "visitor" : "visitors") + " to your website in the last 30 days, and " + Number(m.pageviews).toLocaleString() + (m.pageviews === 1 ? " page opened." : " pages opened.");
    daily = (m.daily || []).map(function (d) { return d.visitors; });
    show("#pages-box", (m.topPages || []).length > 0);
    $("#pages").replaceChildren.apply($("#pages"), (m.topPages || []).map(function (p) {
      var li = h("li"); li.append(h("span", null, p.path === "/" ? "Home page" : p.path), h("strong", null, Number(p.pageviews).toLocaleString())); return li;
    }));
    spark();
  }
  function spark() {
    var s = $("#spark"), w = s.clientWidth, ht = s.clientHeight, top = Math.max.apply(null, daily.concat(1));
    s.style.display = daily.length > 1 ? "" : "none";
    if (!w || daily.length < 2) return;
    var pts = daily.map(function (d, i) { return [(4 + i * (w - 12) / (daily.length - 1)).toFixed(1), (ht - 4 - (ht - 14) * d / top).toFixed(1)]; });
    var line = "M" + pts.map(function (p) { return p.join(" "); }).join("L"), end = pts[pts.length - 1];
    s.innerHTML = '<path class="a" d="' + line + "L" + end[0] + " " + ht + "L4 " + ht + 'Z"/><path class="l" d="' + line + '"/><circle cx="' + end[0] + '" cy="' + end[1] + '" r="6"/>';
  }
  new ResizeObserver(spark).observe($("#view-home"));

  // ---------- Updates ----------
  function stamp(s) {
    var d = new Date(String(s).replace(" ", "T") + "Z");
    return isNaN(d) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) + ", " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  function setUnread(n) {
    unread = n;
    show("#unread-badge", n > 0);
    $("#unread-badge").textContent = n > 9 ? "9+" : String(n);
    $("#bell").setAttribute("aria-label", "Updates from SWFT" + (n ? ", " + n + " new" : ""));
    show("#new-updates", n > 0);
    $("#new-updates").textContent = n === 1 ? "1 new update from SWFT" : n + " new updates from SWFT";
  }
  function drawNotes(items, n) {
    $("#notes").replaceChildren.apply($("#notes"), items.length ? items.map(function (u) {
      var li = h("li", "portal-note" + (u.unread ? " is-unread" : "")), top = h("div", "portal-note__top");
      top.append(h("small", "portal-muted", stamp(u.createdAt)));
      if (u.unread) top.append(h("span", "portal-note__new", "New"));
      li.append(top, h("p", null, u.body));
      return li;
    }) : [h("li", "portal-muted portal-notes__empty", "No updates yet. When we post one about your project it shows up here.")]);
    setUnread(n);
  }
  function seen() {
    if (!unread || previewMode) return;
    P.api("/api/portal/notifications", { method: "POST", body: JSON.stringify({ action: "seen" }) }).then(function (r) { if (r.res.ok) setUnread(0); }).catch(function () {});
  }
  function loadNotes() {
    return get("/api/portal/notifications").then(function (r) {
      if (!r.res.ok || !r.data.ok) { $("#notes").replaceChildren(h("li", "portal-muted", r.data.error || "Could not load updates.")); return; }
      drawNotes(r.data.items, r.data.unread);
      var e = r.data.email, sw = $("#email-updates");
      if (e) {
        show("#notify-email", true);
        sw.checked = e.on; $("#prefs-link").href = e.prefsUrl;
        sw.onchange = function () {
          sw.disabled = true;
          P.api("/api/portal/notifications", { method: "POST", body: JSON.stringify({ action: "email", on: sw.checked }) })
            .catch(function () { return { res: {}, data: {} }; })
            .then(function (x) { sw.disabled = false; if (!x.res.ok || !x.data.ok) sw.checked = !sw.checked; });
        };
      }
      if (document.body.getAttribute("data-view") === "updates") seen();
    });
  }

  // ---------- Ask a question (functions/api/portal/question.js) ----------
  function ask(text) {
    go("help");
    var box = $("#question-text");
    if (text && !box.value.trim()) box.value = text;
    $("#question-card").scrollIntoView({ block: "center", behavior: "instant" });
    box.focus({ preventScroll: true });
    box.setSelectionRange(box.value.length, box.value.length);
  }
  function showQuestions(email) {
    ["#question-card", "#kind-broken", "#kind-ask"].forEach(function (id) { show(id, true); });
    all("[data-ask]").forEach(function (b) { b.onclick = function () { ask(b.getAttribute("data-ask")); }; });
    $("#question-email").textContent = email;
    var box = $("#question-text"), b = $("#question-btn"), msg = $("#question-msg");
    $("#question-form").onsubmit = function (e) {
      e.preventDefault();
      if (previewMode) { P.showMsg(msg, "This is a preview, so nothing was sent.", "info"); return; }
      if (!box.value.trim()) { P.showMsg(msg, "Write your message first.", "error"); box.focus(); return; }
      b.disabled = true; b.textContent = "Sending\u2026"; msg.hidden = true;
      P.api("/api/portal/question", { method: "POST", body: JSON.stringify({ question: box.value }) })
        .catch(function () { return { res: {}, data: {} }; })
        .then(function (r) {
          b.disabled = false; b.textContent = "Send";
          if (r.res.ok && r.data.ok) { box.value = ""; P.showMsg(msg, "Sent. We'll reply to " + email + ".", "ok"); }
          else P.showMsg(msg, r.data.error || "That didn't send. Please try again, or email hello@swftstudios.com.", "error");
        });
    };
  }

  // ---------- Start ----------
  function start(email, subtitle) {
    var hr = new Date().getHours();
    $("#hello").textContent = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    $("#welcome").textContent = subtitle || "";
    $("#account-letter").textContent = email.charAt(0).toUpperCase();
    $("#account-btn").onclick = function () { accountSheet(email); };
    help = SWFTHelp.mount({ root: $("#help-guide"), go: go, ask: ask, preview: previewMode });
    go(location.hash.slice(1));
  }

  // Owner preview: /portal/dashboard.html?preview=<projectId>
  function preview(id) {
    previewMode = true;
    return get("/api/admin/project?id=" + encodeURIComponent(id) + "&metrics=1").then(function (r) {
      if (!r.res.ok || !r.data.ok) { $("#hello").textContent = r.data.error || "Could not load that project."; return; }
      var v = r.data.view, banner = $("#preview-banner");
      banner.hidden = false;
      banner.replaceChildren("Preview: this is what " + v.client.email + " sees. ", link("", "Back to Projects", "/admin/#clients"));
      showQuestions(v.client.email);
      drawProject(v);
      drawNotes((v.updates || []).map(function (u) { return { body: u.body, createdAt: u.createdAt }; }), 0);
      drawMetrics(r.data.metrics);
      start(v.client.email, v.project.name);
      loadRequests(v.project.id); loadEditor(v.project.id);
    });
  }

  function noProject(email) {
    $("#tier-name").textContent = "No project yet";
    $("#project-meta").textContent = "Your project shows up here as soon as you book. Not sure where to start? Book a free strategy call or browse what we do.";
    show("#project-meta", true); show("#project-actions", true); show("#no-site", true);
    $("#project-actions").append(link("pa-btn", "Book a Free Call", "https://cal.com/swftstudios/swft-meeting", true), link("pa-btn pa-btn--line", "See Services", "/services.html"));
    drawNotes([], 0);
    start(email, "");
  }

  P.requireAuth().then(function (data) {
    if (!data) return;
    var previewId = P.params().get("preview"), edit = P.params().get("edit");
    // From the client's own site, /edit: go straight on to the editor. replace() keeps this page out of the Back button's way.
    var first = !edit ? Promise.resolve(false) : P.api("/api/portal/site-editor?host=" + encodeURIComponent(edit), { method: "POST", body: "{}" })
      .then(function (r) { if (r.data.url) location.replace(r.data.url); return !!r.data.url; }, function () { return false; });
    if (edit) $("#hello").textContent = "Opening your website\u2026";
    return first.then(function (left) {
      if (left) return;
      if (data.user.isAdmin) { if (previewId) return preview(previewId); location.replace("/admin/"); return; }
      if (data.user.mode) setMode(data.user.mode, true);
      if (!data.project) { noProject(data.user.email); return; }
      $("#tier-name").textContent = data.project.tierName;
      showQuestions(data.user.email);
      start(data.user.email, "");
      function loadProject() {
        return get("/api/portal/project").then(function (r) {
          if (!r.res.ok || !r.data.view) return;
          drawProject(r.data.view);
          $("#welcome").textContent = r.data.view.project.name;
        });
      }
      // Offer the look around once the cards it points at are in place.
      Promise.all([loadProject(), loadEditor(), loadRequests()]).then(function () { show("#no-site", !site); help.welcome(); });
      loadNotes();
      get("/api/portal/metrics").then(function (r) { drawMetrics(r.data.metrics); });
      // Pick up changes SWFT makes (dates, steps) when the client comes back, and every few minutes.
      document.addEventListener("visibilitychange", function () { if (!document.hidden) loadProject(); });
      setInterval(function () { if (!document.hidden) loadProject(); }, 180000);
    });
  }).catch(function (err) {
    console.error(err);
    $("#hello").textContent = "We couldn't load your portal";
    $("#welcome").textContent = "Check your connection and refresh the page.";
  });
})();
