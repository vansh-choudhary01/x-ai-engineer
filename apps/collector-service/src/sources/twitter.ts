import axios from "axios";
import type { RawContent } from "@xai/types";
import { createLogger } from "@xai/utils";

const log = createLogger("collector:twitter");

interface XTweet {
  id: string;
  text: string;
  author_id: string;
  created_at: string;
  public_metrics?: {
    like_count: number;
    reply_count: number;
    retweet_count: number;
    impression_count: number;
  };
}

interface XUser {
  id: string;
  username: string;
}

const AI_SEARCH_QUERIES = [
  "LLM inference optimization lang:en -is:retweet min_faves:50",
  "AI agents MCP protocol lang:en -is:retweet min_faves:30",
  "transformer architecture GPU lang:en -is:retweet min_faves:50",
  "open source LLM release lang:en -is:retweet min_faves:100",
];

export async function fetchXTimeline(): Promise<RawContent[]> {
  const results: RawContent[] = [];

  for (const query of AI_SEARCH_QUERIES) {
    try {
      const { data } = await axios.get(
        "https://api.twitter.com/2/tweets/search/recent",
        {
          params: {
            query,
            max_results: 10,
            "tweet.fields": "created_at,author_id,public_metrics",
            expansions: "author_id",
            "user.fields": "username",
          },
          headers: { Authorization: `Bearer ${process.env.X_BEARER_TOKEN}` },
        }
      );

      const tweets: XTweet[] = data.data ?? [];
      const users: XUser[] = data.includes?.users ?? [];
      const userMap = new Map(users.map((u) => [u.id, u.username]));

      for (const tweet of tweets) {
        results.push({
          source: "twitter" as const,
          externalId: `tweet_${tweet.id}`,
          author: userMap.get(tweet.author_id) ?? tweet.author_id,
          content: tweet.text,
          url: `https://twitter.com/i/web/status/${tweet.id}`,
          timestamp: tweet.created_at,
          metadata: tweet.public_metrics,
        });
      }
    } catch (err) {
      log.warn({ query, err }, "Failed to fetch X timeline");
    }
  }

  return results;
}
