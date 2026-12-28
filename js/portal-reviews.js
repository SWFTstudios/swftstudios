/** /portal/reviews.html: a business adds a customer after a job, from its private link (#c=<token>). */
(function () {
  var P = window.SWFTPortal, $ = function (id) { return document.getElementById(id); };
  var KEY = "swft-review-link";
  function store(v) { try { if (v === undefined) return localStorage.getItem(KEY); localStorage.setItem(KEY, v); } catch (e) { return null; } }
  var token = (/[#&]c=([a-f0-9]{32})/.exec(location.hash) || [])[1] || store();
  var headers = { "Content-Type": "application/json", "X-Review-Link": token || "" };
  var ref = newRef();
  function newRef() { return Array.from(crypto.getRandomValues(new Uint8Array(12)), function (b) { return b.toString(16).padStart(2, "0"); }).join(""); }

  function stop(text) { $("lead").hidden = true; $("form").hidden = true; P.showMsg($("gate"), text, "error"); }
  function status(a) {
    if (a.openedAt) return "Opened Google";
    if (a.step === "stopped") return a.reason === "email failed" ? "Email didn't arrive" : "Stopped";
    return a.remindedAt ? "Followed up" : a.askedAt ? "Asked" : a.thankedAt ? "Thanked" : "Waiting";
  }
  function draw(d) {
    $("past").hidden = !d.asks.length;
    $("counts").textContent = d.asked + " asked, " + d.opened + " opened your Google review page";
    $("list").replaceChildren.apply($("list"), d.asks.map(function (a) {
      var li = document.createElement("li"), t = document.createElement("span"), s = document.createElement("strong");
      t.textContent = (a.name || a.email) + (a.source === "test" ? " (test)" : ""); s.textContent = status(a);
      li.append(t, s);
      return li;
    }));
  }

  $("form").oninput = function (e) { e.target.removeAttribute("aria-invalid"); };
  $("form").onsubmit = async function (e) {
    e.preventDefault();
    var name = $("name").value.trim(), email = $("email").value.trim();
    var bad = !name ? ["name", "Add their name."] : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? ["email", "Check their email address."] : null;
    if (bad) { $(bad[0]).setAttribute("aria-invalid", "true"); P.showMsg($("msg"), bad[1], "error"); $(bad[0]).focus(); return; }
    $("send").disabled = true; P.showMsg($("msg"), "Sending…");
    var r = null;
    try { r = await P.api("/api/reviews", { method: "POST", headers: headers, body: JSON.stringify({ name: name, email: email, ref: ref }) }); } catch (err) { /* offline */ }
    $("send").disabled = false;
    if (!r || !r.res.ok || !r.data.ok) return P.showMsg($("msg"), (r && r.data && r.data.error) || "That didn't send. Check your connection and try again.", "error");
    ref = newRef();
    P.showMsg($("msg"), "Done. " + name + " is on the list, and the emails go out by themselves.", "ok");
    $("name").value = ""; $("email").value = ""; $("name").focus();
    draw(r.data);
  };

  (async function () {
    if (!token) return stop("Open this page from the link SWFT Studios sent you.");
    var r;
    try { r = await P.api("/api/reviews", { headers: headers }); } catch (e) { return stop("We couldn't load this page. Check your connection and try again."); }
    if (!r.res.ok || !r.data.ok) return stop((r.data && r.data.error) || "We couldn't load this page. Please try again.");
    store(token);
    var d = r.data;
    $("lead").textContent = "For " + d.business + ". Add a customer when their job is done. They get "
      + (d.thanks ? "a thank-you, then a link to review you on Google" : "a link to review you on Google") + (d.remindDays ? ", and one reminder if they don't open it." : ".");
    if (d.ready) $("form").hidden = false; else P.showMsg($("gate"), "Review requests aren't switched on yet. SWFT Studios is finishing the setup.", "info");
    draw(d);
  })();
})();
