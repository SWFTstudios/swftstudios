# Site health

One check of a website, shown three ways: a list in **Admin > Site health**, a report to present, and a simple version for the client.

| Where | Who | What |
| --- | --- | --- |
| `/admin/#health` | Owner | Every shown website, lowest score first. **Check now**, **Check all**, **Show to client** |
| `/portal/health.html?site=<id>` | Owner | The full report to present. **See what a client sees**, **Check again**, **Save as PDF** |
| `/portal/health.html?url=<address>` | Owner | The same for any address, such as a prospect's. Nothing is saved |
| `/portal/health.html` and a card on the dashboard | Client | Their own site, in plain words, without the technical fixes |

**Clients see nothing until it's turned on for their website** (table `site_health_shared`, empty to start). The server decides, in `functions/api/portal/health.js`. Owners can preview the card with **View as client** while it's hidden. Only a website linked to a client's project (`websites.project_id`) can be turned on.

## Setup

1. Apply `migrations/0016_site_health.sql` to D1 `swft-portal` before deploying. Without it checks still run, but nothing is saved.
2. Optional, for Google's full phone test: turn on the **PageSpeed Insights API** in Google Cloud, make an API key limited to that API, and save it as the secret `PAGESPEED_API_KEY` on the Pages project. Without it, Speed is a quick check of size and answer time.

## Scores

Each check is good (full points), could be better (half) or needs fixing (none), times its weight. Area weights: Google 25, AI 20, Speed 20, Secure 20, Easy to use 15. With the phone test, Speed is Google's own score. A site that hides itself from Google can't score above 50.

- **AI training never costs points.** Letting GPTBot, ClaudeBot and the others in is the owner's choice. Search and assistant robots do count.
- There is no llms.txt check: Google says Search ignores it.
- It reads robots.txt rules, and also asks for the page under an AI search robot's name. Real robots are verified by address, so "turned away" there is a hint to look at the firewall, not proof.
- It looks at the home page and up to 10 links on it. A Pages Function may make 50 requests, so keep a full check under 45 (there's a test).

## AI customers

A report can carry what [simulated customers](../tests/customers/README.md) found: `visitors: { ran, booked, later, left, stuck: [] }` in the saved JSON. It shows only in the full report, never to clients, and stays when the site is checked again.

## From the command line

`node scripts/check-site-health.mjs https://example.com --lighthouse --out report.json`

Code: `functions/_lib/site-health.js` (checks), `js/site-health.js` (drawing), `tests/admin/health.test.mjs`.
