import { getBrowserContext } from "../browser";
import { humanType, humanClick, humanDelay, postingDelay, replyDelay } from "./behavior";
import { createLogger } from "@xai/utils";

const log = createLogger("playwright:post");

export async function postTweet(text: string): Promise<string> {
  await postingDelay();

  const ctx = await getBrowserContext();
  const page = await ctx.newPage();

  try {
    await page.goto("https://x.com/home", { waitUntil: "networkidle", timeout: 20000 });
    await humanDelay(2000, 4000);

    // Click the compose box
    await humanClick(page, '[data-testid="tweetTextarea_0"]');
    await humanDelay(500, 1200);

    // Type the tweet
    await humanType(page, '[data-testid="tweetTextarea_0"]', text);
    await humanDelay(1500, 3000);

    // Click Post button
    await humanClick(page, '[data-testid="tweetButtonInline"]');
    await humanDelay(2000, 4000);

    // Extract the tweet ID from the confirmation or URL
    // X shows a toast — navigate to profile to find the latest tweet
    await page.goto("https://x.com/home", { waitUntil: "networkidle", timeout: 15000 });
    await humanDelay(2000, 3000);

    const tweetId = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a[href*="/status/"]'));
      const href = links[0]?.getAttribute("href") ?? "";
      return href.match(/\/status\/(\d+)/)?.[1] ?? `local_${Date.now()}`;
    });

    log.info({ tweetId }, "Tweet posted via Playwright");
    return tweetId;
  } finally {
    await page.close();
  }
}

export async function replyToTweet(text: string, tweetUrl: string): Promise<string> {
  await replyDelay();

  const ctx = await getBrowserContext();
  const page = await ctx.newPage();

  try {
    await page.goto(tweetUrl, { waitUntil: "networkidle", timeout: 20000 });
    await humanDelay(2000, 5000);

    // Click the reply button on the tweet
    await humanClick(page, '[data-testid="reply"]');
    await humanDelay(1000, 2000);

    // Type reply in the modal textarea
    const replyBox = '[data-testid="tweetTextarea_0"]';
    await page.waitForSelector(replyBox, { timeout: 8000 });
    await humanType(page, replyBox, text);
    await humanDelay(1500, 3000);

    // Submit
    await humanClick(page, '[data-testid="tweetButton"]');
    await humanDelay(2000, 4000);

    // Get the new tweet ID from the page
    const tweetId = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a[href*="/status/"]'));
      const href = links[0]?.getAttribute("href") ?? "";
      return href.match(/\/status\/(\d+)/)?.[1] ?? `local_${Date.now()}`;
    });

    log.info({ tweetId, replyTo: tweetUrl }, "Reply posted via Playwright");
    return tweetId;
  } finally {
    await page.close();
  }
}

export async function postThread(
  tweets: Array<{ position: number; content: string }>
): Promise<string> {
  await postingDelay();

  const sorted = tweets.sort((a, b) => a.position - b.position);
  const ctx = await getBrowserContext();
  const page = await ctx.newPage();

  try {
    await page.goto("https://x.com/compose/tweet", {
      waitUntil: "networkidle",
      timeout: 20000,
    });
    await humanDelay(2000, 4000);

    // Type first tweet
    const firstBox = '[data-testid="tweetTextarea_0"]';
    await page.waitForSelector(firstBox, { timeout: 8000 });
    await humanType(page, firstBox, sorted[0].content);
    await humanDelay(1000, 2000);

    // Add subsequent tweets via "Add another tweet" button
    for (let i = 1; i < sorted.length; i++) {
      await humanClick(page, '[data-testid="addButton"]');
      await humanDelay(800, 1500);

      const nextBox = `[data-testid="tweetTextarea_${i}"]`;
      await page.waitForSelector(nextBox, { timeout: 5000 });
      await humanType(page, nextBox, sorted[i].content);
      await humanDelay(800, 1500);
    }

    await humanDelay(2000, 4000);
    await humanClick(page, '[data-testid="tweetButton"]');
    await humanDelay(3000, 5000);

    const tweetId = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a[href*="/status/"]'));
      const href = links[0]?.getAttribute("href") ?? "";
      return href.match(/\/status\/(\d+)/)?.[1] ?? `local_${Date.now()}`;
    });

    log.info({ tweetId, tweetCount: sorted.length }, "Thread posted via Playwright");
    return tweetId;
  } finally {
    await page.close();
  }
}

export async function getTweetMetrics(
  tweetUrl: string
): Promise<{ impressions: number; likes: number; replies: number; bookmarks: number }> {
  const ctx = await getBrowserContext();
  const page = await ctx.newPage();

  try {
    await page.goto(tweetUrl, { waitUntil: "networkidle", timeout: 20000 });
    await humanDelay(2000, 4000);

    const metrics = await page.evaluate(() => {
      const getCount = (testId: string) => {
        const el = document.querySelector(`[data-testid="${testId}"]`);
        return parseInt(el?.textContent?.replace(/[^0-9]/g, "") ?? "0", 10) || 0;
      };
      return {
        likes: getCount("like"),
        replies: getCount("reply"),
        reposts: getCount("retweet"),
        bookmarks: getCount("bookmark"),
        impressions: 0, // impressions only visible to account owner via analytics
      };
    });

    return {
      impressions: metrics.impressions,
      likes: metrics.likes,
      replies: metrics.replies,
      bookmarks: metrics.bookmarks,
    };
  } finally {
    await page.close();
  }
}
