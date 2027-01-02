# Simulated customers

AI agents that each play one customer, browse the live site in a real browser and report where they would book, buy or leave.

- `customers.json`: who they are. Edit or add people here.
- `BRIEF.md`: the rules every customer follows (stay in character, leaving is fine, cite the step).
- `browser.mjs`: the safe browser they use. Analytics is blocked and nothing they submit is sent, so no fake leads, bookings or visits.

## Run it

Ask Claude Code: "Send the simulated customers through the site." For each person in `customers.json` it should:

1. Start `node tests/customers/browser.mjs start <id> <device> <start>` in the background.
2. Give one agent `BRIEF.md` and that person's entry only, never the `goals`.
3. Check every complaint against the saved screenshots before reporting it. Drop anything caused by the test browser.

Needs Playwright with Chromium (`CHROMIUM_PATH` to use an installed one). It uses your Claude plan, no other key.

## What it can't tell you

It finds confusion, missing answers and broken things. It does not predict a conversion rate. Compare with PostHog before and after a change.
