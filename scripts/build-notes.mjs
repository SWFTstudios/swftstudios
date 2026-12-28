#!/usr/bin/env node
/**
 * Puts the highlighter marks, margin notes and notebook sheets from
 * data/notes.json onto the pages it lists. Generated pages get the same
 * treatment from their own generator, so the order of the builds doesn't matter.
 *   npm run build:notes
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NOTES, withNotes } from "./lib/notes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = new Set(Object.keys(NOTES.pages));
for (const f of readdirSync(ROOT)) if (f.endsWith(".html") && readFileSync(join(ROOT, f), "utf8").includes("<!-- notes:sheet ")) files.add(f);
for (const file of [...files].sort()) {
  const path = join(ROOT, file), before = readFileSync(path, "utf8"), after = withNotes(file, before);
  if (after !== before) { writeFileSync(path, after); console.log("updated", file); }
}
