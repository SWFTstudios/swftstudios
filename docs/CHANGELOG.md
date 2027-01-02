# Changelog

## 2027-01-02: Copy for owners people ask for by name

### Changed
- **Who the site speaks to**: a kind of person instead of an industry. "Owners people ask for by name" replaces "NJ and NYC contractors" on the home, about, pricing, services, work, contact, location and campaign pages, in the nav and in page descriptions. Contractors are now one example.
- **Jersey City first**: in person in Jersey City, North Jersey and New York City, remote anywhere.
- **Solo**: the site presents Elombe alone and speaks as "I". Case studies, blog posts and the tagline keep "we".
- **About**: has a short "Who I work with" section.
- **Growth guide**: an "I am the business" option.
- Prices, offers and design did not change.

## 2027-01-02: Simulated customers

### Added
- **Simulated customers** (`tests/customers/`): AI agents that each play one customer on the live site and report where they would book or leave. Nothing they do sends a lead, a booking or an analytics hit.

### Changed (from what the simulated customers ran into)
- **Growth guide**: a "Contractors & trades" option, two tap questions to start (the rest is optional), plainer question wording, an example result, a first result after five questions with "Stop here and see my plan", and a missed question now scrolls into view with the message under it. Wording lives in `data/growth-guide.json`; the PDF is rebuilt from it.
- **Free call pop-up** stays off `/growth-guide` and `/guide-worksheet`.
- **Phone layout**: project names in the Work list have a full column again, and the headline badge no longer covers "Get booked."

### Security
- `_redirects` sends internal files (`docs/`, `tests/`, `scripts/`, `migrations/`, `src/`, config files) to the home page. Pages ignores `.assetsignore`, so they were readable on the live site. New internal folders need a line there too.

## 2027-01-02: Easier to read, WCAG 2.2 AA

### Changed
- **The marker**: the glass boards, margin notes and workflow drawings are written in a rounder, heavier marker (`fonts/ShantellSans-SemiBold.woff2`, OFL), larger, with no ghost copy behind it. `~~problem~~` is a wavy pink line under the words, never through them.
- **Contrast**: small orange text uses `--swft-signal-text` (darker in light mode), text on orange is black, grey text is stronger, and the ocean scene has a shade behind its words.
- No text under 12px, one blue focus ring everywhere, and pages reflow at 320px and with wider text spacing.

### Added
- **Pause motion**: a button on the homepage video, on case study banners and in the footer. It stops the video, 3D water, carousel and loops, and is remembered (`html[data-still]`, `js/swft-nav.js`). New looping motion must check it.

## 2026-12-28: Google review requests

### Added
- **Paid in full** on a project (Admin > Projects): emails the client a thank-you, then the Google review ask minutes later, and one follow-up a week later. A final payment in Stripe does the same by itself.
- **Admin > Reviews**: the same thing for clients' businesses, each with its own Google link, name, wording and timing.
- **Ask for a review** (`/portal/reviews.html`): the private page where a client adds a customer after a job.
- How it works and how to set up a client: `docs/REVIEWS.md`. Needs migration `0015_reviews.sql` and the timer in `workers/reviews`.

## 2026-12-28: Client change requests

### Added
- **Request a change** (`/portal/request.html`): each website has a private link a client can open, say what to change and add photos. No password. Signed-in clients get a button on their dashboard.
- **Admin > Requests**: every request, its preview, before and after pictures, and the update email that goes to the client when Elombe presses send.
- New requests post to a Slack channel. How it works: `docs/CHANGE_REQUESTS.md`. Needs migration `0013_change_requests.sql`.
- "studios" in the logo is the brand orange (`#ff5a36`) everywhere: the client request page, client emails, the home-screen app icons (were pink) and the browser-tab icon (was the old blue one). Rebuild icons with `npm run build:icons`.

## 2026-12-28: Apps in the portfolio

### Added
- **Five web apps**, each with a case study: SWFT Snow (ski and snowboard simulator), Parlons, Learn Lingala, Green Zone and SWFT Real Estate. Covers are screenshots of the running apps; Green Zone shows demo data.
- **Our products** (`products.html`, `npm run build:products`): SWFT's six apps and two businesses, each with its case study and a button to open it. Linked from the work page, apps page, footer, site map and search.
- **KIOSK case study**, and a **SWFT businesses** filter on the work page with KIOSK and Roller Reels. `ownBusiness: true` or `ownProduct: true` in `data/portfolio-projects.json` sets the label, and the admin Websites tab reads the same list.
- Case studies of SWFT's own apps and businesses link to each other.
- **`npm run build:case-pages`**: add a project to `data/portfolio-projects.json` (and its lines to `data/case-cuts.json` and `data/case-studies-index.json`), then run this to create its page and refresh Previous / Next links, the work page, the apps page, site search and the site map.

### Changed
- The work page's "Apps" filter is now **Web apps** and **iOS apps** (Snooze Lane).
- Snooze Lane's case study now describes the real app (it said App Store). Roller Reels is described as SWFT's own business, not a client.
- Hamper is off the site (`public: false`). Its old case study address goes to Our products.
- The apps service page shows every app, grouped the same way. The apps campaign page shows four of them.

## 2026-12-27: Highlighter and notebook notes, site-wide

### Added
- **Notes sheet** (`.nb`): a dark glass note board with white marker writing with the problem crossed out, what we do highlighted, the result circled, and three things to try yourself first. On the homepage, every service page and every campaign page. Case studies show "Lessons you can use" on the same paper.
- **`data/notes.json`** holds the sheets plus the highlights and margin notes per page. `npm run build:notes` applies them; every page generator applies them too (`scripts/lib/notes.mjs`), so rebuilds keep the ink.
- **`~~crossed out~~`** joins `==highlight==`, `((circle))` and `__underline__`. Used in the problem / cut / outcome line on each case study (`data/case-cuts.json`) and on town pages (`data/locations.json`).
- **Just the highlights**: a button on case studies and blog posts that dims everything but the marks.
- Case studies end with "Do it yourself with these notes. Or we'll do it for you." and a "Get a project like this" button.

### Changed
- **Glass and neon**: the notes sheet is dark glass on steel mounts, handwritten in white marker (font replaced 2027-01-02), and stays dark in light mode. Each neon colour has one meaning on every page: pink strike = the problem, yellow highlighter = what we do, green circle = the result, blue underline = worth remembering.

### Fixed
- `js/case-study-scroll.js` rebuilt each paragraph as plain words, which erased every highlight, pen mark and link in the case study text. Marked-up text now fades in whole.
- Pen circles and underlines stopped partway on wide phrases; stroke length is now measured on screen. Circles that wrap onto two lines become underlines.
- "View Website" on case studies was black on black in light mode.
- Marks a visitor scrolled past quickly stayed undrawn.

## 2026-12-27: Say what hurts, watch the workflow get drawn

### Added
- **Workflow board** (`js/swft-workflow.js`, `css/swft-workflow.css`): pick or type a problem in "Tell us what you need" or in site search and the workflow that solves it draws itself in the SWFT Method shape (three things we start with, three steps, the result, the loop that keeps it working). Where a public case study covers it, the client's version draws first, then their name is crossed out and the boxes are rewritten for the visitor's kind of business. Under it: "Do it yourself, free" beside "Or have us do it". Nothing typed is sent anywhere. Reduced motion shows the finished drawing.
- **Workflows page** (`/workflows.html`, built by `scripts/build-workflows.mjs`): all of them in one place. Links can open one already filled in: `/workflows.html?who=coach#booking`.
- **`data/workflows.json`**: every workflow as data. Edit it, then `npm run build:workflows`. Client lines only restate the public case studies; a workflow with no case study says nothing about a client.
- `npm run test:workflows`, also run on every pull request.

## 2026-12-27: Faster pages, realistic 3D

Phone test (390px, slowed processor, 1.6 Mbps, local server without compression): homepage 2,750 KB to 760 KB before scrolling, first text 3.0 s to 1.8 s, fully loaded 10.7 s to 4.2 s. Pricing and Work no longer shift while loading.

### Changed
- **One stylesheet**: pages link `css/swft-site.css`, a flat, minified build of `css/swft-nav.css` and everything it imports. Edit the sources, then `npm run build:css`.
- **Fonts**: the handwritten font is split so a page fetches only the letters it uses (405 KB to 91 KB on most pages); the text font is preloaded, with an Arial fallback sized to match.
- **Pictures**: project thumbnails and the footer skyline come in phone sizes, and the footer photo loads as you get near it.
- **Scripts**: cart, search, finder and the call pop-up load after the page, or on the first touch (an early tap is kept and replayed). The hero video starts after the page has loaded. The 3D scene downloads only when a visitor scrolls toward it.
- **3D models rebuilt** (`scripts/blender/build-scene.py`): laptop with keys and trackpad, phone, film camera with ribbed rings and coated glass, curled prints, wire-bound calendar, wrapped sword. Soft shadow is path traced once in Blender (`images/scene/ao.webp`); grain, leather and brushed metal are drawn in the browser (`src/scene/surfaces.js`). Models use a small packed format (`models/swft-scene.bin`, read by `src/scene/model.js`).
- **Job photos** on the prints and laptop are Cycles renders of an example house, deck and fence (`scripts/blender/build-photos.py`), not client work.
- `_headers`: images and models are cached; the service worker keeps models too.

### Rebuild
- Photos: `python3 scripts/blender/build-photos.py`, then `npm run build:faces`. Models: `python3 scripts/blender/build-scene.py [--blend] [--slash]` (needs `pip install bpy pillow`), then `npm run build:motion`.

## 2026-12-27: The 3D river, page flow, and a cart for the current offers

### Added
- **3D homepage scene** (`src/scene/`, built to `js/swft-scene.js`): Three.js water with real waves and reflections, Manhattan on the horizon, and the pieces of a business modelled in Blender (`scripts/blender/build-scene.py`, output in `models/`). GSAP ScrollTrigger scrubs the preparation; the cut plays on its own. Fast motion is blurred like a film camera with a 180 degree shutter. Loads after the page is ready. Without WebGL 2, on low-memory devices, with data saver or reduced motion, the lighter scene from the entry below stays.
- **Page flow** (`src/motion.js`, built to `js/swft-motion.js`): Barba.js opens 16 main pages without a reload. The page is cut along the blade's line (a Blender render) and the next one is underneath. Scripts that set up a page listen for the `swft:page` event. Case studies, forms, portal and admin keep normal navigation.
- **"Tell us what you need"** (`js/swft-finder.js`, words in `data/needs.json`): on the homepage, the pricing page and inside site search. Plain words bring up the matching offers with the reason, the total and Add buttons. Nothing typed is sent anywhere.
- **Cart for the current offers** (`js/cart.js`): add, drop and swap Site Plans, suggested extras, monthly and one-time totals. These offers have no Stripe price, so the cart sends the list through `/api/contact` and charges nothing. Older packages still check out with Stripe.

### Changed
- Site search no longer lists the unpublished packages behind "Also available"; their links led nowhere on the pricing page.
- The free-call pop-up waits until the homepage scene is over, and stays off the cart.

### Rebuild
- `npm run build:motion` after changing `src/`. `python3 scripts/blender/build-scene.py --blend --slash` for the models and blade (needs `pip install bpy`). `npm run build:faces` for the pictures on the models.

## 2026-12-27: One cut (site-wide motion)

The idea in every animation: a long preparation, then one swift, precise cut that turns night into day.

### Added
- **Homepage scene** (`#how`, `css/swft-cut.css`, `js/swft-cut.js`): a contractor's scattered pieces line up as you scroll, then a half-second cut opens the finished business and the line "You dream it, we create it." The boards are illustrations, not a client. Without JavaScript or with reduced motion it is a plain before and after.
- **Water** (`js/swft-water.js`, small WebGL surface, no library): the scene floats on a dark river that calms as the pieces line up, and the cut opens onto blue ocean. Drawn only while on screen; lowers its resolution if frames are slow; plain color without WebGL; a still picture with reduced motion.
- **Skyline caption**: the hero video stays, with a line that says what it is (the view across the Hudson, Jersey City + New York City). The first-call steps run along a line that goes from choppy to calm.
- **Case studies**: problem, cut and outcome at the top of all 8 public case studies, with a before/after you can drag or move with the arrow keys. Words live in `data/case-cuts.json`; run `npm run build:cuts` after editing.
- **Page transition** (`css/swft-nav.css`): a blade crosses the screen and the next page opens along it. Chrome, Edge and Safari 18.2+; other browsers and reduced motion navigate normally. Off in the admin and client portal.
- Project cards on the homepage and `/work.html` grow into the case study's cover (`js/swft-page-transition.js`, which no page was using on its cards).

## 2026-12-15: Three offers for NJ/NYC contractors

### Changed
- Home page, `/pricing.html`, nav and service pages now sell three offers: Site Plan ($249/$449/$649 a month), Content ($995 Content Day or $1,500/mo) and Quick Wins ($350 Teardown, $1,200 landing page, $1,500 Launch Site), each with who delivers it and where.
- Founders (Elombe Kisala, Stephen Iezzi) shown on the home and pricing pages with who does what.

### Added
- `/also-available.html` for apps, CRMs, paid ads, tracking, live streaming and social management (quoted on request); `npm run build:offers`.

### Removed
- The package builder (`/build.html` now redirects to `/pricing.html`) and the $400 Website Only, $2,000/$3,000 Website + Content and Care plan pages (redirected; kept in data for existing clients).

## 2026-11-10: Search, filter and sort the admin project list

### Added
- Admin Projects list has a **search box** (project name, client email, package, site), **filter chips** with counts (All, Needs attention, In progress, Complete, Past due), a **Sort** menu (Recently active, Newest, Oldest, Most progress, Least progress, Name A–Z) and a **Hide demos** switch. Filter, sort and Hide demos are remembered on that device; the search clears on reload. A count shows "Showing 2 of 5 projects", and an empty result offers "Clear search and filters".
- **Needs attention** = payment past due, a step past its target date, or no update in 7+ days (finished and canceled projects excluded). The reason shows in red on the card, and the card gets a red edge.
- Each card shows when the project was last active (an update posted, a step completed, or the project edited). `/api/admin/overview` now returns `activityAt`, `lastUpdateAt` and `overdue` per project.

## 2026-11-10: Project updates notify clients; email preferences on every email

### Added
- **Admin Projects:** each project is a tappable card (name, client, progress, status). Tapping opens that project's own page (`#clients/<id>`, with **← All projects**). The **Post an update** box sits at the top with an **Email the client** switch (on by default). After posting you see whether the client was emailed, opted out, or email isn't set up; each update shows its email status.
- **Client dashboard tabs:** Overview and **Notifications**. Notifications lists every update from SWFT, newest first, with a red unread count on the tab and a "1 new update from SWFT →" link in the overview card. Opening the tab marks them read. Links in update emails open `#notifications` directly.
- **Update emails** to the client: subject "New update on <project>", the update text, and an Open your dashboard button. Clients can turn these off from the Notifications tab.
- **Email preferences for every person-facing email** ([`functions/_lib/email-prefs.js`](../functions/_lib/email-prefs.js), migration `0009_email_prefs_notifications.sql`). Categories: Project updates, Account and payments, Replies to your requests; plus the News and drops list. Every email carries an "Email preferences · Unsubscribe" footer and RFC 8058 `List-Unsubscribe` / `List-Unsubscribe-Post` headers. Page: `/email-preferences.html?t=<token>` (no sign-in, token only appears in that person's emails), with per-category switches and **Unsubscribe from everything**.
- Routed through it: portal invite (account), Growth Guide results (replies; the admin sees a clear message if the person opted out), contact/booking/audit/guide/checkout/build-request confirmations and the news confirm link (sent because the person just asked, but still with the footer). Team alerts to the SWFT inbox are unchanged. Cold outreach keeps its own unsubscribe and suppression list.
- Tests: `tests/admin/notify.test.mjs` (7).

## 2026-11-10: Client dashboard overview fits on one screen

### Changed
- Project, progress and billing are now one **overview card** at the top of the client dashboard: status, big percent, steps done, the current step ("Now: ...") and billing, all visible on a phone without scrolling. The header is compact on phones. Step timeline, files and site metrics follow below.

## 2026-11-10: Shared project files, mirrored to Google Drive

### Added
- **Project files** section in the client dashboard and in the admin Projects tab. Clients and SWFT both upload (drag and drop or Choose files, up to 25 MB each) and both see every file in the project, labeled by who sent it. Clients can remove their own uploads, never SWFT's; admins can remove any.
- Files are stored in a private R2 bucket (`swft-portal-files`, binding `FILES`) and indexed in D1 (`project_files`, migration `0008_project_files.sql`). Downloads go through the portal only (signed-in, same project), as attachments with `nosniff`. Executables, scripts, `.html` and `.svg` are refused.
- **Google Drive mirror** ([`functions/_lib/drive.js`](../functions/_lib/drive.js)): each upload is copied to `<root folder> / <project name> / <file>` using a service account. Until the secrets `GOOGLE_SERVICE_ACCOUNT_JSON` and `DRIVE_ROOT_FOLDER_ID` exist, files stay in R2 and show "Drive not connected yet"; the admin **Sync to Drive now** button mirrors everything not yet synced once it is set up. Failed copies are retried by that button.
- Endpoints: `/api/portal/files` (client) and `/api/admin/files` (owner). Tests in `tests/admin/files.test.mjs`.

## 2026-11-10: Pick the completion date with a calendar

### Added
- Admin step cards have a calendar field in the details dropdown: **Completed on** for a done step, **Target date** for any other. Marking a step Done stamps today; change the day with the calendar (no future dates; a done step must keep a date). The client sees that day ("Completed Nov 5"). New action `set_milestone_date { id, date }`, and `milestone_status` accepts an optional `completedOn`. A picked day is stored as noon UTC so it shows as the same day in every US and European time zone.
- Tests: picked date stored and shown to the client, date changed later, re-selecting Done keeps the date, future/impossible/malformed dates and clearing a done step's date rejected, undone clears the date, target date set and cleared, client and unknown-step handling.

### Changed
- **Edit** now asks for title and description only; dates are set with the calendar field.

### Fixed
- Client dashboard: a target date like 2026-12-01 showed as the day before in US time zones (a bare date was read as midnight UTC). Target dates now show the day that was picked.
- The admin card used to show a completion date only when the step also had a target date.

## 2026-11-10: Default project steps, step editing, billing label

### Added
- Every new client project now starts with the same default steps: Initial call, Deposit paid (starts done), Design review, Build, Review & revisions, Launch, 30-day support check-in. The list lives in `functions/_lib/default-steps.js`; editing it changes only projects created afterwards. Steps are copied in when the Stripe webhook creates the project (`seedDefaultSteps` in `functions/_lib/projects.js`), never twice, and a missing steps table never blocks account creation.
- Admin **Projects**: **Edit** a step (title, description, target date), move steps **up/down**, and a description field on the add-step form. New actions `edit_milestone` and `move_milestone` on `POST /api/admin/project` (admin session + same-origin, same as the others). Use it to add project-specific steps after the initial call, such as a CMS connection.
- Tests in `tests/admin/projects.test.mjs`: default steps on a paid checkout, retries don't duplicate, provisioning before migration 0004, custom tier, subscription vs one-time billing, edit/reorder/validation and client 403.

- **Final approval** and **Final payment** are now default steps between "Review & revisions" and "Launch", so clients know the remaining balance is due before the site goes live. (Existing projects keep their own steps; add them by hand in Admin.)
- Admin **drag to reorder**: each step card has a grip built into its left edge; click, hold and drag it, and the new order is saved and shows on the client's dashboard immediately. Keyboard: focus the tab and use the up/down arrow keys. New action `reorder_milestones { projectId, ids }` on `POST /api/admin/project`: the list must be exactly the project's current steps, otherwise 409 (a stale page can't half-apply an order).
- Tests: default order around Final payment; reorder saved and visible to the client; stale, duplicate, unknown and foreign id lists rejected; client and cross-origin writes refused.

### Changed
- Admin step cards are one uniform row each (grip, status dot, title, status pill, chevron, 56px tall at every width). Tap a card to open an animated dropdown with the description, date, status menu, Edit and Remove; open cards stay open after a save, and the in-progress step opens by default. On phones the dot carries the status (the label stays available to screen readers) so titles aren't cut off. Fixed the project card's grid column growing wider than the card on narrow screens (`.admin-project`).
- Client step cards: status is a pill pinned top-right (under the title on phones), with tighter padding on phones so titles don't break mid-word.
- Project steps are glass cards over a soft gradient (client dashboard and admin): translucent gradient fill, `backdrop-filter` blur, state-tinted borders (done = ice, in progress = signal glow). Falls back to a solid card without `backdrop-filter` or with reduced transparency, and has light-mode tokens.
- A checkout with no tier metadata (a custom Payment Link such as a proposal deposit) is now stored as tier `custom` and shown as "Custom project", instead of `unknown`. The invite email says "your project".
- Client dashboard billing card says **Payment received** for deposits and one-time payments. "Active subscription" is shown only when Stripe supplied a subscription id. The project view now includes `project.billing` (`subscription` or `one_time`).

### Security
- No new data exposure: the new fields are in the existing client-safe view, and the new write actions use the existing admin gate.

## 2026-11-04: Owner analytics, project progress, demo client

### Added
- Admin **Analytics** tab: 30-day traffic for swftstudios.com from Cloudflare (unique visitors, requests, page views, % cached, daily chart) and PostHog (visitors, page views, daily chart, top pages), with a plain note on what each source counts. New `GET /api/admin/analytics`, `functions/_lib/cloudflare-analytics.js`; PostHog metrics now include a daily series. Needs `CF_ANALYTICS_TOKEN` (secret) + `CF_ZONE_ID`.
- Admin **Projects** tab (replaces Clients & notes): progress per project; per project, milestones with inline status, client-visible updates and private notes; **View as client** opens the client dashboard in preview mode (`?preview=<id>`).
- Client dashboard: project name, progress bar, milestone timeline and "Latest updates from SWFT" (`GET /api/portal/project`).
- Migration `0004_project_progress.sql`; `functions/_lib/projects.js`; `POST/GET /api/admin/project`. Worker routes the new endpoints to the same handlers.
- `scripts/seed-demo-project.sql`: demo client elombekisala@gmail.com with an in-progress project. Docs in `docs/ADMIN_DASHBOARD.md`.
- Tests: `tests/admin/projects.test.mjs` (seed idempotent, client never sees admin notes, preview == client view, admin-only writes with same-origin, overview works before 0004, Cloudflare parsing/errors).

## 2026-11-04: Sourced blog data + two analytics guides

### Changed
- Every number in the five blog snapshots now says what it measures, who measured it and when, with a link (`.bs-snap` in `css/mono.css`). Each post ends with a "Sources and how we use them" section.
- Claims we could not trace to a credible source were replaced or removed: "40.6% of marketers" (now BrightEdge 68%, June 2025), "1.9x more likely if updated within 60 days" (now Ahrefs' 25.7% fresher, 17M citations), "250+ reviews for top-3 listings" (now BrightLocal: 47 on average), "84% trust reviews like personal recommendations" (now 49%, BrightLocal 2026, with a note that 84–88% is a decade-old figure), "31% conversion lift", "Up to 90% production time reduction", "40–60% of informational searches show AI Overviews" (now Ahrefs: 12.8%+ of all searches by volume). Unsupported lines in the copy ("highest ROI", "outperforms", "drives more actions than the homepage") were rewritten.
- The "2–5 new reviews a month" line is labelled as SWFT's working benchmark, not an industry statistic; "40 to 60 words" is labelled a rule of thumb.

### Added
- `/blog/google-analytics-metrics-explained.html`: what sessions, active users, new users, engagement rate and time, key events, revenue and landing pages mean in GA4 (per Google's help pages), where each misleads, a table of which numbers matter by industry, and how SWFT reads a client's report every month.
- `/blog/see-your-website-analytics.html`: Tag Manager vs. GA4 (there is no "GTM analytics plugin"; data lives in GA4), and four ways for a client to see their numbers: GA4 Viewer access, a Looker Studio dashboard, the SWFT client dashboard, and a monthly three-moves report.
- Blog articles are wider: the text column went from 48rem (270px on phones) to 65rem, and only the outer page gutter is kept (`css/mono.css`).
- Both are in `data/case-studies-index.json` (blog listing), `data/blog-posts.json` and `sitemap.xml`.

## 2026-11-04: Notebook annotations on the blog

### Added
- All five blog posts (`blog/*.html`) carry the same annotations as the case studies (`css/annotate.css`, drawn in by `js/annotate.js`): ice highlights on the takeaways, signal underlines, a pen circle on the snapshot stat that matters most, and two handwritten Listomania notes per post beside section headings (35 marks, 10 notes). The posts are hand-written HTML, so the marks live in the article markup itself; add more with `<mark class="an an-hl">`, `<span class="an an-ul">`, `<span class="an an-circle">` and `<p class="an-note" role="note">` after an `<h2>`.

## 2026-11-04: Legible accent words and a new "How it works" walkthrough

### Changed
- Accent words ("Repeat.", "booked.", ...) now use **Listomania One** like the logo and notes (Skylight Graffiti is still registered but unused). `js/mono.js` wraps each accent word in one span instead of one per letter: per-letter spans broke the fonts' contextual letter shapes, which is what made "Repeat." read as "RepeaT.".
- "How it works for…" redesigned (`css/flow.css`, `js/swft-flow.js`, markup from `build:services`): a rail of numbered steps on the left, each with a signal-orange progress line, and one large moment card on the right with an outlined ghost number. Industry tabs are underlined text. Phones get a row of numbered steps above the card.
- Every card has **Why it matters**: tap/click opens an ice note explaining what the step is worth to the business (`why` in `data/services.json`; the build fails if one is missing).
- Plays itself: each step runs ~5s, then the next industry, until the visitor picks a tab or step. Pauses while hovered, focused, while a note is open, off screen or in a background tab, and has a Pause/Play button. Reduced motion: no autoplay.
- Industries: Professional services, E-commerce, Restaurants, Community & events (was Home services, Restaurants, Retail, Churches). The Reminders & reviews step has a star icon.

## 2026-11-04: Listomania logo and a quieter accent palette

### Changed
- Logo and footer wordmark: "studios" is now handwritten **Listomania One** (was Skylight Graffiti), in the signal color. Footer size 0.5em, fits 390–1920px.
- New accent palette, "sophisticated chaos": tokens in `css/mono.css` `:root`.
  - `--swft-signal: #ff5a36` (warm energy): logo "studios", pen circles/underlines, handwritten notes, the notification badge, sidebar badges, the strategy pop-up's live dot.
  - `--swft-ice: #c3cdfa` (cool, techy): the highlighter (dark text on top), "How it works" checks, pop-up highlights.
  - `--swft-sand: #e9d3a6` (quiet neutral): only in the accent-word click cycle.
- Replaced the neon pink, lime, red and green everywhere. Accent-word clicks cycle white → signal → ice → sand; the five-click burst rolls the same palette.
- The pen SVGs in `css/annotate.css` hard-code `%23ff5a36` (data URIs can't read CSS variables); change it there too if the signal color changes.

## 2026-11-04: Notebook annotations (Listomania)

### Added
- [`css/annotate.css`](../css/annotate.css) + [`js/annotate.js`](../js/annotate.js): marks that look like someone annotated the page. `<mark class="an an-hl">` lime highlighter, `.an-circle` pink pen circle, `.an-ul` pink pen underline, `<p class="an-note" role="note">` handwritten note in **Listomania One All Caps**. Each draws in as it scrolls into view (staggered); no-JS and reduced motion show them drawn. Loaded on every page through `css/swft-nav.css`; the script only loads where marks exist.
- Case studies: `scripts/lib/case-study-copy.mjs` renders `==highlight==`, `((circle))`, `__underline__` in the copy fields and a per-section `notes` object (`glance`, `challenge`, `approach`, `built`, `takeaways`). All 14 projects in `data/portfolio-projects.json` are annotated (81 marks, 23 notes) on the insights a skimmer would want: the problem, the move that solved it, the lesson. Rebuild with `node scripts/update-case-study-copy.mjs`.
- Headlines and leads: homepage hero ("strangers into regulars"), SWFT meaning, "Grow." circled; services, about and work page leads; one key promise in each service page intro (`data/services.json` leads).

### Fixed
- `css/swft-fonts.css` imported `listomania.css` after other rules, which browsers ignore, so Listomania never loaded. The `@import` is now first.

## 2026-11-04: Add Listomania font files
- Added Envato **Listomania** web fonts under [`fonts/listomania/`](../fonts/listomania/) (regular + oblique `.woff2`).
- Registered `@font-face` + CSS variables in [`css/listomania.css`](../css/listomania.css); imported from [`css/swft-fonts.css`](../css/swft-fonts.css). **No site text styles changed.**

## 2026-11-03: Graffiti accent word in Skylight Graffiti

### Changed
- The accent word (`.mf-script`, `.ps-accent`), the footer wordmark's "studios" and the logo's "studios" use **Skylight Graffiti** (RVQ). Converted from the licensed `.otf` to `fonts/SkylightGraffiti.woff2` (50 KB) and `.woff`; `@font-face` in `css/swft-fonts.css`, `--mf-graffiti` in `css/mono.css`. Graflo (tried first) was removed. The swash & ornament companion font is not used.
- Accent word: white (`--mf-accent-color: #ffffff`), no glow, 0.76em of the headline (the font is tall), thickened with a stroke in its own color and tucked slightly over the end of the word before it, with a thin dark cut line so it reads as a paint layer. `js/mono.js` (`markLineStarts`) drops the overlap when the word starts a line. Clicks still cycle colors; the five-click rainbow no longer glows.
- Logo and footer wordmark "studios": cinematic red (`--sn-neon-red: #ff3b30`), no glow, raised a little and tucked over the T of "SWFT". Footer size 0.56em, fits 390–1920px wide.

### Notes
- Only web formats are published; the desktop `.otf` is not in the repo. The font's embedding flag is "preview & print", so web use must be covered by the Skylight Graffiti licence.

## 2026-11-04: Stripe payment links live for all 25 packages

### Added
- 22 live Stripe payment links on the EK Web Development account (`acct_1FKOZ3AF4d9gCyuN`), recorded in `data/stripe-catalog.json`. Every package except App MVP can now be booked online: pay in full, a 50% deposit, or monthly. Each link collects phone and business name, emails a receipt or invoice (deposit invoices note the balance and the refund policy), tags `metadata.tierId` and redirects to `/book/thank-you.html`.
- Booking pages for all 25 packages, listed in both sitemaps.

### Changed
- The 3 links that were already correct (GBP Content Refresh, Content + Growth Retainer, Full Growth Partner) now redirect to the thank-you page instead of `/portal/onboard.html`. Portal access still comes from the welcome email.

### Removed
- Deactivated the old $800 Website Only, $2,000 Website + Content Capture and $3,000 Website + Extended Content links. Anyone opening them is pointed to the pricing page.

## 2026-11-04: Online payments for every package (pay in full, deposit, monthly)

### Added
- Every offer in `data/pricing.json` now has a `pay` setting. Under $1,000 is **pay in full**, $1,000 to $3,000 is a **50% deposit** with the balance invoiced before delivery, monthly plans are **subscriptions**, and App MVP stays quote-first. See `docs/PAYMENTS.md`.
- `npm run stripe:sync` (`scripts/stripe-sync.mjs`) creates the Stripe product, price and payment link for each offer and records them in `data/stripe-catalog.json`. It redirects to the thank-you page, collects phone and business name, sends a receipt or invoice and sets `metadata.tierId`. When an amount changes, it deactivates the old link. `--dry-run` shows the plan.
- `npm run build:payments` turns the catalog into booking pages. A package only shows "Pay" when its link charges exactly the right amount.
- The thank-you page leads with "Book your kickoff call".

### Changed
- One server catalog: `functions/_lib/stripe-tiers.js` reads `data/pricing.json`. The hardcoded copies in `src/worker.ts` (unused) and `src/portal-handlers.ts`, and the old `STRIPE_PRICE_*` vars in both wrangler configs, are removed. Env overrides: `STRIPE_PAYMENT_LINK_<OFFER_ID>` and `STRIPE_PRICE_<OFFER_ID>`.
- Website + Content Capture and Website + Extended Content now take a 50% deposit ($1,000 and $1,500). Their old full-price links ($2,000 and $3,000) no longer show, and they're quote-first until `stripe:sync` creates the deposit links.

## 2026-11-04: Desktop web app layout

### Added
- **Desktop sidebar (1100px and up)** replaces the top bar, app style (`js/swft-app.js`, `.sd` styles in `css/swft-nav.css`): logo and a collapse button; Home, Services (expands to Build / Grow / Automate with every service and its starting price, open on service pages), Work, Pricing, About, Blog, Films and Contact with icons; a **Workspace** section for clients (My project) and admins (My project, Admin); then **Book a call** and an account card (avatar, email, role and project, or "Log in / or sign up" for guests).
- The account card opens the same account sheet as on phones, shown as a popover next to the sidebar.
- The sidebar collapses to icons (76px); the choice is remembered in this browser.
- Phones: the menu button moved from the top-right corner to the bottom-right of the tab bar (thumb reach). It opens the menu and turns into Close; the tab bar stays above the open menu. Tabs are now Home · Services/Project/Admin · Book · Log in/Account · Menu (Work is in the menu).
- Page heroes start higher with no top bar to clear.

- Menus no longer show prices (phone menu, desktop mega-menu and sidebar). Starting prices stay on the service pages, `/services.html` and `/pricing.html`. On phones the menu drops its big "Book a free strategy call" button, since Book is already in the tab bar and the menu header, so the menu fits above the tab bar.

### Fixed
- The owner email (`elombe@swftstudios.com`) is always an admin. `ADMIN_EMAILS` now only adds admins. Before, setting it replaced the owner, so the owner logged in as a plain member and landed on the client dashboard instead of `/admin/`. Tablets (761–1099px) keep the top bar and slide-over menu; phones keep the bottom tab bar.

## 2026-11-04: Mobile web app for guests, members and clients

### Added
- **Installable app.** `manifest.webmanifest` (name "SWFT Studios", standalone, black theme, shortcuts to Services, Pricing, My dashboard and Book a call), home-screen icons in `images/app/` (`npm run build:icons`), and `sw.js`: public pages, CSS/JS and images work offline after a visit; `/api/`, `/portal/`, `/admin/` and `/account.html` are never cached; `/offline.html` when there's nothing to show. Head tags (manifest, theme colour, Apple web-app tags, `viewport-fit=cover`) are added on every page by `js/swft-app.js`.
- **Bottom tab bar on phones** (`js/swft-app.js`, styles at the end of `css/swft-nav.css`, ≤760px only). Tabs follow who is signed in (`GET /api/portal/me`, cached in sessionStorage):
  - Guest: Home · Services · **Book** · Work · Log in
  - Member (signed in, no project): Home · Services · **Book** · Work · Account
  - Client (has a project): Home · Project · **Book** · Services · Account
  - Admin: Home · Admin · **Book** · Project · Account
- **Account sheet** (slides up from the Account tab, swipe down to close): guests get Log in / Sign up, Free Growth Audit and Pricing; signed-in people see their email, a Member / Client / Admin badge, project name and status, shortcuts (My project, Admin dashboard, Account & email updates, Book a call) and Sign out. "Install the SWFT app" appears when the browser offers it (Android/Chrome) or as Add-to-Home-Screen steps on iPhone.
- Phone menu's "Log in" button becomes "My project" for clients and admins, "Account" for members.

## 2026-11-04: Services reorganized into Build / Grow / Automate

### Changed
- Services follow the SWFT motto: **Build = Get seen** (Websites, Mobile & Web Apps, Custom Software & CRMs), **Grow = Get chosen** (Paid Ads & Marketing, Content & Creative), **Automate = Get booked** (Automations, Tracking & Reporting). Same order on the homepage rows, `/services.html`, the pricing page tabs, service pages, the desktop mega-menu and the phone menu (`js/swft-nav.js`).
- Every service shows a starting price (`startingAt` in `data/services.json`) instead of dollar-sign investment levels: Websites $400, Apps $1,500, Software $1,500, Marketing $400, Content $350, Automations $750, Tracking & Reporting $500.
- **Website Only is now $400 for up to 5 pages with base features** (was $800 for up to 3). It is quote-first: the old $800 Stripe Price/Payment Link were removed from the defaults (`functions/_lib/stripe-tiers.js`, `src/portal-handlers.ts`, `src/worker.ts`) and `/book/website-only.html` redirects to `/pricing.html#website-only`. To sell it online again, create a $400 Price + Payment Link in Stripe and add them back.
- `data/pricing.json` categories are now `build` / `grow` / `automate` (were `digital` / `visual`; old `#digital` / `#visual` links still open the right tab). Lead Follow-up moved from Marketing into a new Automations service with a new **Automation Care** plan ($250/mo).
- New page `/analytics.html` (Tracking & Reporting).
- Phone menu redesigned (full screen on phones): header with logo, "Book a call" and close; **Services** with Build / Grow / Automate tabs (motto under the tabs) showing each service as an icon row with its short line, starting price and chevron; **Company** as a two-column grid of icon tiles (Work, Pricing, About, Blog, Films, Contact); then "Book a free strategy call" plus Free Growth Audit and Log in. Fits one screen from iPhone SE up; the tab for the current service page opens first. Locations stays in the footer.

### Removed
- AI Employees: `/ai-employees.html` deleted and 301-redirected to `/automations.html`; removed from menus, contact form, flow section ("Get booked" stage now links to Automations) and sitemap.

## 2026-11-04: Live-site fixes (sign-up, admin on the Worker, homepage services)

### Fixed
- Sign-up said "Sign-up isn't available right now": it required `SESSION_SECRET`, which the serving environment doesn't have. Unsubscribe links now use the subscriber's random 96-bit id (sent only to that subscriber) instead of an HMAC, so sign-up needs only `DB` and `RESEND_API_KEY`. Links are `account.html?unsubscribe=<id>`; one-click `POST /api/subscribe/unsubscribe?id=`.
- Worker (`src/worker.ts`): `/api/portal/me`, `/api/portal/login` and `/api/admin/overview|emails|notes` now run the same handlers as Pages (`functions/`). The Worker's older copies had no `isAdmin`, so the owner landed on the empty client dashboard and the admin dashboard had no data on the Worker.
- Chrome/Safari autofill no longer paints form fields light blue (`.mf-field input:-webkit-autofill`).
- Footer: the "Booking now · Next opening …" pill moved under the footer buttons; it ran off the right edge in the narrow "Say hi" column.

### Changed
- Homepage services: "Build. Automate. Grow." with the seven services as numbered rows linking to their pages and showing the investment level (generated by `build:services`, `svc:rows`). The old Digital/Visual list is gone from the homepage (still on `/services.html` under the published packages).
- Client dashboard with no project: friendlier copy plus "Book a free strategy call", "See services" and "Email preferences".

## 2026-11-04: Google Analytics 4 on every page

### Changed
- `js/swft-analytics.js` now loads the Google tag `G-F2BXR858CL` (GA4 stream "SWFT Studios") by default. Before, GA4 only loaded if a page set `SWFT_GA_ID` or `meta[name="swft-ga-id"]`, and none did. Override per page with either; `window.SWFT_GA_ID = ""` turns it off. Skipped on `/admin/` and `/portal/`, and skipped if another `gtag.js` is already on the page.
- `js/swft-nav.js` loads `swft-analytics.js` on any page that doesn't link it (case studies, blog posts, Films, 404 and older templates were untagged), so PostHog and GA4 now cover the whole site.

## 2026-11-03: Notification badge, carousel swipe fix, account page

### Changed
- Accent word: the graffiti paint drips are gone (`addDrips` and `.mf-drip` removed). Click colors and the five-click rainbow stay.
- Homepage hero: "booked." has a red "1" unread-notification badge (`[data-mf-notify]`, `js/notify-badge.js`, loaded by the nav only where the marker exists). Clicking it opens a pop-up with a phone-style notification ("New customer booked…", "New order · $480", "New lead from your website", in turn) and "Imagine that was a new customer." leading to the free Growth Audit. PostHog: `notify_badge_open`, `notify_badge_audit_click`. The strategy-call pop-up waits while it is open.
- 3D project carousel (`js/project-carousel.js`): dragging was backwards (cards moved against the finger); it now follows the pointer 1:1 (degrees per px from the ring radius), with a smoothed, capped fling and no fling if the finger stopped before lifting. The arrows and idle drift now turn the same way (next = the card on the right comes forward). Page scroll no longer spins the ring. The dark overlay is gone: no vignette, no per-card dimming, and only a light shade under each card's name.
- Nav: "Log in" next to Contact (desktop) and "Log in / Sign up" in the phone menu; footer "Client portal" now points to `/account.html`.
- Cache-busting versions on `swft-nav.css` / `swft-nav.js` bumped site-wide.

### Added
- [`/account.html`](../account.html): "Get the drops" email sign-up (new films & videos, blog posts & guides, new products & offers) next to the client log-in (`/api/portal/login`; shows "Open my dashboard" when already signed in).
- Email updates list with double opt-in: `POST /api/subscribe`, `POST /api/subscribe/confirm`, `POST /api/subscribe/unsubscribe` (Pages Functions in `functions/api/subscribe/`, same handlers routed in `src/worker.ts`). Logic in `functions/_lib/subscribers.js`; details in [`EMAIL_UPDATES.md`](EMAIL_UPDATES.md).
- Migration `0003_subscribers.sql` (apply to `swft-portal`). `npm run test:subscribe` (8 tests over the real migrations).

### Security-impacting
- Sign-up requires a same-origin `Origin`, has a honeypot, never reveals whether an address is already listed, and sends at most one confirm email per address per 5 minutes. Confirm tokens are random, stored as SHA-256, single-use, 7-day expiry. Unsubscribe links are HMAC-signed with `SESSION_SECRET`. Confirm/unsubscribe run from the page (POST), so mail scanners that pre-open links can't act on them; the token is removed from the address bar afterwards.

### Not built yet
- Sending the update emails themselves (new film/post/product broadcasts) and a subscriber list in `/admin/`. Every broadcast must include `unsubscribeUrl()` and the `List-Unsubscribe` headers.

## 2026-11-03: Services restructured as Build / Automate / Grow

### Added
- Seven service pages generated from [`data/services.json`](../data/services.json) by `npm run build:services` ([`scripts/build-service-pages.mjs`](../scripts/build-service-pages.mjs)): `/software.html` (custom software & CRMs), `/apps.html` (mobile & web apps), `/websites.html`, `/ai-employees.html`, `/automations.html`, `/marketing.html` (paid ads, SEO, AI search), `/content.html` (photo, video, social, live). Each has outcomes, what's included, four steps, an investment level ($ to $$$$) with the published packages from `data/pricing.json`, FAQ, related services and `Service` / `FAQPage` / `BreadcrumbList` JSON-LD.
- Services mega-menu in the shared nav (`js/swft-nav.js`): Build / Automate / Grow columns with icons and a "Not sure where to start?" footer row. Opens on click or hover, closes on Escape, an outside click or tabbing away. Phones get a Services accordion in the slide-over menu. The nav's right side is now Contact + "Book a call" (Cal.com). The footer has a Services column.
- Free strategy call pop-up (`js/strategy-call.js`, loaded by the nav): shows after 40s or on desktop exit intent, never on contact/booking/audit/portal/admin pages. "Maybe later" snoozes it 7 days, booking 60 days (localStorage, fails safe). `?strategy=1` forces it open. Sends `strategy_popup_shown` / `strategy_popup_click` to PostHog when it is loaded.
- `/pricing.html`: "What each service costs" cards (investment level, what's included, Get a quote) above the existing packages.
- `css/services.css` (`.sv-` components).
- "How it works for…" walkthrough of the SWFT Method (Strategic Workflows Facilitating Transformation) on the homepage (`#process`) and `/services.html` (`#method`), replacing the static five-step lists. Industry tabs (Home services, Restaurants, Retail & e-commerce, Churches) each follow one customer through five stages: Get seen (ads & content) → Capture (website) → Convert (AI employee) → Nurture (automations) → Repeat (custom software). The line fills node by node, upcoming cards stay blurred until reached, then the next industry plays; auto-advance stops once a visitor picks a tab. Plays only on screen; reduced motion shows every step done. Data: `flow` in `data/services.json`; markup from `build:services`; `js/swft-flow.js`, `css/flow.css`. Every card is in the static HTML for crawlers and no-JS visitors.

### Changed
- `/services.html`: new hero and Build / Automate / Grow cards; the priced package list stays below.
- Contact form service chips now match the seven services. `?service=` accepts the new slugs and the old pricing ids.
- `_redirects`: `/websites` and `/apps` no longer redirect (they are service pages again); `/tools` now goes to `/automations.html`.
- `sitemap.xml` lists the seven pages.

### Notes
- Investment levels and the "price notes" for Custom Software and AI Employees are editorial placeholders in `data/services.json`; adjust and rebuild.

## 2026-11-03: Bold, funky accent word

### Changed
- The accent word in headlines (`.mf-script` on Mono pages, `.ps-accent` on booking pages) keeps the logo's pen script but is now bold (a stroke in its own color; the font has no bold weight), in one color set by `--mf-accent-color` in `css/mono.css` (hot pink by default).
- Funky: `js/mono.js` (`initAccent`) gives each letter its own tilt and lift, and the letters pop in with a bounce when the word scrolls into view. Hovering wiggles them.
- Graffiti paint drips: 2-3 per word hang from the bottom of a letter's stroke (baseline measured in the browser; letters with tails never drip) and run down after the pop. They take their letter's color, so they follow click colors and the rainbow.
- **Click** the word to cycle its color. **Five clicks within ~1.8s** sets off a rainbow that rolls across the letters, each letter glowing in its own color and hopping, then it settles back to the color it had before the burst.
- The footer "SWFT studios" wordmark is unchanged.

### Notes
- Reduced-motion users and no-JS visitors get the static bold word. Clicking still changes color with reduced motion (no rainbow). The click is mouse/touch only and skipped when the word is inside a link or button.

## 2026-11-03: Outreach slice 3, Claude drafting + approval page

### Added
- `score-and-draft` cron (`30 6 * * *` UTC): Claude (`claude-opus-5-5` by default, `CLAUDE_MODEL` to override) writes a short first-contact email for the best scored leads until the approval queue holds tomorrow's send cap plus 5. Structured output via the official SDK; every draft is machine-checked (no links, no claims of calls or tests, every number must appear in the lead's facts) and retried once before the lead is parked as `draft_failed`.
- Password-protected approval page at `/approve` on the outreach Worker: review facts, edit, approve or reject. PBKDF2 password hash, signed 12-hour `SameSite=Strict` session, per-IP login rate limit (KV), CSRF token plus same-origin check on every POST, escaped output, strict CSP. Approving re-checks the suppression list.
- `scripts/hash-approval-password.mjs` makes the `APPROVAL_PASSWORD_HASH` secret value.
- [`docs/OUTREACH.md`](OUTREACH.md): flow, setup, security notes. `workers/outreach/package.json` holds the SDK and `zod` so the marketing site stays dependency-free.
- New secrets: `APPROVAL_PASSWORD_HASH`, `SESSION_SECRET`, `ANTHROPIC_API_KEY`.

### Not built yet
Resend send job, reply handling, daily digest. Approved drafts wait in the queue.

## 2026-11-02: Owner admin dashboard (`/admin/`)

### Added
- [`/admin/`](../admin/index.html): private dashboard for the site owner with Overview, Clients & notes, Outreach, Emails and Blog tabs. Details in [`ADMIN_DASHBOARD.md`](ADMIN_DASHBOARD.md).
- `GET /api/admin/overview`, `GET /api/admin/emails`, and `GET/POST/DELETE /api/admin/notes`, gated by a portal session whose email is on `ADMIN_EMAILS` (default `elombe@swftstudios.com`).
- Migration `0002_admin_notes.sql` (`admin_notes`, apply to `swft-portal`).
- `npm run build:blog-index` writes `data/blog-posts.json`; `npm run test:admin`.

### Changed
- Sign-in redirects admin emails to `/admin/`; `/api/portal/me` returns `isAdmin`; the client dashboard forwards admins to `/admin/`.
- `robots.txt` disallows `/admin/` and `/portal/`; `_headers` sets `no-store` and `noindex` on admin pages and APIs.

### Security-impacting
- Admin access is decided server-side per request, writes require a same-origin `Origin`, and rendered text uses `textContent` (no HTML injection from notes or lead data).

## 2026-11-02: Outreach Worker, slice 1 (`workers/outreach/`)

### Added
- New Worker `swft-outreach` ([`workers/outreach/`](../workers/outreach/)) with its own D1 (`swft-outreach`) so cold-email data never touches the portal database. Schema in [`migrations/0001_init.sql`](../workers/outreach/migrations/0001_init.sql): leads, drafts, sends, replies, suppressions (hashed), settings, runs.
- Pure logic with tests (`npm run test:outreach`): lead scoring with stored reasons, warmup cap (20/35/50 per day), America/New_York send-window guard (cron is UTC, DST-safe), auto-pause thresholds, HMAC-signed unsubscribe tokens, CAN-SPAM footer and RFC 8058 `List-Unsubscribe` headers, business-email discovery (generic mailboxes on the business's own domain only).
- `GET/POST /u/:token` unsubscribe route that writes the suppression list and cancels pending drafts.
- Security-impacting: all secrets are Wrangler secrets (names listed in `wrangler.jsonc`); `DRY_RUN=1` by default.

### Added (slice 2: Places pull + email discovery)
- `places-pull` cron (`0 6 * * *` UTC): one Google Places (New) text search per day, rotating through `TARGET_CITIES` (max 2 pages / 40 results), stored in `leads`. Dedupe by `place_id`, then by normalized phone or website host so branches of one company are not contacted twice. Known leads are refreshed, not duplicated.
- Email discovery for up to 20 new leads per run: fetches the business's own homepage, `/contact`, `/contact-us` (8s timeout, 500KB cap, identifying User-Agent), takes only a generic mailbox (info@, office@, ...) on the business's own domain, and records the source URL. Social/directory "websites" (Facebook, Yelp, Angi, ...) are never scraped. Leads with no address become `no_email` and are never emailed.
- Booking-link detection (Calendly, Housecall Pro, Jobber, "book online", ...) feeds the score; suppressed addresses become `suppressed` at discovery time.
- Places terms: leads that were never drafted are deleted 30 days after their Places data was fetched (`purgeStale`); only `place_id` is kept long-term for contacted leads.
- Migration `0002_lead_host.sql` adds `website_host`. Tests run the real migrations through a D1 shim over `node:sqlite`.
- Needs the `GOOGLE_PLACES_KEY` secret; without it the run is recorded as failed in `runs`.

### Not built yet
Claude drafting, approval page, Resend send, reply handling. The other cron jobs still record "not implemented" in `runs`.

## 2026-10-27: Mono redesign (dark, Monoform-style)

### Changed
- Whole site moved to a dark, monochrome Mono design system ([`css/mono.css`](../css/mono.css)): huge tight Inter Tight headlines, Space Mono `(labels)`, one handwritten accent word per headline (Nanum Pen Script, self-hosted as "SWFT Script"), white pill buttons. The blue accent is gone; white is the only accent.
- New headline and tagline everywhere: **Get seen. Get chosen. Get booked.** The five SWFT Method stages are renamed to match (Get seen, Get chosen, Get booked, Get them back, Put it on repeat).
- New shared nav (Home, Work, Services, About, Blog, Contact + "Start a project") and a big footer with a "Let's get you booked" CTA, injected by `js/swft-nav.js`.
- Homepage rebuilt: hero with a live **Booking now** pill, a 3D project carousel (drag, swipe, scroll, arrow keys; filter chips by category; front card opens its case study), services list with starting prices from `data/pricing.json`, numbers, process, testimonial, Growth Audit band and FAQ.
- Contact form rebuilt with service and budget chips; same fields and `/api/contact` payload.
- Services, About, Work, Blog, Pricing, 404 rebuilt or restyled; every other page (case studies, guides, films, Growth Audit, booking, locations, portal, site map) picks up the new chrome and shell styles.

### Added
- `GET /api/availability` ([`functions/api/availability.js`](../functions/api/availability.js)): next open slot on cal.com/swftstudios/swft-meeting from the Cal.com v2 slots API, cached 15 minutes. Booking pills show "Booking now · Next opening Thu Oct 30". Optional `CAL_API_KEY`, `CAL_USERNAME`, `CAL_EVENT_SLUG`. Tests: `npm run test:availability`.
- `npm run build:mono` ([`scripts/build-mono-sections.mjs`](../scripts/build-mono-sections.mjs)) writes the project tiles, filters, Work index, services lists and blog cards from JSON.
- `/blog.html` and `/blog/<guide>.html` for the five 2026 marketing guides.

### Renamed (301s in `_redirects`)
- `team.html` → `about.html`, `case-studies.html` → `work.html`, `website-pricing.html` → `pricing.html`, `case-study/<guide>.html` → `blog/<guide>.html`, `video-gallery.html` → `visuals.html`, `cube.html` → `work.html`.

### Removed
- Old homepage experiences and their assets (ocean hero, SWFT cube, city, letter cube, problem tabs, work stack, services slider), the old case-studies hub scripts and the video gallery.

## 2026-10-08: Built By Me EZ case study and homepage Digital feature

### Changed
- Homepage **Our Services**: on phones and tablets, Digital and Visual now each stay open for 7 seconds before the next one opens (was 3). Set by `data-interval="7000"` on the services block in `index.html`.
- Homepage **Our Services** → Digital now features Built By Me EZ instead of Thyme & Table (image, name and link in the desktop panel and the phone card). Thyme & Table still appears elsewhere on the homepage.
- [Built By Me EZ case study](../case-study/built-by-me-ez.html) rewritten around the booking funnel: Omar's website takes personal training clients from Instagram to booking him directly, with Stripe secured payments; a custom Cal.com integration lets clients book one or multiple sessions on a calendar; Omar and his clients get timely notifications of dates booked and payments sent; his calendar stays booked on autopilot so he can focus on each client. The site also sells Omar's online training courses, which the case study covers alongside the booking funnel. Copy lives in [`data/portfolio-projects.json`](../data/portfolio-projects.json); page and hub card regenerated with `node scripts/update-case-study-copy.mjs`.

## 2026-10-08: Blurred Lines Entertainment case study and homepage feature

### Changed
- Homepage **Our Services** → Visual now features Blurred Lines Entertainment instead of Roller Reels (image, name and link in both the desktop panel and the inline phone card).
- [Blurred Lines Entertainment case study](../case-study/blurred-lines-entertainment.html) rewritten around what was actually delivered: wedding video that captures the energy Yanko brings and helps couples know they want to book him; the website linked to Google Analytics in real time to see traffic and where visitors come from; the videos still running on his social media, with Instagram ads making his account a salesperson that brings customers to his website; and multiple contact points on his homepage for a frictionless booking flow. The earlier Google Ads and venue-booking wording is gone. Copy lives in [`data/portfolio-projects.json`](../data/portfolio-projects.json); the page and hub card were regenerated with `node scripts/update-case-study-copy.mjs`.

## 2026-10-07: One-time / Monthly pricing switch

### Added
- [`website-pricing.html`](../website-pricing.html) has a **One-time / Monthly switch** under the Digital / Visual tabs. It shows each service's one-time offers or its monthly plans, so the same services can be compared both ways. The switch stays pinned under the nav while scrolling, and flipping it keeps the service you are reading in place.
- Next to each service's cards, an "Also monthly" / "Also one-time" panel lists the other mode's offers with their starting prices and a button that flips the switch.
- The mode is kept in the URL (`?billing=monthly`) alongside the category hash. Links to a specific card (for example `#website-care` or the "Ongoing care" links on one-time cards) flip the switch to that card's mode automatically. Old `#ongoing` links open on monthly.
- Code: `billingToggle` option in [`js/pricing-render.js`](../js/pricing-render.js) (offers are grouped by `kind`), URL handling in [`js/pricing-page.js`](../js/pricing-page.js), styles in [`css/pricing-page.css`](../css/pricing-page.css), and `billingNote` in [`data/pricing.json`](../data/pricing.json).

## 2026-10-07: Detailed deliverables, handoff and monthly options for every service

### Changed
- Every service now has both a one-time and a monthly option. New monthly plans: Website Care, App Care & Support, Monthly Photo Plan, Monthly Video Plan and Recurring Streams. New one-time offer: Social Profile Setup.
- Offer cards show quick-look specs (shoot time, edited photos, products, pages, typical delivery), a size table where scope grows (session length, product count, video count, platforms, live hours, care plan hours), an "At handoff" list for one-time work, and a link to the matching care plan or monthly option. Full Growth Partner shows how each month runs, week by week. Fields are documented in [`PRICING_MARGIN.md`](PRICING_MARGIN.md).
- Booking pages for the six Stripe packages list the handoff (and the Full Growth Partner monthly steps) under the base package. Prices and checkout are unchanged.
- Services page chips and bullets include the new monthly and setup offers; pricing FAQ adds handoff, maintenance and sizing answers.

### Needs owner approval
- All new prices, size tables, delivery times and handoff commitments (see `PRICING_MARGIN.md`).

## 2026-10-07: Services organized into Digital and Visual

### Changed
- **Services are now two categories.** Digital: Web Design & Development, App Design & Development, Analytics, Marketing. Visual: Photography, Videography, Social Media Management, Live Streaming.
- [`data/pricing.json`](../data/pricing.json) is restructured from `projectTiers` / `ongoingTiers` into `categories → services → offers`. Every offer lists its price, a "What you get" deliverables list and a "Not included" line. See [`PRICING_MARGIN.md`](PRICING_MARGIN.md).
- **Pricing page** ([`website-pricing.html`](../website-pricing.html), [`js/pricing-render.js`](../js/pricing-render.js), [`js/pricing-page.js`](../js/pricing-page.js), [`css/pricing-page.css`](../css/pricing-page.css)): Digital / Visual tabs replace the one-time / ongoing toggle and the five-stage pathway. Each tab lists its services with offer cards. Cards are marked "Book online" (Stripe) or "Quote first" (contact form). The URL hash follows the open tab (`#digital`, `#visual`); a service or offer id in the hash opens its tab and scrolls to it. Old anchors (`#ongoing`, `#project-tiers`, `#website-development`, `#content-creation`, offer ids) still land in the right place.
- **Services page** ([`services.html`](../services.html)): Digital and Visual sections with the four services each, key deliverables and starting-price chips that link to the matching pricing card. The SWFT Method stages follow, with "Covered by" chips pointing at services. The "Where to start" list is gone (the categories replace it). Old anchors `#website-development`, `#gbp-refresh` and `#content-creation` still resolve.
- **Homepage** services list is now Digital and Visual, each listing its four services; FAQ and structured data describe the two categories. Brand Identity is no longer listed as a separate service.
- **Contact form**: services grouped under Digital / Visual; `?service=<service id>` preselects one (used by quote-first offers). Budget ranges widened to fit the full catalog.
- [`scripts/build-book-pages.mjs`](../scripts/build-book-pages.mjs) reads Stripe offers from the new structure. Booking pages, Stripe prices, Payment Links and the `/api/book-tier` catalog are unchanged.

### Needs owner approval
- 13 new offers (app, analytics, ads, lead follow-up, photography, videography, managed social, live streaming) show **proposed** starting prices and deliverables. They are quote-first and have no Stripe checkout.

## 2026-10-05: Homepage Selected Work lineup

### Changed
- Homepage **Selected Work** stack (`#work`) now features Blurred Lines Entertainment, Built By Me EZ, Snooze Lane, and Hawthorne Global Ministries (replacing Brooklyn Steel, Manna Hydration, and Hamper). Each cover still uses `data-cs-transition` / `data-cs-cover` for the card→case-study morph into the matching project page.

## 2026-10-05: Full-bleed hero ocean + text scrim

### Changed
- Homepage hero ocean is **full-bleed** on desktop; a soft semi-opaque left scrim keeps the copy readable while the dark water shows through. Cube stays on the right via `data-cube-bias-x="0.25"` + CSS `left: 75%`. See [`css/home-hero-ocean.css`](../css/home-hero-ocean.css), [`js/swft-ocean.js`](../js/swft-ocean.js). Intro frame-in now settles into that full-width stage (no hard left black panel).

## 2026-10-05: Staged birdseye fly-in, then camera tilt

### Changed
- Load intro staging in [`js/hero-intro.js`](../js/hero-intro.js): cubes hold off-camera for the first **10%** of the bar, fly into the top-down frame during the rest of load, then after load spiral inward while the camera tilts—orbits shrink so spins stay framed. Impact flash + photo handoff unchanged at the end.

## 2026-10-05: Letter cubes — white metal + black obsidian glyphs

### Changed
- Load-intro letter cubes now render as **glowing white metallic** faces with chrome rim/sheen; glyphs are **black obsidian** with a cool metallic glare for contrast. Shader + atlas in [`js/swft-ocean.js`](../js/swft-ocean.js).

## 2026-10-05: Intro swirl + camera descent run together

### Changed
- Homepage load intro **flight** phase: the S/W/F/T letter cubes spiral inward (3 expo orbits) **while** the WebGL camera pans from birdseye into the hero and the scene frames into its slot. Impact flash + photo-cube handoff happen at the end of the same timeline (no separate post-swirl descent). See [`js/hero-intro.js`](../js/hero-intro.js).

## 2026-10-05: Four-letter cube load intro

### Changed
- **Homepage load intro** now opens with four glowing letter cubes (**S**, **W**, **F**, **T**) at the viewport corners over the dark sea (birdseye). They idle while the progress bar fills, then spiral toward the centre for three orbits (each ~2× faster than the last), collide with a white flash, and hand off into the existing camera descent → DOM lifestyle photo cube → hero copy. WebGL letter cubes + multi-glow live in [`js/swft-ocean.js`](../js/swft-ocean.js) (`setIntroLetters`); choreography in [`js/hero-intro.js`](../js/hero-intro.js); flash overlay in [`css/hero-intro.css`](../css/hero-intro.css). Session skip and reduced-motion skip unchanged; failsafe extended to 20s once the intro script runs. Merged cube faces still use the existing photo slideshow (no video textures).

## 2026-10-01: Visuals page is Vimeo videos only

### Changed
- The Visuals page now shows only the SWFT Vimeo films: the 13 from the Video Gallery, plus the SWFT reel and the Yanko Hernando story (15 in all). The photo projects, the website slideshow, the three MP4 files and the All / Video / Photo filter are gone, along with the slideshow lightbox.
- Add a film by adding `{"vimeo": "<id>"}` (plus `"hash"` for an unlisted video) to [`data/visuals.json`](../data/visuals.json). Its title, thumbnail, description and duration load from Vimeo's public oEmbed; set `title`, `thumb`, `description`, `client`, `category` or `year` on an entry to override. A film Vimeo won't describe still plays, with a numbered title and a plain tile.
- Each film's full-screen view now has a "Watch on Vimeo" link, and the duration shows on the tile and in the details.

### Fixed
- Closing a film opened from a direct link (`/visuals.html?p=...`) no longer steps back out of the site. The page only goes "back" over the history entry it added itself.

## 2026-10-01: Hologram city grid beside the Free Growth Audit copy

### Added
- A 3D hologram city grid to the right of "Find out where your business is leaking customers." on the homepage (below the copy on tablets and phones, where it stays visible). Glowing wireframe towers on a street grid, drawn on a canvas with its own small perspective camera (no 3D library). Every ~15s the city grows from its centre: a wave rolls outward, towers rise as it passes, and their window lights switch on behind it; then it holds while pulse rings sweep the grid, a beacon glows from the tallest tower, and it settles and starts again. The camera turns slowly; drag to turn it (with momentum). **Tap (or click) the ground** to send a pulse ring out from that spot: the towers around it light up, their windows flare, and the glow fades over a couple of seconds (up to six pulses at once). The canvas is 15% larger than its box on every side, so the glow, the rotating plate corners and the beacon are never clipped; the section clips that overflow with `overflow-x: clip`, so the page still can't scroll sideways. Pauses off-screen and in hidden tabs; under reduced motion it shows one still frame of the finished city (taps still glow, in place, without the ring travelling). See [`js/swft-city.js`](../js/swft-city.js) and [`css/swft-city.css`](../css/swft-city.css).

## 2026-10-01: Wider About statement; "Proven results" grid removed

### Changed
- Homepage About statement ("Strategic Workflows Facilitating Transformation...") is wider: its container goes from 72rem to 96rem and the line cap from 24 to 44 characters, so on a laptop it runs about the full content width in three lines instead of four or five. Phones are unchanged. See [`css/home-about.css`](../css/home-about.css).

### Removed
- The "Our Work / Proven results" three-column card grid (and its "View All Work" button) from the homepage. The stacked "Selected Work" section above it stays, and still links to all work. Its styles are gone too.

## 2026-10-01: Forms also log to Google Sheets, with an email fallback

### Added
- Every form (contact, Free Growth Audit, booking / quote, website build) now saves to **Airtable and a Google Sheet** in parallel, then emails hello@swftstudios.com as before. The Sheet gets one tab per form with the same columns as Airtable; either copy counts as saved.
- If the Resend email to hello@ fails (or `RESEND_API_KEY` is missing), the Google Sheets script emails hello@ instead, so a lead is never silent.
- Runs through a small Google Apps Script web app ([`scripts/google-sheets-leads.gs`](../scripts/google-sheets-leads.gs)); no Google API keys. Turns on when `GOOGLE_SHEETS_WEBHOOK_URL` and `GOOGLE_SHEETS_SECRET` are set in Cloudflare; until then nothing changes. Setup: [`GOOGLE_SHEETS_LEADS.md`](GOOGLE_SHEETS_LEADS.md).
- Team emails now say where the lead was saved ("Saved to: Airtable + Google Sheet") instead of "Stored in Airtable".
- 8 new tests (`npm run test:forms`): the handlers and the Apps Script.

## 2026-10-01: Sticky SWFT Method intro; holographic letter cube

### Changed
- Homepage "The SWFT Method": the left column (heading, intro, cube) stays pinned under the nav while the five stage cards scroll past, and lets go before the content-engine bar (tablet and up; phones keep the stacked layout). The intro and cards now share a `.process-row` so the sticky column stops at the end of the cards.
- The SWFT letter cube is now a glowing digital hologram: light-tube white edges with blue bloom, dark glass faces with a pixel grid and a sweeping scan line, neon white letters, a brief RGB-split glitch every few seconds, a stronger halo and a light pool beneath. Far-side faces show as glowing wireframe only, so letters stay crisp. Animations stop under reduced motion.

## 2026-10-01: Visuals page

### Added
- **Visuals** ([`/visuals.html`](../visuals.html)), now in the nav after Work: an endless, draggable grid of photo and video projects (drag with momentum, trackpad/wheel, arrow keys or Tab), with All / Video / Photo filters.
- Clicking a project uses **GSAP Flip** to grow its thumbnail into a full-screen project view (title, client, category, year, description, prev/next). Each project has its own link (`/visuals.html?p=slug`); Back closes it.
- Video projects show **Play video**, which opens a lightbox playing the Vimeo video (unlisted links supported) or an MP4. Photo projects show **Play slideshow**, which opens an image slideshow lightbox (auto-advance with progress bar, pause, arrows, swipe, thumbnails, keyboard).
- Content lives in [`data/visuals.json`](../data/visuals.json); add a project by adding an entry (see its `_readme`). Seeded with the SWFT reel and Yanko Hernando story (Vimeo), three SWFT MP4s, a Web Design Highlights slideshow and each case-study project.
- See [`css/visuals.css`](../css/visuals.css) and [`js/visuals.js`](../js/visuals.js).

### Changed
- `/videos`, `/media` and `/swft-tv` now redirect to `/visuals.html` instead of `/case-studies.html`.

## 2026-10-01: SWFT letter cube in "The SWFT Method"

### Added
- A small glowing white 3D cube under the "From first scroll to repeat customer." text on the homepage, with **S, W, F, T** on its four sides in Michroma (self-hosted, OFL), the closest web font to the business card's wide, squared logo lettering, thickened to match its weight. It spins slowly on its own; drag it to turn it (with momentum), or focus it and use the left/right arrow keys to step a face at a time. Pauses when off-screen; no auto-spin under reduced motion. See [`css/swft-letter-cube.css`](../css/swft-letter-cube.css) and [`js/swft-letter-cube.js`](../js/swft-letter-cube.js).

## 2026-10-01: Curved nav bar

### Changed
- The nav bar's bottom edge now curves like the top of the homepage work carousel: the same 120%-wide elliptical arc, dipping a subtle ~14px lower in the middle than at the sides (8px on phones). Frosted background and hairline follow the curve. The bar is pinned to 62px (`--sn-height`) again, so it no longer overlaps the space reserved for it. See [`css/swft-nav.css`](../css/swft-nav.css).

## 2026-10-01: One menu at every width

### Changed
- Desktop now uses the same nav as mobile: the brand on the left, and on the right the **Get Your Free Growth Audit** button next to a menu button that opens the glass slide-over menu. The row of desktop links is gone. On phones (560px and below) the bar shows just the brand and menu button; the audit button stays inside the menu. See [`js/swft-nav.js`](../js/swft-nav.js) and [`css/swft-nav.css`](../css/swft-nav.css).

## 2026-10-01: New type system (Inter Tight + Space Mono, after Astrox Studio)

### Changed
- Site typography now follows the [Astrox Studio](https://astrox-studio.webflow.io/utility-pages/style-guide) style guide: **Inter Tight** for headings, display lines and body text, **Space Mono** for labels and eyebrows. Headings drop the forced uppercase for sentence case at weight 500 with tight negative tracking; labels (section eyebrows, step numbers, category tags) are uppercase Space Mono. The type scale follows the Astrox sizes by role, fluid down to phones: page heroes 100px, section titles 70px, card titles 44px, h4/h5/h6 34/28/24px, closing CTA display 210px, body 18px, small 16px, labels 12-14px. Paragraphs drop the old -0.019em tracking (Inter Tight is already tight) and every heading is weight 500. See [`css/swft-fonts.css`](../css/swft-fonts.css) and the new `--swft-font-mono` token in [`css/swft-tokens.css`](../css/swft-tokens.css).

### Removed
- Chakra Petch and Inter Display font files; both are replaced by self-hosted Inter Tight and Space Mono in `fonts/`.
## 2026-10-01: Video gallery page

### Added
- **`/video-gallery.html`**: a double slider of SWFT films. A large 16:9 stage (active video centred, neighbours peeking, plays inline in a Vimeo player on click) is synced with a thumbnail rail below and a caption that slides vertically with it; arrows, a `03 / 13` counter, a progress line, keyboard arrows and swipe. Videos are listed by Vimeo id (plus the private-link hash for unlisted ones) at the top of [`js/video-gallery.js`](../js/video-gallery.js); titles and thumbnails load from Vimeo's public oEmbed, so renaming a video on Vimeo updates the page. Styles in [`css/video-gallery.css`](../css/video-gallery.css). Not in the main nav yet; linked from the sitemaps.

## 2026-10-01: Homepage load intro (birdseye descent) + scroll-in text animation

### Added
- **Load intro** (first visit per session, motion allowed, no `#hash`): a birdseye shot straight down over the dark sea with a small spinning cube of white light in the centre, "the spark of ideas in a dark sea", and a SWFT STUDIOS loading bar tracking real progress (fonts, the cube's first photos, the ocean's first frame, window load; 1.6s-7s). Then a 3.6s cinematic descent: the WebGL camera falls in an arc around the cube, tilting up to the horizon until it lands on the hero camera, while the full-screen shot frames into its hero slot. The ocean draws the cube itself during the move; on landing the white cube hands over to the DOM photo cube, which cools from white into its photos, and the hero copy animates in. See [`js/hero-intro.js`](../js/hero-intro.js), [`css/hero-intro.css`](../css/hero-intro.css) and `introCamera()` in [`js/swft-ocean.js`](../js/swft-ocean.js). A 12s failsafe always reveals the page.
- **Scroll-in text animation** site-wide ([`js/text-reveal.js`](../js/text-reveal.js), loaded by `swft-nav.js`): headings rise in word by word from a mask, paragraphs, list items and labels fade up, staggered as they enter view. Skips the nav, hero copy, About scroll highlight, Webflow interactions, tabs, cards and forms; off under reduced motion; loads GSAP from cdnjs if the page doesn't already.

### Changed
- The ocean's wave detail and haze now go by distance across the water rather than ray length (no visible change in the hero; keeps the water crisp from above).

## 2026-10-01: Site-wide message: the SWFT Method; one page per purpose

### Changed
- The whole site now tells one story: **SWFT = Strategic Workflows Facilitating Transformation**. We run digital marketing from every side, in five stages: **Get seen → Capture → Convert → Nurture → Automate & repeat**, powered by a content engine that makes creative proven before it's posted.
- **Home:** Creative Services now sits right after the five problem tabs (pain, then the offer), ahead of "Who's this for", testimonials and work. New hero line, About statement, the five problem tabs now map to the five stages, "The SWFT Method" replaces the generic 4-step process, the audit CTA and FAQ (plus FAQ schema) explain the method and add "What does SWFT stand for?".
- **Services → The SWFT Method:** each stage with its goal, what we do (the automation tools from the old Tools page live under Automate) and the offers that cover it; the content engine (Learn, Create, Feed back); and a "Where to start" ladder from the free audit up.
- **Pricing:** "Pick the stage that's costing you the most." Every tier is tagged with the stages it covers; a new FAQ answers which package to start with. Prices and scope are unchanged.
- **Free Growth Audit:** reviews all five stages; new optional question "Where are you losing the most customers?" that lands in the team email and the Airtable "Biggest Challenge" field; the submit button reads "Send my audit request" and the call step is clearly optional.
- **Contact, Team, Work, Book, thank-you and location pages** reworded around the method; nav is now Home, Services, Work, Pricing, Locations, Team, Contact.

### Removed
- Redundant or unfinished pages: `websites`, `resources`, `media`, `videos`, `swft-tv`, `portfolio-review`, `apps`, `tools`, `swft-method`, the `pricing.html` stub and two empty Webflow component files, plus assets only they used (`work-filter`, `hero-vimeo-loader`). Each has a 301 redirect; see [`SITE_MAP.md`](SITE_MAP.md#retired-pages-2026-10-01).

## 2026-10-01: Fix clipped text in the "Who's this for" cards on phones

### Fixed
- Opening an industry card on a phone cut off the end of its text. The card had a fixed height and the text a fixed cap, and the new, longer copy plus an oversized paragraph size no longer fit. An opened card now grows to fit its text, the paragraph is set to 15px, and the photo behind an open card is darkened so the words stay readable.

## 2026-10-01: "The Problem" becomes auto-playing pain-point tabs; "Who's this for" rewritten

### Changed
- `#homepage-problems` is now an auto-playing tab section, "Great at the work. Invisible online.", with five pain points: Hard to find, Unclear, Weak visuals, No inquiries, Inconsistent. Each tab shows the problem, what it costs and how SWFT fixes it.
  - Advances every 7 seconds with a progress bar on the active tab. Holds while a mouse is over it, while keyboard focus is inside and while it's off screen; a Pause/Play button stops it (WCAG 2.2.2). Reduced motion starts it paused.
  - ARIA tabs with arrow keys, Home and End. Numbered list on desktop, sideways-scrolling chips on phones. Without JS all five are shown stacked.
  - See [`css/home-pain-tabs.css`](../css/home-pain-tabs.css) and [`js/home-pain-tabs.js`](../js/home-pain-tabs.js).
- `#homepage-audience` copy now speaks to what customers want: "For owners who want a full calendar, not just a nice website", a new intro, and each industry card opens with the outcome that customer is after.

## 2026-10-01: Homepage services rebuilt after the ARAISE services section

### Changed
- The homepage "Creative Services" section (`#services`) now follows the ARAISE layout (araise.webflow.io/#services): a big "Creative Services" title with the subtitle opposite, a list of four services on the left, and a sticky featured project on the right.
  - Services: **Brand Identity** (TAL Hydration), **Photo/Video** (Roller Reels), **Web Development** (Thyme & Table), **Marketing** (social content).
  - The service nearest the middle of the screen lights up white, opens its description and draws its rule; its project crossfades in on the right. Hover or keyboard focus activates a service straight away.
  - On desktop a round accent arrow trails the pointer over the list.
  - Below 992px it's one column and each open service shows its project inline.
  - Without JS every service is open. Reduced motion turns the animation off.
- The old price-led service rows are gone from the homepage; a "See packages & pricing" button links to the pricing page. See [`css/home-services.css`](../css/home-services.css) and [`js/home-services.js`](../js/home-services.js).

## 2026-10-01: Glowing glass cube that ripples the sea

### Changed
- The homepage cube drops the Rubik's sticker grid for clear glowing glass (`swft-cube--glow`): sharp square corners, crisp photos behind a faint sheen, bright ice-blue edges and a stronger glow that lights the water around and under it.
- The cube floats lower (`data-hover-gap="0.11"`). As it spins and bobs, its corners touch the wave crests and send ripple rings across the surface (no droplets). It rises (buoyancy) instead of sinking when dragged to a steep angle. See [`js/swft-ocean.js`](../js/swft-ocean.js) and [`docs/SWFT_CUBE.md`](SWFT_CUBE.md).

## 2026-09-30: Cache busting for CSS and JS

### Fixed
- Returning visitors could keep seeing the old fonts and colors after a deploy, because stylesheet URLs never changed and most type rules load through `@import`. Every local CSS/JS link and every `@import` now carries a `?v=` version, and a new [`_headers`](../_headers) file makes `/css/*` and `/js/*` revalidate on each visit. Bump the version (search for `v=20260930b`) when shipping style changes. The book and location page generators use the same version.

## 2026-09-30: swft2027 type across the site + colorblind-safe accent

### Changed
- Every heading on the site now uses the swft2027 display face, **Chakra Petch** (700, uppercase), self-hosted in `fonts/`. Body and UI text stay Inter Display. See [`css/swft-fonts.css`](../css/swft-fonts.css).
- New type scale in [`css/swft-tokens.css`](../css/swft-tokens.css): display, h1–h6 and an uppercase label size. Page heroes, section titles, card titles, label headings and the closing CTA each map to one size, replacing the one-off sizes on individual pages.
- The accent changes from mint `#7fffe5` to Okabe-Ito sky blue `#56b4e9`. The mint was almost as light as white, so for colorblind visitors accent text looked like body text. The blue stays distinct under every type of color vision and is 9:1 on black.
- Error text changes from pink-red to Okabe-Ito orange `#e69f00`, so errors and successes differ in hue for everyone. Status messages also get ✓ / ⚠ marks and invalid fields get a dashed border, so color is never the only signal.
- The homepage now loads its own copy of Chakra Petch instead of Google Fonts.

## 2026-09-30: Homepage hero — ocean cube replaces the background video

### Changed
- The homepage hero's Vimeo background video is replaced by the glowing work cube over the WebGL ocean. It fills the right half of the first screen on desktop. On tablet and mobile it sits above the copy, up to 56svh tall and trimmed on short screens so the copy stays above the fold. See [`css/home-hero-ocean.css`](../css/home-hero-ocean.css) and [`docs/SWFT_CUBE.md`](SWFT_CUBE.md#homepage-hero).
- New hero copy:
  - Eyebrow: "Brand · Website · Content"
  - H1: "Own your blue ocean."
  - Subhead: "Websites and content that lift your brand out of the crowd and into open water."
  - The "Named offers with clear scope…" line is removed from the hero.
- The hero intro now waits for the ocean's first frame (`swftocean:ready`, 1.5s fallback) instead of the Vimeo player.
- The cube sits just above the water (`data-hover-gap`). Waves are centred on the water line, so the reflection starts right under the cube.

- The homepage About section (`#About`) is rebuilt after the swft2027 staging design (branch `swft-araise-2027`). See [`css/home-about.css`](../css/home-about.css) and [`js/swft-about.js`](../js/swft-about.js).
  - Layout: a `-> [ ABOUT US ] / SWFT` meta row, then a huge uppercase Chakra Petch statement.
  - Copy: "SWFT Studios creates high-converting marketing content and brand-true digital experiences for Bergen, Hudson, and NYC."
  - Reveal: the statement starts dim, and its words light up one at a time on scroll. It uses the same window as the staging ScrollTrigger (`top 75%` → `bottom 35%`), with no library dependency.
  - Carousel: a full-bleed work carousel (Hamper, Brooklyn Steel, Manna Hydration, Thyme & Table, Snooze Lane). Black elliptical bars cut it into a curved window, with sizes taken from the staging site head. Each card links to its case study, and a "View all work" link sits below it.
  - Carousel motion: `js/swft-about.js` loops it continuously at 70px/s (50px/s on phones).
    - Touch: the first tap on a card holds the loop for 3s and shows "→ View project", and a second tap during the hold opens the case study. When the hold ends, the loop eases back up to speed from where it stopped.
    - Mouse and keyboard: a click or Enter opens the case study directly, and keyboard focus holds the loop while it's on a card.
    - Hovering no longer pauses it, and vertical swipes over it still scroll the page.
    - Swipeable: drag it with a mouse or finger, or swipe sideways on a trackpad. On release it keeps the fling's speed (capped at 4,000px/s) and direction, either way, then glides back to its default speed over a few seconds (1.1s time constant). A drag never opens or holds a card, and vertical swipes still scroll the page.
- The hero's work marquee and its "View All" button are removed. The About carousel replaces them.
- New **Selected Work** section (`#work`), which replaces the "About us" slider (`#Projects`). It's ported from the swft2027 / ARAISE design: `-> [ OUR WORK ]` label, "Selected Work" with the second word outlined, and a lead line. Below that, four full-width project covers (Brooklyn Steel, Manna Hydration, Snooze Lane, Hamper) stack as you scroll, each sticking under the nav. Each cover links to its case study. On desktop a "View Work" circle follows the cursor over the covers, and the heading fades as the covers pass over it. There's a "View all work" button at the end. See [`css/home-work-services.css`](../css/home-work-services.css) and [`js/home-work-stack.js`](../js/home-work-stack.js), which is plain JS with no GSAP.
- New **Creative Services** section (`#services`), which replaces the "Investment: Pricing that matches the work" section (`#homepage-pricing`). It shows `-> [ OUR SERVICES ]`, "Creative Services", and four linked service rows: GBP Content Refresh $400, Website Only $800, Website + Content $2,000, and Growth Retainers. Alternate rows are outlined, and each row has a cyan ↗ arrow.
- **Full-screen case-study cover.** On the 14 project case studies, the cover image (`.cs-cover`) now fills the first screen under the nav, edge to edge on phones too. It's anchored to the top so site headers stay in view, with a soft fade at the bottom. The "Scroll Down" cue sits on the image, and the scrolling name band follows below. This is CSS only, in `css/case-study.css`, so regenerated pages get it too. Article pages have no cover and are unchanged.
- **Card → case-study transition.** Clicking a Selected Work cover or an About carousel card morphs its image into the case study's full-width cover (`.cs-cover`). See [`css/swft-page-transition.css`](../css/swft-page-transition.css) and [`js/swft-page-transition.js`](../js/swft-page-transition.js), which load on the homepage and on the 14 project case studies.
  - Chrome, Edge and Safari 18.2+ use cross-document View Transitions (`@view-transition`). The clicked image is named `cs-hero`, matching the cover. Pressing Back morphs the cover back into its card.
  - Other browsers (Firefox) use a FLIP fallback in plain JS. The card image expands to full screen, the page navigates, and the case study starts on that image before settling it into the cover slot.
  - Case-study covers are prefetched as the cards come near the viewport, and on hover, tap or focus. Covers load with `fetchpriority="high"`.
  - Reduced motion, modifier-clicks and the carousel's first tap (which holds the loop) navigate normally.
- Both sections use a black background, white text and a cyan (`--green`) accent. The homepage no longer loads `js/pricing-render.js` or `js/homepage-pricing.js`, but `website-pricing.html` still uses both.
  - It replaces the old animated statement, whose Jersey City / Manhattan / North Jersey links left the homepage body. The nav still links to Locations.
  - Reduced motion: every word is lit, and the carousel is a static strip that can be scrolled sideways.

### Removed (homepage only)
- The Vimeo intro loader overlay, `js/hero-vimeo-loader.js`, `css/hero-vimeo-loader.css` and the Vimeo player API script.
- The hidden legacy "cube night watch" background videos.

---

## 2026-09-30: Interactive 3D image cube

### Added
- [`css/swft-cube.css`](../css/swft-cube.css) + [`js/swft-cube.js`](../js/swft-cube.js): a reusable six-face 3D cube with a slideshow on each face. Drag or swipe to rotate (it snaps to a face, and a flick moves at least one face). Tap the front face to change slides or tap a side face to bring it forward. Hover tilts the cube, and the arrow keys and Enter/Space also work. Honors reduced motion. Docs: [`docs/SWFT_CUBE.md`](SWFT_CUBE.md).
- Idle spin (`data-spin`): the cube spins slowly and continuously. Any interaction stops or coasts it to a stop, and after 3s idle it eases back to level and the spin ramps back up.
- Ocean stage ([`css/swft-ocean.css`](../css/swft-ocean.css) + [`js/swft-ocean.js`](../js/swft-ocean.js)): the cube glows with ice-blue edges and hovers over a real-time WebGL black sea. Its reflection streaks across the ripples, with bloom, glints and low mist. The water is animated in 3D: a rolling swell under choppy ripples, with crests that glow where the cube's light passes through. The cube bobs gently, and the scene steps down resolution on slow devices.
- [`cube.html`](../cube.html): a `noindex` demo page built from existing portfolio images. It isn't linked from the nav.

---

## 2026-08-20: PostHog on marketing site

### Added
- PostHog JS SDK (project `486061`) loads via [`js/swft-analytics.js`](../js/swft-analytics.js) — `$pageview`, pageleave, and custom SWFT events (`pricing_view`, `book_tier_submit`, etc.).
- Analytics script added on apps, media, websites, resources, team, case-studies, and portal pages that were missing it.

---

## 2026-08-20: Book via Payment Links (no Stripe secret key)

### Changed
- `/api/book-tier` prefers durable Stripe **Payment Links** (email prefilled) so booking works without `STRIPE_SECRET_KEY`.
- Removed the 503 “checkout unavailable” path when the secret key is missing.
- Checkout Sessions remain an optional fallback only if a Payment Link URL is missing.

---

## 2026-08-20: Portal secrets + Pages D1 binding

### Added
- [`wrangler.pages.jsonc`](../wrangler.pages.jsonc) for Pages deploys (D1 `DB` + Stripe price vars) without conflicting Worker `ASSETS`.
- `npm run deploy:pages` script.
- Stripe live webhook endpoint for portal provisioning (`checkout.session.completed`, subscription updated/deleted).

### Changed
- Pages production/preview: D1 `DB` bound to `swft-portal`; portal secrets `STRIPE_WEBHOOK_SECRET`, `PORTAL_ADMIN_SECRET`, `SESSION_SECRET` set.
- [`docs/CLIENT_PORTAL.md`](CLIENT_PORTAL.md) documents what is wired vs still required (`STRIPE_SECRET_KEY`, `POSTHOG_PERSONAL_API_KEY`).

---

## 2026-08-20: Client portal, Stripe catalog, PostHog dashboards

### Added
- Live Stripe Products, Prices, and Payment Links for all six offer-ladder tiers ([`data/stripe-catalog.json`](../data/stripe-catalog.json)).
- Cloudflare D1 database `swft-portal` with users, sessions, projects, invite_tokens ([`migrations/0001_portal.sql`](../migrations/0001_portal.sql)).
- Portal pages: [`/portal/onboard.html`](../portal/onboard.html), [`/portal/login.html`](../portal/login.html), [`/portal/dashboard.html`](../portal/dashboard.html).
- APIs: `/api/portal/*`, `/api/stripe-webhook`, `/api/admin/projects` (Pages Functions + Worker mirror).
- PostHog host-scoped metrics on the dashboard (staff assigns `site_host`).
- Product docs: [`docs/CLIENT_PORTAL.md`](CLIENT_PORTAL.md).

### Changed
- `/api/book-tier` Checkout uses reusable Stripe Price IDs instead of ad-hoc `price_data`.
- Thank-you page links to portal onboarding.
- Portal paths protected from Webflow overwrite ([`instructions.md`](../instructions.md), [`docs/WEBFLOW_WORKFLOW.md`](WEBFLOW_WORKFLOW.md)).

### Env
- Secrets: `STRIPE_WEBHOOK_SECRET`, `PORTAL_ADMIN_SECRET`, `POSTHOG_PERSONAL_API_KEY` (plus existing `STRIPE_SECRET_KEY`, `RESEND_API_KEY`).
- Binding: D1 `DB` → `swft-portal`.
- Stripe webhook URL: `https://www.swftstudios.com/api/stripe-webhook`.

### Failure cases
- Missing Price ID / Stripe key: book-tier 503/502; no phantom checkout.
- Invalid webhook signature or D1 down: 400/500; Stripe retries.
- PostHog missing or no events: dashboard loads with explicit pending/empty copy.

---

## 2026-08-20: Airtable hub-and-spoke CRM

### Added
- Hub tables in **SWFT Website Leads**: Companies, People, Pipeline (Kanban by Stage), plus form tables Growth Audits, Contact Inquiries, Paid Bookings, Website Build Requests.
- [`functions/_lib/airtable-crm.js`](../functions/_lib/airtable-crm.js) — person/company upsert + form + Pipeline writes.
- [`scripts/airtable-crm-setup.mjs`](../scripts/airtable-crm-setup.mjs) — print IDs + migrate archive Discovery Calls.
- [`docs/AIRTABLE_CRM.md`](AIRTABLE_CRM.md) — schema, env vars, day-to-day Kanban usage, token scopes.
- Contact and Instant Website forms now send `sourcePage` + UTM fields.

### Changed
- Form handlers route by form type (no longer dump contact + Stripe into Discovery Calls).
- Discovery Calls renamed to **Archive — Discovery Calls**; 24 rows migrated into the CRM.
- Growth Audit no longer falls back to Discovery Calls (Growth Audits table id is baked in).
- Worker mirror in [`src/worker.ts`](../src/worker.ts) uses the same CRM defaults.

### Env
- Secret: `AIRTABLE_TOKEN` needs **data.records:read** and **data.records:write** on Pages.
- Optional overrides: `AIRTABLE_TABLE_PEOPLE`, `AIRTABLE_TABLE_COMPANIES`, `AIRTABLE_TABLE_PIPELINE`, `AIRTABLE_TABLE_GROWTH_AUDIT`, `AIRTABLE_TABLE_CONTACT`, `AIRTABLE_TABLE_BOOKINGS`, `AIRTABLE_TABLE`.

### Failure cases
- Missing token: forms still succeed; `stored: false`.
- Read scope missing: upserts fail; form-only write attempted when possible.
- Re-migrate: Pipeline Notes include archive record ids for skip detection.

---

## 2026-08-20: Resend on live Worker forms

### Added
- Resend team notify + visitor confirmation on Worker routes `POST /api/contact`, `/api/growth-audit`, and `/api/book-tier` in [`src/worker.ts`](../src/worker.ts).
- Full `POST /api/book-tier` on the Worker (Airtable → Resend → Stripe Checkout), matching [`functions/api/book-tier.js`](../functions/api/book-tier.js).
- [`.dev.vars.example`](../.dev.vars.example) and `.dev.vars` gitignore entries for local secrets.

### Changed
- [`docs/INTEGRATIONS.md`](INTEGRATIONS.md) documents Pages `swftstudios-website` as production; secret name is exactly `RESEND_API_KEY` (already set there).

### Env
- Secret: `RESEND_API_KEY` on Pages `swftstudios-website` (required for email; already provisioned).
- Optional vars: `RESEND_FROM`, `NOTIFY_EMAIL`.
- Domain `swftstudios.com` already verified in Resend.

### Failure cases
- Missing `RESEND_API_KEY`: form still succeeds; `emailed: false`.
- Resend 403/network errors: logged; Airtable write still attempted; visitor sees success.
- Missing `STRIPE_SECRET_KEY` on book-tier: `503`; lead may still be stored.

---

## 2026-08-20: Punch-list leftovers (19, 22, 24)

### Changed
- Straight apostrophes in public HTML copy are now `&rsquo;` (script, style, and form `value` attributes left alone so JS and stored payloads stay valid).
- GBP booking URL is `/book/gbp-content-refresh.html`. Stripe plan id stays `gbp-refresh`. Old `/book/gbp-refresh.html` 301s via the Worker, `_redirects` (`301!`), and a stub page.
- Contact hero no longer repeats the Growth Audit prompt. One “Not ready to start?” line remains under the form.

### Notes
- Punch-list items 19, 22, and 24. Branch: `fix/punch-list-leftovers`.
- Rebuild book pages with `npm run build:book` so the generator keeps writing the new filename and the redirect stub.

### Failure cases
- Bookmarks to `/book/gbp-refresh.html` should 301. If a static host ignores `_redirects` and the Worker, the HTML stub still meta-refreshes.
- `npm run build:book` overwrites `book/*.html`. The generator writes `gbp-refresh.html` as a redirect, not a checkout page.
- Radio `value="It's all on my Instagram"` on `swft-method.html` is unchanged so Airtable still receives the original string.

---

## 2026-08-20: Punch-list phases 3 and 4 (SEO and copy)

### SEO (items 10 to 13)
- Added unique meta descriptions (about 140 to 160 characters) to 14 client case studies, plus `media.html`, `videos.html`, and `swft-tv.html`.
- Rewrote titles on Websites, Apps, Media, SWFT TV, Resources, Video Resources, and Contact to the house pattern `Topic | SWFT Studios` (about 50 characters). Replaced leftover Dann Petty template titles, descriptions, and OG images on Websites, Apps, and Resources.
- Shortened generated location-page descriptions in [`scripts/build-location-pages.mjs`](../scripts/build-location-pages.mjs) (rebuild with `npm run build:locations`). Longest is now 146 characters (Staten Island).
- Homepage testimonials heading is now a single `h2` (“What clients had to say”). The hero `h1` is the only H1.
- Filled empty `alt` on work thumbnails, posters, and logos on Home, Videos, Apps, Media, Resources, SWFT TV, and Websites. Hidden hero stills and decorative arrows stay `alt=""`.

### Copy (items 14 to 26)
- Yanko testimonial: consistent curly quotes, “one-stop shop,” one period, question mark.
- Homepage problem heading no longer repeats the intro line. Pricing trust line no longer repeats the H1.
- Services card label is `02-03 / Website + Content` (one card, combined offer).
- Homepage section titles use sentence case. Audience copy is device-neutral (“Browse” / “Select a card”).
- “And more” instead of “And More..”. “long-term” hyphenated. Team CTA is “View our work.”
- GBP button and book hub copy say **GBP Content Refresh**. Booking copy uses `1- to 5-page` and `2- to 4-hour` (`npm run build:book`).
- Contact: “Get in touch,” one “Not ready to start?” line, budget options aligned to live tiers (`$400 to $600`, `$800 to $1,500`, `$2,000 to $2,800`, `$3,000+`, “Not sure yet”).
- Case-study possessives (`brand’s`, `kids’`) use `&rsquo;` so they do not mix with script quotes.

### Notes
- Punch-list items 10 to 26. Branch: `feat/site-punch-list-p3p4`.
- A Webflow import of `index.html`, `websites.html`, `apps.html`, `media.html`, `resources.html`, `videos.html`, or `swft-tv.html` will overwrite titles, metas, alts, and homepage copy. Re-apply after import.
- Rebuild generated pages after editing sources: `npm run build:book` and `npm run build:locations`.

### Failure cases
- If `build:locations` is skipped after a generator edit, city pages keep the longer descriptions Google would truncate.
- Contact budget is a free-text field on the worker (`Budget: str(body.budget, 200)`). New option labels only affect the dropdown; old submissions are unchanged.
- Decorative `alt=""` on arrows is intentional. Work images without a mapped filename still need a manual alt if new galleries are added.

---

## 2026-08-20: Homepage hero overflow

### Fixed
- At a 400px viewport the homepage was ~6px wider than the screen. The scaled Vimeo hero iframe is now clipped on `.hero-vimeo` (`contain: paint`) and `.background_image-wrappe`.

### Notes
- Punch-list item 09. Lives in `css/hero-vimeo-loader.css` so a Webflow import of `index.html` does not drop the rule if that stylesheet stays linked. Branch: `fix/homepage-overflow`.

---

## 2026-08-20: Shared site footer

### Added
- `js/swft-nav.js` now injects one footer (email, Instagram, Our Work, Locations, site map, Growth Audit) on every page that already loads the shared nav, including Home, Services, and Pricing.

### Changed
- Existing `footer.ps-footer` and `footer.footer_component` blocks are hidden when the shared footer is present so crawlers and visitors see one set of links.

### Notes
- Punch-list item 07. Branch: `feat/shared-footer`.

---

## 2026-08-20: Shell nav gutter and box model

### Fixed
- Shared nav used `width: 100%` plus 40px padding without `border-box`, so the Growth Audit CTA clipped by a constant 40px on shell pages.
- Nav inset was 40px while page-shell body used 20px. Both now use `--swft-gutter` (24px).

### Notes
- Punch-list items 05 and 06. Branch: `fix/shell-nav-layout`.

---

## 2026-08-20: Growth Audit skip CTA

### Fixed
- Removed the “Done: go to confirmation” link that jumped to `/growth-audit/thank-you` without submitting a lead.
- `.ps-page .button { display: inline-block }` overrode `[hidden]`, so Back stayed visible on step 1. `.ps-page [hidden]` now wins. Back is also `disabled` on steps 1 and 5.

### Notes
- Punch-list item 02. Branch: `fix/growth-audit-skip`.

---

## 2026-08-20: Nested page assets load from site root

### Fixed
- Booking pages under `/book/`, case studies under `/case-study/`, and `/growth-audit/thank-you` requested CSS/JS/images with `./` or `../`, so browsers resolved `/book/css/…` and `/case-study/css/…` (404). Assets now use root-absolute `/css/`, `/js/`, `/images/`.
- Case study pages used a leftover Webflow nav (`footer.navbar`) with 404 links and `mailto:elombe@` while the visible text said `hello@`. That block is removed; `#swft-nav` is the nav. Footer CTA text matches `hello@swftstudios.com`.
- [`scripts/build-book-pages.mjs`](../scripts/build-book-pages.mjs) now emits root-absolute asset paths so `npm run build:book` cannot restore the bug.

### Notes
- Punch-list items 01, 03, 04, and 08. Branch: `fix/nested-page-assets` off `feat/site-punch-list`.

---

## 2026-08-10: Copy dash cleanup, local SEO pages, structured site map

### Changed
- Removed em dashes and en dashes from public website copy across HTML pages, pricing/portfolio data, booking pages, and user-facing email/API strings. Price ranges now read as `$400 to $600`. Clause breaks use commas or periods instead of AI-style dashes.

### Added
- Local SEO hub at [`/locations/`](../locations/index.html) covering Jersey City & Hudson County, North Jersey, and New York City.
- 25 area landing pages under `/locations/<slug>.html` (unique local copy + schema.org `ProfessionalService` markup), generated from [`data/locations.json`](../data/locations.json) via `npm run build:locations`.
- Human and LLM readable structured site map at [`/sitemap.html`](../sitemap.html).
- [`css/locations-page.css`](../css/locations-page.css) and generator [`scripts/build-location-pages.mjs`](../scripts/build-location-pages.mjs).
- Nav link to Locations; contact and Growth Audit link into the locations hub.

### SEO
- Expanded homepage and Growth Audit `areaServed` schema to include each served city.
- Updated [`sitemap.xml`](../sitemap.xml) with `/sitemap.html`, `/locations/`, and every area page.

---

## 2026-08-10 — Stripe booking pages per pricing tier

### Added
- Dedicated Stripe Checkout booking pages for every offer-ladder tier under `/book/` (GBP Refresh, Website Only, Website + Content half/full, Content Retainer, Full Growth Partner).
- `POST /api/book-tier` Pages Function: Airtable (Discovery Calls) + Resend notify + Stripe Checkout (`price_data`; payment or subscription).
- Shared catalog [`functions/_lib/stripe-tiers.js`](../functions/_lib/stripe-tiers.js) (server-authoritative amounts).
- Generator: `npm run build:book` → [`scripts/build-book-pages.mjs`](../scripts/build-book-pages.mjs).
- Thank-you page at `/book/thank-you.html`.

### Changed
- [`data/pricing.json`](../data/pricing.json) tiers now include `bookUrl` + `stripe` start amounts.
- Pricing card CTAs link to `/book/<tier>.html` instead of Growth Audit preselect.

### Docs
- Updated [`docs/INTEGRATIONS.md`](INTEGRATIONS.md) for the tier booking flow.

---

## 2026-08-10 — Pricing → Growth Audit preselect + multi-step onboarding

### Changed
- Growth Audit (`growth-audit.html`) is now a Launch Kit–style **5-step** form with a progress bar: contact → website/social → desired service → details/photos → Cal.com booking.
- Removed overlapping qualification questions (category / challenge / budget / timeline) so service intent is asked once.
- Pricing tier CTAs append `?plan=<tier-id>` so the desired-service dropdown arrives pre-selected (still editable).

### Added
- Desired service dropdown aligned to [`data/pricing.json`](../data/pricing.json) package IDs.
- Photo share-link field (Drive/Dropbox/iCloud) — no file-upload backend.
- API + worker accept `desiredService`, `lastName`, `photoLinks`, and website-or-social presence.

### Docs
- Updated [`docs/INTEGRATIONS.md`](INTEGRATIONS.md) for the multi-step flow and Airtable fields.

---

## 2026-08-09 — Homepage audience carousel + Investment tabs

### Changed
- Replaced homepage **Offers** and **Ongoing** pricing cards with a **Who’s this for** horizontal swipe section (`#homepage-audience`) covering service businesses, e-commerce, restaurants, B2B, creators, and health/wellness.
- Industry cards keep LLM-readable blurbs in the HTML; **Learn more** expands the blurb in-card; a second tap collapses back to headline + background image.
- Homepage **Investment** (and `website-pricing.html`) now mounts one-time + ongoing tiers in a legible tab toggle via [`js/pricing-render.js`](../js/pricing-render.js).
- Rewrote customer-facing third-person “SWFT Studios / SWFT helps / SWFT builds” copy to first-person “we” on the homepage, case studies, portfolio data, contact, growth audit, and team pages (brand name kept in titles/schema).

### Added
- [`js/homepage-audience.js`](../js/homepage-audience.js) — expand/collapse behavior for audience cards.

---

## 2026-08-07 — Resend lead emails + Growth Audit Pages Function

### Added
- [`functions/_lib/resend.js`](../functions/_lib/resend.js) — shared Resend send helper
- Growth Audit + contact Forms send team notify to `hello@swftstudios.com` and visitor confirmation via Resend (`RESEND_API_KEY`)
- [`functions/api/growth-audit.js`](../functions/api/growth-audit.js) — Pages Function for `POST /api/growth-audit` (was missing; caused form 405)

### Fixed
- Growth Audit form on production returned “Unable to send right now” because `POST /api/growth-audit` had no Cloudflare Pages Function

### Docs
- Updated [`docs/INTEGRATIONS.md`](INTEGRATIONS.md) for Pages Functions + Resend

---

## 2026-08-06 — Offer ladder & pricing overhaul (v2)

### Changed
- Replaced the old Service Pro / Growth / E-Commerce / Content Starter pricing model with a content-capture-scoped offer ladder (Tiers 0–5) in [`data/pricing.json`](../data/pricing.json).
- Homepage hero primary CTA is now **See Pricing** (`#homepage-pricing`). Services section is the one-time offer ladder; Ongoing section covers retainers; Investment mounts the same JSON.
- [`website-pricing.html`](../website-pricing.html), [`services.html`](../services.html), [`js/pricing-render.js`](../js/pricing-render.js), and related CSS updated to the new schema (no monthly/one-time billing toggle).
- Portfolio labels on [`websites.html`](../websites.html), homepage Proven Results, and case-study pages now distinguish **E-Commerce (Shopify)**, **Custom Website Build**, and **Content & Production**.
- Roller Reels and Blurred Lines Entertainment moved out of the website gallery into a **Content & Production** section on `websites.html`.
- Core Home (`corehome.com`) removed from public galleries, marquees, Proven Results, and the case-studies hub index pending operator confirmation that the live flagship site was SWFT-built.

### Added
- Homepage FAQ items: website cost, GBP Content Refresh, contracts, turnaround speed (plus matching FAQ schema).
- Pricing FAQ in `data/pricing.json` aligned to the new ladder.

### Security / trust
- Public copy now pairs every price with concrete scope (content capture vs client-supplied assets) to reduce under/over-selling from cold ad traffic.

---

## 2026-08-06 — Vimeo hero + intro loader

### Changed
- Replaced the Spline 3D hero background with a muted autoplay/loop Vimeo embed (`1216244886` — “NYC View”) on:
  - `index.html`, `websites.html`, `apps.html`, `media.html`, `resources.html`, `swft-tv.html`, `videos.html`
- Added a site intro loader (SWFT wordmark + progress bar + %) that stays up until the Vimeo player is ready, so visitors never see the Vimeo buffering UI.

### Added
- [`css/hero-vimeo-loader.css`](../css/hero-vimeo-loader.css) — cover iframe styles + loader UI
- [`js/hero-vimeo-loader.js`](../js/hero-vimeo-loader.js) — Vimeo Player API gating, soft timeout, connection/reduced-motion fallbacks
- [`images/hero-nyc-view-still.jpg`](../images/hero-nyc-view-still.jpg) — local still from the Vimeo thumbnail for offline / slow / reduced-motion paths

### Removed
- Unused Webflow `page-loader_component` markup and GSAP fake-progress preloader script on `index.html` (was wrapped in `.hide` / `display: none`)

### Fallback behavior
- Offline, Save-Data, `2g` / `slow-2g`, or `prefers-reduced-motion`: skip iframe, show still, dismiss loader quickly
- Soft timeout (~8s): show still and reveal the page
