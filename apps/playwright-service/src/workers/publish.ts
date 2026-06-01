import { createWorker, enqueue, QUEUE_NAMES, createLogger } from "@xai/utils";
import { prisma } from "@xai/shared";
import { postTweet, replyToTweet, postThread, getTweetMetrics } from "../actions/post";
import { checkRateLimit } from "../../publisher-service/src/rate-limiter";

const log = createLogger("playwright:publish-worker");

interface PublishJob {
  approvalItemId: string;
}

interface MetricsJob {
  publishedPostId: string;
  tweetUrl: string;
}

export function startPlaywrightPublishWorker() {
  const publishWorker = createWorker<PublishJob>(
    QUEUE_NAMES.PUBLISH,
    async (job) => {
      const { approvalItemId } = job.data;

      const item = await prisma.approvalQueue.findUnique({
        where: { id: approvalItemId },
      });

      if (!item || item.status !== "APPROVED") {
        log.warn({ approvalItemId }, "Item not approved, skipping");
        return;
      }

      const content = item.content as Record<string, unknown>;
      const contentType = item.contentType as "reply" | "thread" | "post";

      const allowed = await checkRateLimit(contentType);
      if (!allowed) {
        await enqueue(QUEUE_NAMES.PUBLISH, "publish", { approvalItemId }, { delay: 60 * 60 * 1000 });
        return;
      }

      let tweetId: string;
      let publishedContent: string;
      let tweetUrl: string;

      if (contentType === "reply") {
        const reply = content as { reply: string; tweetUrl: string };
        tweetId = await replyToTweet(reply.reply, reply.tweetUrl);
        publishedContent = reply.reply;
        tweetUrl = `https://x.com/i/web/status/${tweetId}`;
      } else if (contentType === "thread") {
        const thread = content as { tweets: Array<{ position: number; content: string }> };
        tweetId = await postThread(thread.tweets);
        publishedContent = thread.tweets[0]?.content ?? "";
        tweetUrl = `https://x.com/i/web/status/${tweetId}`;
      } else {
        const post = content as { text: string };
        tweetId = await postTweet(post.text);
        publishedContent = post.text;
        tweetUrl = `https://x.com/i/web/status/${tweetId}`;
      }

      const published = await prisma.publishedPost.create({
        data: {
          approvalQueueId: approvalItemId,
          tweetId,
          contentType,
          content: publishedContent,
          postedAt: new Date(),
        },
      });

      await prisma.approvalQueue.update({
        where: { id: approvalItemId },
        data: { status: "POSTED" },
      });

      // Schedule metrics in 24h
      await enqueue(
        QUEUE_NAMES.METRICS,
        "collect-metrics",
        { publishedPostId: published.id, tweetUrl },
        { delay: 24 * 60 * 60 * 1000 }
      );

      // Store in memory
      await enqueue(QUEUE_NAMES.MEMORY, "store", {
        type: contentType === "reply" ? "reply" : "tweet",
        content: publishedContent,
        topics: [],
      });

      log.info({ tweetId, contentType }, "Content published via Playwright");
    },
    1 // concurrency 1 — one browser action at a time
  );

  const metricsWorker = createWorker<MetricsJob>(
    QUEUE_NAMES.METRICS,
    async (job) => {
      const { publishedPostId, tweetUrl } = job.data;
      try {
        const metrics = await getTweetMetrics(tweetUrl);

        await prisma.publishedPost.update({
          where: { id: publishedPostId },
          data: {
            impressions: metrics.impressions,
            likes: metrics.likes,
            replies: metrics.replies,
            bookmarks: metrics.bookmarks,
            lastMetricsAt: new Date(),
          },
        });

        await prisma.postMetrics.create({
          data: { publishedPostId, ...metrics },
        });

        log.info({ tweetUrl, metrics }, "Metrics collected via Playwright");
      } catch (err) {
        log.error({ err, tweetUrl }, "Failed to collect metrics");
      }
    },
    1
  );

  publishWorker.on("failed", (job, err) =>
    log.error({ jobId: job?.id, err }, "Playwright publish job failed")
  );
  metricsWorker.on("failed", (job, err) =>
    log.error({ jobId: job?.id, err }, "Playwright metrics job failed")
  );

  return { publishWorker, metricsWorker };
}
