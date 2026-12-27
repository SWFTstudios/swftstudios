#!/usr/bin/env node
/**
 * Bundles the motion code with esbuild (three, gsap and barba included, so the
 * site needs no CDN for them):
 *   src/motion.js       -> js/swft-motion.js   page transitions + scroll
 *   src/scene/index.js  -> js/swft-scene.js    the homepage 3D scene, loaded on demand
 * It also tags the pages Barba moves between (<body data-barba="wrapper">,
 * <main data-barba="container">), from the list below.
 *   npm run build:motion
 */
import { build } from "esbuild";
import { readFileSync, writeFileSync, statSync } from "node:fs";
export const PAGES = ["index", "work", "pricing", "services", "about", "contact", "also-available", "cart", "websites", "content", "apps", "software", "marketing", "automations", "analytics", "blog"];

for (const p of PAGES) {
  const f = p + ".html"; let s = readFileSync(f, "utf8"); const before = s;
  s = s.replace(/<body(?![^>]*data-barba)/, '<body data-barba="wrapper"');
  s = s.replace(/<main id="main"(?![^>]*data-barba)/, `<main id="main" data-barba="container" data-barba-namespace="${p === "index" ? "home" : p}"`);
  if (s !== before) writeFileSync(f, s);
}
const paths = PAGES.map((p) => (p === "index" ? "/" : "/" + p));
const common = { bundle: true, minify: true, target: "es2020", legalComments: "eof", logLevel: "warning", define: { __BARBA_PAGES__: JSON.stringify(paths) } };
await build({ ...common, entryPoints: ["src/motion.js"], outfile: "js/swft-motion.js", format: "iife" });
await build({ ...common, entryPoints: ["src/scene/index.js"], outfile: "js/swft-scene.js", format: "esm" });
for (const f of ["js/swft-motion.js", "js/swft-scene.js"]) console.log(f, Math.round(statSync(f).size / 1024) + " KB");
