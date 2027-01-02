/**
 * The website health card on a client's dashboard. It draws itself under the project card, and only
 * when there is something this person may see. Owners previewing a client (?preview=) always see it,
 * marked as hidden while it is.
 */
(function () {
  var P = window.SWFTPortal, spot = document.getElementById("project-card");
  if (!P || !spot || !window.SWFTHealth) return;
  var preview = P.params().get("preview");
  P.api(preview ? "/api/admin/health?project=" + encodeURIComponent(preview) : "/api/portal/health").then(function (x) {
    var d = x.data, r = d && d.client;
    if (!x.res.ok || !d.ok || !r) return;
    var add = function (tag, cls, text, kids) { var n = document.createElement(tag); n.className = cls; if (text) n.textContent = text; (kids || []).forEach(function (k) { n.appendChild(k); }); return n; };
    var open = add("a", "mf-btn mf-btn--sm", "See your website's health");
    open.href = "/portal/health.html" + (preview ? "?site=" + encodeURIComponent(d.site.id) + "&as=client" : "");
    var card = add("section", "sh-card", "", [
      add("span", "sh-card__n sh-t--" + SWFTHealth.level(r.score), r.down ? "–" : String(r.score)),
      add("div", "sh-card__say", "", [add("h2", "", "Website health"), add("p", "", r.down ? "It didn't open when we last checked" : SWFTHealth.verdict(r.score))]),
      open,
    ]);
    if (preview && !d.shared) card.appendChild(add("p", "sh-card__why", "Only you can see this. Turn it on for this client in Admin, Site health."));
    spot.insertAdjacentElement("afterend", card);
  }).catch(function () { /* the dashboard works without it */ });
})();
