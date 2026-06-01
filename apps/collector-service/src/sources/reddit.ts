import axios from "axios";
import type { RawContent } from "@xai/types";

const SUBREDDITS = ["MachineLearning", "LocalLLaMA", "artificial", "singularity"];

interface RedditPost {
  data: {
    id: string;
    title: string;
    selftext: string;
    url: string;
    author: string;
    created_utc: number;
    score: number;
    permalink: string;
  };
}

export async function fetchReddit(): Promise<RawContent[]> {
  const results: RawContent[] = [];

  for (const sub of SUBREDDITS) {
    try {
      const { data } = await axios.get(
        `https://www.reddit.com/r/${sub}/hot.json?limit=10`,
        { headers: { "User-Agent": "xai-engineer-bot/1.0" } }
      );

      const posts: RedditPost[] = data.data.children;
      for (const post of posts) {
        const p = post.data;
        results.push({
          source: "reddit" as const,
          externalId: `reddit_${p.id}`,
          author: p.author,
          content: `${p.title}\n${p.selftext.slice(0, 500)}`,
          url: `https://reddit.com${p.permalink}`,
          timestamp: new Date(p.created_utc * 1000).toISOString(),
          metadata: { score: p.score, subreddit: sub },
        });
      }
    } catch {
      // skip failed subreddit
    }
  }

  return results;
}
