/**
 * Posts to the owner's Slack channel through an incoming webhook (saved in D1, request_settings).
 * A webhook posts as the SWFT app, so Slack notifies Elombe; a message sent from their own account wouldn't.
 */
export function cleanWebhook(input) {
  const url = String(input || "").trim();
  return /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9]+\/[A-Za-z0-9]+\/[A-Za-z0-9]+$/.test(url) ? url : null;
}

export async function getWebhook(db) {
  return cleanWebhook((await db.prepare("SELECT slack_webhook FROM request_settings WHERE id = 1").first())?.slack_webhook);
}

export async function saveWebhook(db, url) {
  await db.prepare("INSERT INTO request_settings (id, slack_webhook) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET slack_webhook = excluded.slack_webhook").bind(url).run();
}

/** Slack reads <...> as links and mentions, so a client can't ping the channel or fake a link. */
export const slackText = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** { title, body, url, button }: true when Slack took it. Never throws, never logs the webhook. */
export async function postSlack(db, { title, body, url, button }) {
  try {
    const hook = await getWebhook(db);
    if (!hook) return false;
    const plain = (text) => ({ type: "plain_text", text, emoji: false });
    const blocks = [{ type: "header", text: plain(String(title).slice(0, 150)) }];
    if (body) blocks.push({ type: "section", text: plain(String(body).slice(0, 2900)) });
    if (url) blocks.push({ type: "actions", elements: [{ type: "button", text: plain(button || "Open"), url }] });
    const res = await fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: slackText(body ? `${title}: ${body}` : title).slice(0, 300), blocks }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) console.error("slack refused", res.status);
    return res.ok;
  } catch (err) {
    console.error("slack failed", err?.name || "error");
    return false;
  }
}
