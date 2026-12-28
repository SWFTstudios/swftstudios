/**
 * Admin > Reviews: Google review requests for SWFT and for clients' businesses, and the
 * "Paid in full" card on a project. admin.js passes in its helpers. See docs/REVIEWS.md
 */
window.SWFTReviews = (function () {
  var P = window.SWFTPortal, URL_ = "/api/admin/reviews";
  var STEP = { thanks: "Thank-you is next", ask: "Review ask is next", remind: "Follow-up is next", done: "Finished", stopped: "Stopped" };
  var SOURCE = { admin: "Marked paid", stripe: "Paid in Stripe", link: "Their link", test: "Test" };
  var TEST_KEY = "swft-review-test";

  function post(body) {
    return P.api(URL_, { method: "POST", body: JSON.stringify(body) }).then(function (x) {
      if (x.res.ok && x.data.ok) return x.data;
      alert((x.data && x.data.error) || "Could not save.");
      return null;
    });
  }
  function load(query) { return P.api(URL_ + (query || "")).then(function (r) { return r.res.ok && r.data.ok ? r.data : { error: (r.data && r.data.error) || "Could not load reviews." }; }); }
  function counts(b) { return b.asked + " asked · " + b.opened + " opened Google"; }
  function minutes(n) { return n === 0 ? "right away" : n < 60 ? n + " minute" + (n === 1 ? "" : "s") + " later" : n % 1440 === 0 ? n / 1440 + " day" + (n === 1440 ? "" : "s") + " later" : Math.round(n / 6) / 10 + " hours later"; }
  function flow(b) {
    return [b.thanksOn ? "Thank-you right away" : null, "review ask " + (b.thanksOn ? minutes(b.askMinutes) : b.askMinutes ? minutes(b.askMinutes) : "right away"),
      b.remindDays ? "one follow-up after " + b.remindDays + " day" + (b.remindDays === 1 ? "" : "s") + " if they haven't opened it" : "no follow-up"].filter(Boolean).join(", ") + ".";
  }

  function mount(root, id, H) {
    var el = H.el, card = H.card, notice = H.notice, button = H.button;
    var again = function () { return mount(root, id, H); };
    var title = function (t) { return el("h3", { class: "admin-photos__title", text: t }); };

    function drawAll(d) {
      var name = el("input", { type: "text", placeholder: "Business name", "aria-label": "Business name", maxlength: "80", required: "required" });
      root.replaceChildren(
        card("Google reviews", [
          d.late ? notice(d.late + " email" + (d.late === 1 ? " is" : "s are") + " overdue. The timer that sends them may have stopped (docs/REVIEWS.md).") : null,
          el("ul", { class: "admin-reqs" }, d.businesses.map(function (b) {
            var todo = b.missing.length ? "Needs " + b.missing.join(" and ") : b.active ? "On" : "Paused";
            return el("li", {}, [el("a", { class: "admin-req", href: "#reviews/" + b.id }, [
              el("span", { class: "admin-req__what" }, [el("strong", { text: b.name }), el("small", { class: "admin-muted", text: counts(b) })]),
              el("span", { class: "admin-pcard__status" + (b.missing.length ? " admin-pcard__why" : ""), text: todo }),
            ])]);
          })),
        ]),
        card("Set up a client", [
          el("p", { class: "admin-muted", text: "Add the business, paste its Google review link, and send the owner their private page. After each job they type the customer's name and email, and the emails go out by themselves." }),
          el("form", { class: "admin-inline-form", onsubmit: function (e) {
            e.preventDefault();
            post({ action: "add", name: name.value }).then(function (r) { if (r) location.hash = "reviews/" + r.id; });
          } }, [name, el("button", { class: "mf-btn mf-btn--sm", type: "submit", text: "Add business" })]),
        ])
      );
    }

    function drawOne(d) {
      var b = d.business, inputs = {};
      var field = function (key, label, value, props, tag) {
        var i = el(tag || "input", Object.assign({ type: "text" }, props || {}));
        if (tag === "textarea") i.removeAttribute("type");
        i.value = value; inputs[key] = i;
        return el("label", { class: "admin-field" }, [el("span", { text: label }), i]);
      };
      var check = function (key, label, on) {
        var i = el("input", Object.assign({ type: "checkbox", class: "portal-switch" }, on ? { checked: "checked" } : {}));
        inputs[key] = i;
        return el("label", { class: "admin-update-form__notify" }, [i, el("span", { text: label })]);
      };
      var words = function (step, name) {
        return el("div", {}, [title(name),
          field(step + "_subject", "Subject", b.copy[step + "_subject"], { maxlength: "150" }),
          field(step + "_body", "Message", b.copy[step + "_body"], { maxlength: "2000" }, "textarea")]);
      };
      var save = el("button", { class: "mf-btn mf-btn--sm", type: "submit", text: "Save" });
      var form = el("form", { onsubmit: function (e) {
        e.preventDefault(); save.disabled = true;
        var body = { action: "save", id: b.id, copy: {} };
        Object.keys(inputs).forEach(function (k) {
          var v = inputs[k].type === "checkbox" ? inputs[k].checked : inputs[k].value;
          if (/_(subject|body)$/.test(k)) body.copy[k] = v; else body[k] = v;
        });
        post(body).then(function (r) { save.disabled = false; if (r) again(); });
      } }, [
        field("reviewUrl", "Google review link", b.reviewUrl, { type: "url", placeholder: "https://g.page/r/…/review" }),
        el("p", { class: "admin-muted" }, ["On a computer, open the Google Business Profile, choose Read reviews, then Get more reviews, and copy the link. ", el("a", { href: "https://support.google.com/business/answer/16816815?hl=en", target: "_blank", rel: "noopener", text: "Google's steps" })]),
        field("name", "Business name", b.name, { maxlength: "80", required: "required" }),
        field("fromName", "Emails come from", b.fromName, { maxlength: "80" }),
        field("fromEmail", "Sending address (ends in @swftstudios.com)", b.fromEmail, { type: "email" }),
        field("replyTo", "Replies go to", b.replyTo, { type: "email", placeholder: "owner@theirbusiness.com" }),
        field("signoff", "Sign-off", b.signoff, { maxlength: "300", placeholder: b.name }, "textarea"),
        field("address", "Business address (shown small at the bottom)", b.address, { maxlength: "200" }),
        title("Timing"),
        check("thanksOn", "Send a thank-you first", b.thanksOn),
        field("askMinutes", "Minutes before the review ask", b.askMinutes, { type: "number", min: "0", max: "10080", required: "required" }),
        field("remindDays", "Days before the one follow-up (0 = none)", b.remindDays, { type: "number", min: "0", max: "30", required: "required" }),
        check("active", "On", b.active),
        el("details", { class: "admin-sites-fold" }, [el("summary", { text: "Wording" }),
          el("p", { class: "admin-muted", text: "{first_name} and {business} fill themselves in. The review button is added for you. Google doesn't allow offering anything for a review, asking only happy customers, or telling people what to write." }),
          words("thanks", "Thank-you"), words("ask", "Review ask"), words("remind", "Follow-up")]),
        el("div", { class: "admin-row-actions", style: "margin-top:1rem" }, [save]),
      ]);

      var to = el("input", { type: "email", placeholder: "you@example.com", "aria-label": "Send the test to", required: "required" });
      try { to.value = localStorage.getItem(TEST_KEY) || ""; } catch (e) { /* private mode */ }
      var testMsg = el("p", { class: "admin-muted", role: "status", text: (b.thanksOn ? "Sends the thank-you now, the review ask about 2 minutes later" : "Sends the review ask now") + (b.remindDays ? ", and the follow-up a couple of minutes after that. Pressing the review button skips the follow-up." : ".") });
      var test = el("form", { class: "admin-inline-form", onsubmit: function (e) {
        e.preventDefault();
        var go = e.target.querySelector("button"); go.disabled = true;
        try { localStorage.setItem(TEST_KEY, to.value); } catch (err) { /* private mode */ }
        post({ action: "test", id: b.id, email: to.value, name: "Test" }).then(function (r) { go.disabled = false; if (r) again(); });
      } }, [to, el("button", { class: "mf-btn mf-btn--sm", type: "submit", text: "Send me a test" })]);

      var linkIn = el("input", { type: "text", readonly: "readonly", "aria-label": "Private page link", value: b.link, onfocus: function (e) { e.target.select(); } });
      var parts = [
        el("div", { class: "portal-card admin-project" }, [
          el("div", {}, [el("a", { class: "admin-back", href: "#reviews", text: "\u2190 All businesses" })]),
          el("div", {}, [el("h2", { class: "admin-project-title", text: b.name }), el("p", { class: "admin-muted", text: counts(d) })]),
          b.missing.length ? notice("Nothing sends yet. Add " + b.missing.join(" and ") + ".") : el("p", { text: (b.active ? "" : "Paused. When on: ") + flow(b) }),
          b.own ? el("p", { class: "admin-muted", text: "Starts when you press Paid in full on a project, or when the final payment comes in through Stripe." }) : null,
        ]),
        b.own ? null : card("The owner's page", [
          el("p", { class: "admin-muted", text: "Send them this link. They add a customer after each job. Anyone with the link can add customers, so keep it private." }),
          el("div", { class: "admin-inline-form" }, [linkIn, button("Copy", function (x) {
            return navigator.clipboard.writeText(b.link).then(function () { x.textContent = "Copied"; }, function () { linkIn.select(); });
          }), button("Replace link", function () { if (confirm("Make a new link? The old one stops working.")) return post({ action: "fresh_link", id: b.id }).then(function (r) { if (r) return again(); }); })]),
        ]),
        b.missing.length ? null : card("Test it", [test, testMsg]),
        card("Settings", [form]),
        card("Customers", [d.asks.length ? el("ul", { class: "admin-reqs" }, d.asks.map(function (a) {
          var open = a.step !== "done" && a.step !== "stopped";
          var when = a.openedAt ? "Opened Google " + H.date(a.openedAt) : a.remindedAt ? "Followed up " + H.date(a.remindedAt) : a.askedAt ? "Asked " + H.date(a.askedAt) : a.thankedAt ? "Thanked " + H.date(a.thankedAt) : "Added " + H.date(a.createdAt);
          return el("li", { class: "admin-req" }, [
            el("span", { class: "admin-req__what" }, [el("strong", { text: a.name || a.email }), el("small", { class: "admin-muted", text: (a.name ? a.email + " · " : "") + SOURCE[a.source] + " · " + when }),
              el("small", { class: "admin-muted", text: STEP[a.step] + (a.reason ? ": " + a.reason : open && a.dueAt ? ", " + H.date(a.dueAt) : "") })]),
            open ? button("Stop", function () { if (confirm("Send no more emails to " + (a.name || a.email) + "?")) return post({ action: "stop", askId: a.id }).then(function (r) { if (r) return again(); }); }) : null,
          ]);
        })) : el("p", { class: "admin-muted", text: "Nobody yet." })]),
      ];
      root.replaceChildren.apply(root, parts.filter(Boolean));
    }

    if (!root.firstChild) root.replaceChildren(card("Google reviews", [el("p", { class: "admin-muted", text: "Loading…" })]));
    return load(id ? "?business=" + encodeURIComponent(id) : "").then(function (d) {
      if (d.error) root.replaceChildren(card("Google reviews", [notice(d.error)]));
      else if (id) drawOne(d); else drawAll(d);
    });
  }

  /** The "Paid in full" card on a project. */
  function paidCard(view, H, reload) {
    var el = H.el, box = el("div", { class: "admin-login-link", hidden: "hidden" });
    load("?project=" + encodeURIComponent(view.project.id)).then(function (d) {
      if (d.error) return; // before migration 0015
      box.hidden = false;
      var a = d.ask;
      if (a) {
        box.replaceChildren(el("p", { style: "margin:0", text: "Paid in full. " + (a.asked_at ? "Asked for a review " + H.date(a.asked_at) + "." : a.thanked_at ? "Thank-you sent. " + STEP[a.step] + "." : STEP[a.step] + ".") + (a.stop_reason ? " (" + a.stop_reason + ")" : "") }));
        return;
      }
      var plan = d.missing.length ? "No email will go out yet: add " + d.missing.join(" and ") + " in the Reviews tab first."
        : d.paused ? "Review requests are paused, so no email will go out."
        : "Emails " + view.client.email + (d.thanksOn ? " a thank-you now, then the Google review ask " + minutes(d.askMinutes) + "." : " the Google review ask " + minutes(d.askMinutes) + ".");
      var name = el("input", { type: "text", placeholder: "Client's name", "aria-label": "Client's name", maxlength: "80" });
      var go = el("button", { class: "mf-btn mf-btn--sm", type: "submit", text: d.paid ? "Send thank-you and review ask" : "Paid in full" });
      box.replaceChildren(
        el("p", { text: (d.paid ? "Final payment is in, and this client hasn't been asked for a review. " : "") + plan }),
        el("form", { class: "admin-inline-form", onsubmit: function (e) {
          e.preventDefault();
          if (!confirm((d.paid ? "" : "Mark the final payment as received? ") + plan)) return;
          go.disabled = true;
          post({ action: "paid", projectId: view.project.id, name: name.value }).then(function (r) {
            go.disabled = false;
            if (!r) return;
            if (r.note) alert((d.paid ? "" : "Marked as paid. ") + r.note);
            reload();
          });
        } }, [name, go])
      );
      if (d.paid && (d.missing.length || d.paused)) go.disabled = true;
    });
    return box;
  }

  return { mount: mount, paidCard: paidCard };
})();
