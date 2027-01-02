#!/usr/bin/env node
/**
 * Checks websites from the command line with the same code as Admin > Site health.
 *   node scripts/check-site-health.mjs https://example.com [more…] [--lighthouse] [--out reports.json]
 * --lighthouse also runs Lighthouse here (npm i --no-save lighthouse chrome-launcher; CHROME_PATH for an installed Chrome).
 */
import { writeFileSync } from "node:fs";
import { checkSite, fromLighthouse, topFixes } from "../functions/_lib/site-health.js";

const args = process.argv.slice(2), at = args.indexOf("--out"), out = at > -1 ? args.splice(at, 2)[1] : "";
const lab = args.includes("--lighthouse"), urls = args.filter((a) => /^https?:\/\//.test(a));
if (!urls.length) { console.error("Give at least one https:// address."); process.exit(1); }

async function lighthouse(url) {
  const [{ default: run }, { launch }] = await Promise.all([import("lighthouse"), import("chrome-launcher")]);
  const chrome = await launch({ chromeFlags: ["--headless=new", "--no-sandbox", ...(process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`] : [])] });
  try {
    const r = await run(url, { port: chrome.port, onlyCategories: ["performance", "accessibility"] });
    return fromLighthouse(r?.lhr, "lab");
  } catch (e) { console.error(`  Lighthouse failed: ${e.message}`); return null; } finally { await chrome.kill(); }
}

const reports = [];
for (const url of urls) {
  const r = await checkSite(url, { lighthouse: lab ? await lighthouse(url) : null });
  reports.push(r);
  console.log(`${url}  ${r.down ? "DOWN" : r.score}  ${r.areas.map((a) => `${a.name} ${a.score}`).join(" · ")}`);
  for (const c of topFixes(r, 5)) console.log(`   ${c.status.toUpperCase()} ${c.label}: ${c.say}`);
}
if (out) writeFileSync(out, JSON.stringify(reports, null, 1));
