#!/usr/bin/env node
/**
 * css/swft-nav.css pulls in the fonts, tokens, Mono and annotation styles with
 * @import, which a browser fetches one after another. This flattens them into
 * one small file, css/swft-site.css, and that is what every page links.
 * Edit the sources, then:  npm run build:css
 */
import { build } from "esbuild";
import { statSync } from "node:fs";
await build({
  entryPoints: ["css/swft-nav.css"], outfile: "css/swft-site.css", bundle: true, minify: true, logLevel: "warning",
  external: ["*.woff2", "*.woff", "*.ttf", "*.otf", "*.jpg", "*.png", "*.webp", "*.svg"],
  target: ["chrome87", "safari14", "firefox85"],
  banner: { css: "/* Built from css/swft-nav.css and its imports by scripts/build-css.mjs. Do not edit. */" }
});
console.log("css/swft-site.css", Math.round(statSync("css/swft-site.css").size / 1024) + " KB");
