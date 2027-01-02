# Admin dashboard (owner only)

Private dashboard at **`/admin/`**. Signing in at `/portal/login.html` with an admin email lands here
instead of the client portal; client emails are unaffected.

## Who is an admin

A normal portal account (same email + password, same session cookie) whose email is on the allowlist.
The check runs **on the server for every admin API call** ([`functions/_lib/admin-auth.js`](../functions/_lib/admin-auth.js));
the page itself only renders what the API returns.

- The owner, `elombe@swftstudios.com`, is **always** an admin.
- `ADMIN_EMAILS` (comma-separated) **adds** admins, e.g. a teammate. It can't remove the owner.
- Admins land on `/admin/` after logging in, and `/portal/dashboard.html` forwards them there. On phones the tab bar shows **Admin**, and on desktop the sidebar shows a **Workspace → Admin** link.
- Signed out -> redirected to the login page. Signed in as a client -> 403 and a short message; no data is returned.
- Writes (`POST`/`DELETE`) also require a same-origin `Origin` header, so another site cannot use your cookie.
- Your account must exist first (create it via `/portal/onboard.html` if needed).

## What it shows

| Tab | Source |
| --- | --- |
| Overview | Client counts and outreach numbers |
| Clients & notes | `projects` + `users` in D1 `swft-portal`; private notes in `admin_notes` (per project, plus general notes) |
| Requests | Changes clients asked for, their links, and Slack. See [CHANGE_REQUESTS.md](CHANGE_REQUESTS.md) |
| Reviews | Google review requests for SWFT and clients' businesses. See [REVIEWS.md](REVIEWS.md) |
| Outreach | D1 `swft-outreach` via the `OUTREACH_DB` binding: leads by status, drafts awaiting approval, recent sends, replies, job runs |
| Emails | Resend "list emails" API using `RESEND_API_KEY` |
| Blog | `data/blog-posts.json` (generated from `blog/*.html`) |

## One-time setup

1. Apply the notes table to the portal database:
   `npx wrangler d1 migrations apply swft-portal --remote` (adds [`migrations/0002_admin_notes.sql`](../migrations/0002_admin_notes.sql)).
2. **Outreach tab:** after creating the `swft-outreach` D1, add it to the Pages project `swftstudios-website`
   as a D1 binding named **`OUTREACH_DB`** (Pages > Settings > Bindings, or in `wrangler.pages.jsonc`). Until then the tab says "not connected".
3. **Emails tab:** Resend keys scoped to "sending access" cannot list emails. Either use a full-access key
   or accept the tab's notice. Never paste the key anywhere but `wrangler pages secret put RESEND_API_KEY`.
4. **Blog tab:** run `npm run build:blog-index` after adding or editing a blog page, and commit `data/blog-posts.json`.
5. Optional: `wrangler pages secret put ADMIN_EMAILS` to add more admins.

## Notes on privacy and crawling

`/admin/` and `/portal/` are `Disallow`ed in `robots.txt`, served `noindex, nofollow`, and `/api/admin/*` is `no-store`.
Notes are stored only in D1 and never returned to clients; client-facing endpoints do not query `admin_notes`.

## Not included yet

- Editing/publishing blog posts from the dashboard (it lists them; edit in the repo/Webflow).
- Approving outreach drafts: arrives with the approval-page slice of the outreach Worker.
- `src/worker.ts` (the local/optional Worker mirror) does not have these routes yet; production is the Pages project.

## Tests

`npm run test:admin` runs the real portal migrations through a D1 shim and covers: allowlist, 401/403/200 gating,
origin check, notes create/list/delete, outreach degrade, Resend listing, and the login redirect.

## Analytics tab (the SWFT site itself)

`GET /api/admin/analytics` (admin only) shows the last 30 days for swftstudios.com from two sources, each degrading on its own:

| Card | Source | Setup | What it counts |
| --- | --- | --- | --- |
| Traffic | Cloudflare GraphQL Analytics API (`httpRequests1dGroups`), `functions/_lib/cloudflare-analytics.js` | Secret `CF_ANALYTICS_TOKEN` (API token with **Zone → Analytics → Read** for swftstudios.com) and variable `CF_ZONE_ID` (zone Overview page, right column) | Every request Cloudflare served, bots and files included; unique visitors = unique IPs per day. Matches the zone Overview in the Cloudflare dashboard. |
| Visitors | PostHog, `functions/_lib/posthog-metrics.js` | `POSTHOG_PERSONAL_API_KEY` (already used by the client portal); host from `SITE_ANALYTICS_HOST` (default `swftstudios.com`) | People who loaded pages with the snippet; top pages |
| KIOSK | Google Analytics Data API, `functions/_lib/google-analytics.js`, served by `GET /api/admin/kiosk` | See below | onlyatthekiosk.com only: visitors, visits, orders, shopping steps, sources and top pages, compared with the 30 days before |
| Google Analytics | Link only | — | swftstudios.com's own GA4 property is not read here |

### KIOSK in Google Analytics

Reads the "Only At The Kiosk Website" stream (`G-MCKHRGGYRJ`). The KIOSK site already sends the data. Connect it once:

1. In Google Cloud, pick or create a project and enable the **Google Analytics Data API**.
2. Under **IAM & Admin > Service Accounts**, create a service account, then **Keys > Add key > JSON**. If a Drive service account already exists (see "Project files and Google Drive"), reuse it. If Google says key creation is blocked by an organization policy, use a project that is not in the organization.
3. In Google Analytics, open the KIOSK property, **Admin > Property access management**, and add the service account's email as **Viewer**. Copy the number under **Property details > Property ID**.
4. In Cloudflare Pages (`swftstudios-website`) > Settings > Variables and Secrets, add `GOOGLE_SERVICE_ACCOUNT_JSON` as a **secret** (the whole key file) and `GA_KIOSK_PROPERTY_ID` (the number), then redeploy.

The card says which step is missing or wrong. Never commit the key or paste it in a chat.

## Projects tab

Lists every client project with its progress. **Open** shows milestones (change status inline, add, remove), client-visible updates, and private notes. **View as client ↗** opens `/portal/dashboard.html?preview=<projectId>`: the client dashboard rendered from `GET /api/admin/project?id=…&metrics=1`, the same view the client gets from `GET /api/portal/project`, with a banner. Admin notes are never part of that view.

Writes: `POST /api/admin/project` with `action` = `milestone_status`, `set_milestone_date`, `add_milestone`, `edit_milestone`, `move_milestone`, `reorder_milestones`, `delete_milestone`, `add_update`, `delete_update`, `rename` (admin session + same-origin).

### Default steps and project-specific steps

Every new project (created when a client pays) starts with the default steps in [`functions/_lib/default-steps.js`](../functions/_lib/default-steps.js): Initial call, Deposit paid (done), Design review, Build, Review & revisions, Final approval, Final payment (the balance is due before launch), Launch, 30-day support check-in. After the initial call, open the project and add what that client needs (for example "CMS connection") with **Add**; use **Edit** to change a step's title, description or date, **drag the grip** on the left of a card to reorder (tap a card to open its details) (or focus the grip and press the up/down arrow keys; the client's dashboard updates right away), **Remove** for steps that don't apply, and the status dropdown to check steps off. Choosing **Done** stamps today's date; use the calendar field next to it (**Completed on**) to set the real day. On steps that aren't done the same field sets a **Target date**. The client's dashboard shows these dates. Changing the default list affects new projects only.

Storage: migration `0004_project_progress.sql` (`project_milestones`, `project_updates`, `projects.name`, `projects.is_demo`). Before it is applied, the dashboard still loads; progress shows as unavailable.

## Websites tab

Every website SWFT Studios looks after (table `websites`, migration `0012_websites.sql`). Open one for a live preview at desktop or phone width and the way to edit it:

- **Click to edit** sites (listed in `EDITOR_SITES`, [`functions/_lib/site-editor.js`](../functions/_lib/site-editor.js)) get **Edit Website** and their photo library. The site's `project_id` must be the client's project id.
- Webflow sites open in the Webflow Designer (`webflow` = the site's short name). Shopify sites open Shopify.
- Everything else shows the live site only, until the editor is added to that site's own code.

The list is data in D1, not in this public repository. Add or hide sites in the tab. `review` sites wait under **Do these belong here?** with Keep and Hide. Hiding never touches the website itself.
Sites that refuse to be framed (`X-Frame-Options`, `frame-ancestors`) show a message instead of the preview.

## Updates and client notifications

Open a project (tap its card), write in **Post an update**, keep **Email the client** on, and post. The client sees it in their dashboard's Notifications tab (with an unread count) and gets an email unless they turned update emails off. Under each update you'll see `emailed`, `not emailed (opted out)`, `email failed` or `email not set up` (no `RESEND_API_KEY`).

## Email preferences

Every email to a person (not the team inbox) goes through `sendPersonEmail()` in `functions/_lib/email-prefs.js`, which applies their preferences and adds the footer and one-click unsubscribe headers. New code that emails a client or lead should use it, not `sendResendEmail()` directly. Preferences live in D1 `email_prefs`.

## Project files and Google Drive

Each project has a **Files** section (above private notes). Files you upload appear on the client's dashboard, and the client's uploads appear here.
They live in R2 (`swft-portal-files`) and are mirrored to Drive when Drive is connected:
1. In Google Cloud, create a service account, enable the Drive API, and create a JSON key.
2. In Drive, share your SWFT clients folder with the service account's email as **Editor**.
3. In Cloudflare Pages > Settings > Variables and Secrets add `GOOGLE_SERVICE_ACCOUNT_JSON` (the whole key file) and `DRIVE_ROOT_FOLDER_ID` (the folder id from its URL).
4. Click **Sync to Drive now** on any project to copy files uploaded earlier. Each project gets its own subfolder.
Pages must also have the R2 binding `FILES` pointing at `swft-portal-files` (already in `wrangler.pages.jsonc`; add it in Settings > Bindings if the dashboard manages bindings).

## Demo client project

`scripts/seed-demo-project.sql` creates client **elombekisala@gmail.com** with project "SWFT Studios website + content (demo)" (Website + Content Capture, active, analytics host swftstudios.com), six milestones (three done, one in progress) and three updates, dated relative to the day you run it. Re-running resets the demo only.

```bash
npx wrangler d1 migrations apply swft-portal --remote
npx wrangler d1 execute swft-portal --remote --file scripts/seed-demo-project.sql
```

Then sign in as the demo client once at `/portal/onboard.html` (email + a new password), and as the owner use **Projects → View as client**.
