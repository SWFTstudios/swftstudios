// The timer for review emails. Pages can't run on a schedule, so this asks the site to send what's due.
// All the logic is in functions/_lib/reviews.js. No secrets here.
export default {
  async scheduled(_event, env) {
    const res = await fetch(`${env.SITE}/api/reviews/run`, { method: "POST" });
    if (!res.ok) throw new Error(`review run failed: ${res.status}`);
  },
  async fetch() {
    return new Response("Not found", { status: 404 });
  },
};
