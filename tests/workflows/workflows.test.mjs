import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const data = JSON.parse(read("data/workflows.json")), needs = JSON.parse(read("data/needs.json"));
globalThis.document = { readyState: "complete", addEventListener() {}, dispatchEvent() {}, querySelectorAll: () => [] };
globalThis.window = {}; globalThis.CustomEvent ??= class {};
for (const f of ["js/swft-finder.js", "js/swft-workflow.js"]) new Function("window", "document", read(f))(window, document);
const F = window.SWFTFinder, W = window.SWFTWorkflow;

test("every need has a workflow, and every workflow has the full shape", () => {
  for (const n of needs.needs) assert.equal(W.forNeeds([n.id], data).length, 1, "no workflow for " + n.id);
  const ids = data.workflows.map((w) => w.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const w of data.workflows) {
    assert.deepEqual([w.inputs.length, w.steps.length, w.loop.length], [3, 3, 2], w.id);
    assert.ok(w.title && w.promise && w.outcome.title && w.diy.length >= 3 && data.methods[w.method], w.id);
    for (const id of w.needs) assert.ok(needs.needs.some((n) => n.id === id), `${w.id}: unknown need ${id}`);
    if (!w.story) continue;
    assert.ok(data.clients[w.story.case] && existsSync(new URL("../.." + data.clients[w.story.case].url, import.meta.url)), w.id);
    assert.deepEqual([w.story.inputs.length, w.story.steps.length, w.story.loop.length], [3, 3, 2], w.id);
  }
});
test("no blank or unfilled word for anyone", () => {
  for (const p of data.people) for (const s of JSON.stringify(data.workflows).match(/"(?:title|text|promise)": ?"[^"]*"/g)) assert.doesNotMatch(W.fill(s, p), /[{}]|undefined/);
});
test("what people type leads to their workflow and their business", () => {
  const go = (q) => [W.forNeeds(F.read(q, needs).map((n) => n.id), data)[0]?.id, W.guess(q, data)];
  assert.deepEqual(go("I'm a roofer and I keep missing calls"), ["follow-up", "contractor"]);
  assert.deepEqual(go("I'm a personal trainer, clients should book and pay online"), ["booking", "coach"]);
  assert.deepEqual(go("our church needs more volunteers"), ["get-involved", "community"]);
  assert.deepEqual(go("I want to sell my products online"), ["sell-online", "shop"]);
  assert.deepEqual(go("too much paperwork"), ["less-admin", ""]);
  assert.equal(W.guess("my website is old", data), "");
});
test("the page is built from the current data and leaks no private links", () => {
  const html = read("workflows.html");
  for (const w of data.workflows) assert.ok(html.includes(`id="about-${w.id}"`), "run npm run build:workflows");
  assert.doesNotMatch(html + read("data/workflows.json"), /app\.excalidraw|docs\.google/);
});
