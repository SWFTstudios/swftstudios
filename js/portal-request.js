/** /portal/request.html: send a change request from the website's private link (#c=<token>). */
(function () {
  var P = window.SWFTPortal, $ = function (id) { return document.getElementById(id); };
  var KEY = "swft-request-link", WHO = "swft-request-who";
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var token = (/[#&]c=([a-f0-9]{32})/.exec(location.hash) || [])[1] || store(KEY);
  var files = [], maxFiles = 5, maxMb = 10, submission = newId();
  var headers = { "X-Request-Link": token || "" };

  function newId() { var a = new Uint8Array(16); crypto.getRandomValues(a); return [].map.call(a, function (b) { return b.toString(16).padStart(2, "0"); }).join(""); }

  function stop(text) { $("lead").hidden = true; $("form").hidden = true; P.showMsg($("gate"), text, "error"); }

  function drawList(rows) {
    $("past").hidden = !rows.length;
    $("list").replaceChildren.apply($("list"), rows.map(function (r) {
      var li = document.createElement("li"), t = document.createElement("span"), s = document.createElement("strong");
      t.textContent = r.text; s.textContent = r.label;
      li.append(t, s);
      return li;
    }));
  }

  function drawFiles() {
    $("file-list").replaceChildren.apply($("file-list"), files.map(function (f) {
      var li = document.createElement("li"), n = document.createElement("span"), b = document.createElement("button");
      n.textContent = f.name; b.type = "button"; b.textContent = "Remove"; b.setAttribute("aria-label", "Remove " + f.name);
      b.onclick = function () { files.splice(files.indexOf(f), 1); drawFiles(); $("pick").focus(); };
      li.append(n, b);
      return li;
    }));
  }

  $("pick").onclick = function () { $("files").click(); };
  $("files").onchange = function () {
    var msg = "";
    [].forEach.call($("files").files, function (f) {
      if (f.size > maxMb * 1048576) msg = f.name + " is over " + maxMb + " MB.";
      else if (files.length >= maxFiles) msg = "You can add up to " + maxFiles + " files.";
      else files.push(f);
    });
    $("files").value = "";
    P.showMsg($("msg"), msg, "error");
    drawFiles();
  };

  function check() {
    var bad = !$("body").value.trim() ? ["body", "Tell us what to change."]
      : !$("name").value.trim() ? ["name", "Add your name."]
      : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test($("email").value.trim()) ? ["email", "Add your email so we can tell you when it's done."] : null;
    ["body", "name", "email"].forEach(function (id) { $(id).setAttribute("aria-invalid", String(!!bad && bad[0] === id)); });
    if (bad) { P.showMsg($("msg"), bad[1], "error"); $(bad[0]).focus(); }
    return !bad;
  }

  $("form").oninput = function (e) { if (e.target.value) e.target.removeAttribute("aria-invalid"); };

  $("form").onsubmit = async function (e) {
    e.preventDefault();
    if (!check()) return;
    var fd = new FormData();
    ["body", "page", "name", "email"].forEach(function (id) { fd.append(id, $(id).value.trim()); });
    fd.append("submissionId", submission);
    files.forEach(function (f) { fd.append("file", f); });
    $("send").disabled = true; $("send").textContent = "Sending…"; P.showMsg($("msg"), "");
    var error = "That didn't send. Check your connection and try again.";
    try {
      var res = await fetch("/api/portal/requests", { method: "POST", headers: headers, body: fd });
      var data = await res.json();
      error = data.ok ? null : data.error || error;
      if (data.ok) {
        store(WHO, JSON.stringify({ name: $("name").value.trim(), email: $("email").value.trim() }));
        $("body").value = ""; $("page").value = ""; files = []; drawFiles(); submission = newId();
        drawList(data.requests);
        $("form").hidden = true; $("done").hidden = false; $("done").focus();
      }
    } catch (err) { /* the message above says it */ }
    $("send").disabled = false; $("send").textContent = "Send request";
    if (error) P.showMsg($("msg"), error, "error");
  };
  $("again").onclick = function () { $("done").hidden = true; $("form").hidden = false; $("body").focus(); };

  (async function () {
    if (!token) return stop("Open this page from the link SWFT Studios sent you.");
    var r;
    try { r = await P.api("/api/portal/requests", { headers: headers }); } catch (e) { return stop("We couldn't load this page. Check your connection and try again."); }
    if (!r.res.ok || !r.data.ok) return stop((r.data && r.data.error) || "We couldn't load this page. Please try again.");
    store(KEY, token);
    maxFiles = r.data.maxFiles; maxMb = r.data.maxMb;
    $("lead").textContent = "For " + r.data.site.name + ". Tell us what you need, and we'll email you when it's live.";
    try { var who = JSON.parse(store(WHO)) || {}; $("name").value = who.name || ""; $("email").value = who.email || ""; } catch (e) { /* first visit */ }
    $("form").hidden = false;
    drawList(r.data.requests);
  })();
})();
