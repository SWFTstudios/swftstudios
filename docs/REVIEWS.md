# Google review requests

Asks a customer for a Google review after a job, by email, without anyone remembering to. SWFT Studios uses it for its own clients, and each client who buys it gets their own setup in the same place: **Admin > Reviews**.

**What the customer gets:** a thank-you right away, the review ask a few minutes later, and one follow-up (7 days by default) if they never opened the review page. Then nothing more. Email only; texts would need a texting service such as Twilio.

## SWFT's own clients

It starts when the final payment is in, whichever comes first:

- **You press Paid in full** on the project (Admin > Projects). This works for any amount and any way of paying. It also ticks the project's "Final payment" step.
- **Stripe's final payment lands** on the project. What counts as final doesn't depend on the amount: see "Final payments on an existing project" in [PAYMENTS.md](PAYMENTS.md). A deposit never starts it. A bank transfer isn't "paid" when checkout finishes, so press Paid in full when that money arrives.

Emails go to the email on the project. A project only starts it once. Changing the step's status by hand does not email anyone. **Demo projects run as a test**: they can be pressed again and again, with about 2 minutes between emails.

## Setting up a client (about 10 minutes)

1. Admin > Reviews > **Add business**.
2. Paste their **Google review link**. The owner, or you as a manager of their profile, gets it on a computer: Google Business Profile > Read reviews > Get more reviews ([Google's steps](https://support.google.com/business/answer/16816815?hl=en)). The profile has to be verified first.
3. Fill in where replies go, the sign-off and the business address. Adjust the timing and wording if they want.
4. **Send me a test** and check all three emails.
5. Send the owner **their private page**. They can add it to their phone's home screen. After each job they type a name and an email, and that's it.

Emails come from the business's name at `reviews@swftstudios.com`, and replies go to the owner, so there is nothing to set up on their domain. To send from their own domain later, verify it in Resend and add it to `SENDER_DOMAINS` in `functions/_lib/reviews.js`.

**Their own tools can add customers too.** Zapier, Make or a booking tool sends `POST https://www.swftstudios.com/api/reviews` with the header `X-Review-Link: <the part after #c= in their link>` and JSON `{ "name": "...", "email": "...", "ref": "job or invoice number" }`.

## Rules it follows

- [Google's policy](https://support.google.com/business/answer/7400114): nothing offered in return, never only happy customers, never telling people what to write. Keep that in mind when changing the wording.
- One ask per person per business every 6 months. 50 customers a day per private link.
- Every email has "Don't email me again". It covers that business only.
- Someone who presses the review button doesn't get the follow-up. Google doesn't say who actually left a review, so "opened Google" is the closest count. Some work email systems open links by themselves, which can count as opened.

## How it works

`functions/_lib/reviews.js` has the logic. Tables are in migration `0015_reviews.sql`. Each customer has a next email and a time for it. The Worker in `workers/reviews` calls `POST /api/reviews/run` every 2 minutes, which sends what's due. Failed emails are retried up to 5 times. If the timer stops, Admin > Reviews says emails are overdue.

## Going live

1. Apply the migration: `npx wrangler d1 migrations apply swft-portal --remote`. (`0014` was applied without being recorded; it is safe to run again.)
2. Merge to `main`.
3. Deploy the timer: `cd workers/reviews && npx wrangler deploy`. No secrets needed.
4. In Admin > Reviews > SWFT Studios, add the Google review link. Nothing sends before that.

Tests: `npm run test:admin` (`tests/admin/reviews.test.mjs`).
