import type { Page } from "playwright";
import { getBrowserContext } from "../browser";
import { humanDelay, humanScroll, readingDelay } from "./behavior";
import { createLogger } from "@xai/utils";
import type { RawContent } from "@xai/types";

const log = createLogger("playwright:collect");

interface ScrapedTweet {
  tweetId: string;
  author: string;
  content: string;
  timestamp: string;
  url: string;
  likes: number;
  replies: number;
  reposts: number;
}

const AI_SEARCH_TERMS = [
  "LLM inference",
  "AI agents MCP",
  "open source LLM",
  "transformer GPU optimization",
];

async function scrapeTweetsFromPage(page: Page): Promise<ScrapedTweet[]> {
  await readingDelay();
  await humanScroll(page, randomInt(2, 5));

  const tweets = await page.evaluate(() => {
    const articles = Array.from(document.querySelectorAll('article[data-testid="tweet"]'));
    return articles.slice(0, 15).map((el) => {
      const tweetLink = el.querySelector('a[href*="/status/"]') as HTMLAnchorElement | null;
      const href = tweetLink?.href ?? "";
      const tweetId = href.match(/\/status\/(\d+)/)?.[1] ?? "";
      const authorEl = el.querySelector('[data-testid="User-Name"] a') as HTMLAnchorElement | null;
      const author = authorEl?.href?.split("/").pop() ?? "";
      const contentEl = el.querySelector('[data-testid="tweetText"]');
      const content = contentEl?.textContent ?? "";
      const timeEl = el.querySelector("time");
      const timestamp = timeEl?.getAttribute("datetime") ?? new Date().toISOString();

      const getMetric = (testId: string) => {
        const el2 = el.querySelector(`[data-testid="${testId}"]`);
        return parseInt(el2?.textContent?.replace(/[^0-9]/g, "") ?? "0", 10) || 0;
      };

      return {
        tweetId,
        author,
        content,
        timestamp,
        url: href,
        likes: getMetric("like"),
        replies: getMetric("reply"),
        reposts: getMetric("retweet"),
      };
    }).filter((t) => t.tweetId && t.content);
  });

  return tweets;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function collectFromFeed(): Promise<RawContent[]> {
  const ctx = await getBrowserContext();
  const page = await ctx.newPage();
  const results: RawContent[] = [];

  try {
    await page.goto("https://x.com/home", { waitUntil: "networkidle", timeout: 20000 });
    await readingDelay();

    const tweets = await scrapeTweetsFromPage(page);
    for (const t of tweets) {
      results.push({
        source: "twitter",
        externalId: `tweet_${t.tweetId}`,
        author: t.author,
        content: t.content,
        url: t.url,
        timestamp: t.timestamp,
        metadata: { likes: t.likes, replies: t.replies, reposts: t.reposts },
      });
    }

    log.info({ count: results.length }, "Collected from feed");
  } catch (err) {
    log.error({ err }, "Feed collection failed");
  } finally {
    await page.close();
  }

  return results;
}

export async function collectFromSearch(query: string): Promise<RawContent[]> {
  const ctx = await getBrowserContext();
  const page = await ctx.newPage();
  const results: RawContent[] = [];

  try {
    const encoded = encodeURIComponent(query);
    await page.goto(`https://x.com/search?q=${encoded}&f=live`, {
      waitUntil: "networkidle",
      timeout: 20000,
    });
    await readingDelay();

    const tweets = await scrapeTweetsFromPage(page);
    for (const t of tweets) {
      results.push({
        source: "twitter",
        externalId: `tweet_${t.tweetId}`,
        author: t.author,
        content: t.content,
        url: t.url,
        timestamp: t.timestamp,
        metadata: { likes: t.likes, replies: t.replies, reposts: t.reposts, query },
      });
    }

    log.info({ query, count: results.length }, "Collected from search");
  } catch (err) {
    log.error({ err, query }, "Search collection failed");
  } finally {
    await page.close();
  }

  return results;
}

export async function collectXContent(): Promise<RawContent[]> {
  const all: RawContent[] = [];

  // Collect from home feed
  const feed = await collectFromFeed();
  all.push(...feed);

  // Collect from each AI search term
  for (const term of AI_SEARCH_TERMS) {
    await humanDelay(3000, 8000);
    const searched = await collectFromSearch(term);
    all.push(...searched);
  }

  // Deduplicate by externalId
  const seen = new Set<string>();
  return all.filter((item) => {
    if (seen.has(item.externalId)) return false;
    seen.add(item.externalId);
    return true;
  });
}
