import axios from "axios";
import crypto from "crypto";
import { createLogger } from "@xai/utils";

const log = createLogger("publisher:twitter");

function oauthSign(method: string, url: string, params: Record<string, string>): string {
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: process.env.X_API_KEY!,
    oauth_nonce: crypto.randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: process.env.X_ACCESS_TOKEN!,
    oauth_version: "1.0",
  };

  const allParams = { ...params, ...oauthParams };
  const sortedParams = Object.keys(allParams)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(allParams[k])}`)
    .join("&");

  const baseString = [
    method.toUpperCase(),
    encodeURIComponent(url),
    encodeURIComponent(sortedParams),
  ].join("&");

  const signingKey = `${encodeURIComponent(process.env.X_API_SECRET!)}&${encodeURIComponent(process.env.X_ACCESS_TOKEN_SECRET!)}`;
  const signature = crypto
    .createHmac("sha1", signingKey)
    .update(baseString)
    .digest("base64");

  oauthParams.oauth_signature = signature;

  const authHeader =
    "OAuth " +
    Object.keys(oauthParams)
      .sort()
      .map((k) => `${encodeURIComponent(k)}="${encodeURIComponent(oauthParams[k])}"`)
      .join(", ");

  return authHeader;
}

export async function postTweet(text: string): Promise<string> {
  const url = "https://api.twitter.com/2/tweets";
  const authHeader = oauthSign("POST", url, {});

  const { data } = await axios.post(
    url,
    { text },
    {
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
    }
  );

  log.info({ tweetId: data.data.id }, "Tweet posted");
  return data.data.id as string;
}

export async function replyToTweet(text: string, replyToId: string): Promise<string> {
  const url = "https://api.twitter.com/2/tweets";
  const authHeader = oauthSign("POST", url, {});

  const { data } = await axios.post(
    url,
    { text, reply: { in_reply_to_tweet_id: replyToId } },
    {
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
    }
  );

  log.info({ tweetId: data.data.id, replyToId }, "Reply posted");
  return data.data.id as string;
}

export async function getTweetMetrics(
  tweetId: string
): Promise<{ impressions: number; likes: number; replies: number; bookmarks: number }> {
  const { data } = await axios.get(
    `https://api.twitter.com/2/tweets/${tweetId}`,
    {
      params: { "tweet.fields": "public_metrics,non_public_metrics" },
      headers: { Authorization: `Bearer ${process.env.X_BEARER_TOKEN}` },
    }
  );

  const m = data.data.public_metrics ?? {};
  return {
    impressions: m.impression_count ?? 0,
    likes: m.like_count ?? 0,
    replies: m.reply_count ?? 0,
    bookmarks: m.bookmark_count ?? 0,
  };
}
