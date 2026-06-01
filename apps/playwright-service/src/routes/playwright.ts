import type { FastifyInstance } from "fastify";
import { isLoggedIn } from "../browser";
import { collectXContent } from "../actions/collect";
import { postTweet, replyToTweet, getTweetMetrics } from "../actions/post";
import { enqueue, QUEUE_NAMES } from "@xai/utils";
import { storeAndEnqueue } from "../../collector-service/src/store";

export async function registerPlaywrightRoutes(app: FastifyInstance) {
  app.get("/playwright/status", async (_req, reply) => {
    const loggedIn = await isLoggedIn();
    return reply.send({ loggedIn, timestamp: new Date().toISOString() });
  });

  app.post("/playwright/collect", async (_req, reply) => {
    const items = await collectXContent();
    const stored = await storeAndEnqueue(items);
    return reply.send({ collected: items.length, stored });
  });

  app.post("/playwright/post", async (req, reply) => {
    const { text } = req.body as { text: string };
    const tweetId = await postTweet(text);
    return reply.send({ tweetId });
  });

  app.post("/playwright/reply", async (req, reply) => {
    const { text, tweetUrl } = req.body as { text: string; tweetUrl: string };
    const tweetId = await replyToTweet(text, tweetUrl);
    return reply.send({ tweetId });
  });

  app.post("/playwright/metrics", async (req, reply) => {
    const { tweetUrl } = req.body as { tweetUrl: string };
    const metrics = await getTweetMetrics(tweetUrl);
    return reply.send(metrics);
  });

  app.post("/playwright/publish/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    await enqueue(QUEUE_NAMES.PUBLISH, "publish", { approvalItemId: id });
    return reply.send({ queued: id });
  });
}
