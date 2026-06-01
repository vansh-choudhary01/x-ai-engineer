// Playwright-backed publisher client.
// Delegates all posting actions to playwright-service via its HTTP API.
// Replaces the old OAuth-based twitter-client.ts entirely.

import { createLogger } from "@xai/utils";

const log = createLogger("publisher:playwright-client");
const PLAYWRIGHT_URL = `http://localhost:${process.env.PLAYWRIGHT_PORT ?? 3008}`;

async function playwrightPost(path: string, body: unknown): Promise<{ tweetId: string }> {
  const res = await fetch(`${PLAYWRIGHT_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(3 * 60 * 1000), // 3 min for human delays
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Playwright service error ${res.status}: ${text}`);
  }

  return res.json() as Promise<{ tweetId: string }>;
}

export async function postTweet(text: string): Promise<string> {
  const { tweetId } = await playwrightPost("/playwright/post", { text });
  log.info({ tweetId }, "Tweet posted");
  return tweetId;
}

export async function replyToTweet(text: string, tweetUrl: string): Promise<string> {
  const { tweetId } = await playwrightPost("/playwright/reply", { text, tweetUrl });
  log.info({ tweetId, tweetUrl }, "Reply posted");
  return tweetId;
}

export async function getTweetMetrics(
  tweetUrl: string
): Promise<{ impressions: number; likes: number; replies: number; bookmarks: number }> {
  const res = await fetch(`${PLAYWRIGHT_URL}/playwright/metrics`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tweetUrl }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) return { impressions: 0, likes: 0, replies: 0, bookmarks: 0 };
  return res.json() as Promise<{ impressions: number; likes: number; replies: number; bookmarks: number }>;
}
