import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const help = JSON.parse(read("data/portal-help.json"));

test("everything help points at is really in the portal", () => {
  const page = read("portal/dashboard.html") + read("js/portal-app.js");
  const spots = [...help.topics.filter((t) => t.target), ...help.tour];
  for (const s of spots) {
    for (const part of s.target.split(" ")) {
      if (part === "[data-edit]") { assert.match(page, /setAttribute\("data-edit"/); continue; }
      const name = part.slice(1);
      assert.ok(part[0] === "#" ? page.includes(`id="${name}"`) || page.includes(`id = "${name}"`) : new RegExp(`class="[^"]*\\b${name}\\b`).test(page), `${s.target} is missing`);
    }
    assert.ok(!s.view || page.includes(`id="view-${s.view}"`), s.view);
    assert.ok(s.tip, `${s.target} has no tip`);
  }
  for (const t of help.topics) if (t.instead) assert.ok(help.topics.some((x) => x.id === t.instead), t.instead);
  assert.equal(new Set(help.topics.map((t) => t.id)).size, help.topics.length);
});

test("questions in a client's own words find the right answer first", () => {
  const window = {};
  vm.runInNewContext(read("js/portal-help.js"), { window });
  const first = (q) => window.SWFTHelp.find(help.topics, q)[0]?.id;
  for (const [q, id] of [
    ["how do i edit my site", "edit"], ["I need to fix a typo", "edit"], ["change my prices", "edit"],
    ["swap a picture", "photos"], ["upload a new photo to my website", "photos"], ["undo a mistake", "undo"],
    ["my change isn't live", "not-showing"], ["when does my site launch", "when"], ["what step are we on", "progress"],
    ["send you my logo", "files"], ["how much traffic am I getting", "visitors"], ["where's my invoice", "billing"],
    ["forgot my password", "password"], ["stop the emails", "emails"], ["how do i log in again", "get-back"], ["put this on my phone", "save"], ["text is too small", "bigger"], ["add a new page", "request"], ["can you change something for me", "request"], ["it won't let me click", "request"],
  ]) assert.equal(first(q), id, q);
  assert.equal(first("zebra"), undefined);
  assert.equal(first("how do I"), undefined);
});
