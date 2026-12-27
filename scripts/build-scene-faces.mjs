#!/usr/bin/env node
/**
 * Photographs the before/after pictures in scripts/blender/faces.html and packs
 * them into images/scene/faces.webp + src/scene/faces.json (where each one is).
 * Needs Playwright and a local server on the repo root:
 *   python3 -m http.server 8123 & npm run build:faces
 */
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const SIZE = 2048;
const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
await p.goto((process.env.BASE || "http://localhost:8123") + "/scripts/blender/faces.html");
await p.addStyleTag({ content: "body{background:none!important}" });
await p.evaluate(() => Promise.all([...document.fonts].map((f) => f.load().catch(() => 0))));
await p.waitForTimeout(300);
const shots = [];
for (const el of await p.locator(".face").all()) {
  const box = await el.boundingBox();
  shots.push({ id: await el.getAttribute("id"), w: Math.round(box.width), h: Math.round(box.height), png: (await el.screenshot({ omitBackground: true })).toString("base64") });
}
// Simple shelf packing, tallest first
shots.sort((a, c) => c.h - a.h);
let x = 0, y = 0, row = 0; const map = {};
for (const s of shots) {
  if (x + s.w > SIZE) { x = 0; y += row + 8; row = 0; }
  Object.assign(s, { x, y }); map[s.id] = [x, y, s.w, s.h]; x += s.w + 8; row = Math.max(row, s.h);
}
const H = y + row;
if (H > SIZE * 2) throw new Error("Atlas too tall: " + H);
const urls = await p.evaluate(async ({ shots, SIZE, H }) => {
  const c = document.createElement("canvas"); c.width = SIZE; c.height = H; const g = c.getContext("2d");
  for (const s of shots) { const i = new Image(); i.src = "data:image/png;base64," + s.png; await i.decode(); g.drawImage(i, s.x, s.y); }
  // Phones get the same sheet at 60%
  const s = document.createElement("canvas"); s.width = SIZE * 0.6; s.height = H * 0.6; const k = s.getContext("2d"); k.imageSmoothingQuality = "high"; k.drawImage(c, 0, 0, s.width, s.height);
  return [c.toDataURL("image/webp", 0.74), s.toDataURL("image/webp", 0.74)];
}, { shots, SIZE, H });
mkdirSync("images/scene", { recursive: true });
["faces", "faces-s"].forEach((n, i) => writeFileSync(`images/scene/${n}.webp`, Buffer.from(urls[i].split(",")[1], "base64")));
writeFileSync("src/scene/faces.json", JSON.stringify({ size: [SIZE, H], faces: map }) + "\n");
console.log("faces", SIZE + "x" + H, Object.keys(map).length);
await b.close();
