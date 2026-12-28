import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NOTES, ink, plainInk, withNotes } from "../../scripts/lib/notes.mjs";

const read = (f) => readFileSync(new URL("../../" + f, import.meta.url), "utf8");

test("marks escape their text", () => {
  assert.equal(ink("a ==<b>== c"), 'a <mark class="an an-hl">&lt;b&gt;</mark> c');
  assert.equal(plainInk("~~old~~ to ((new))"), "old to new");
});

test("every page listed in data/notes.json carries its marks, and a rebuild changes nothing", () => {
  for (const [file, page] of Object.entries(NOTES.pages)) {
    const html = read(file);
    assert.equal(withNotes(file, html), html, file);
    assert.equal((html.match(/ data-n>/g) || []).length, page.marks.length + Object.keys(page.margin || {}).length, file);
  }
});

test("case study highlights survive the scroll animation script", () => {
  assert.match(read("js/case-study-scroll.js"), /firstElementChild/);
});
