import { createWorker, enqueue, QUEUE_NAMES, createLogger } from "@xai/utils";
import { prisma } from "@xai/shared";
import { postTweet, replyToTweet, getTweetMetrics } from "./playwright-client";
import { checkRateLimit } from "./rate-limiter";

const log = createLogger("publisher:worker");

interface PublishJob {
  approvalItemId: string;
}

interface MetricsJob {
  publishedPostId: string;
  tweetId: string;
}

export function startPublisherWorker() {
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
        // Re-queue with delay
        await enqueue(QUEUE_NAMES.PUBLISH, "publish", { approvalItemId }, { delay: 60 * 60 * 1000 });
        return;
      }

      let tweetId: string;
      let publishedContent: string;

      if (contentType === "reply") {
        const reply = content as { reply: string; tweetId: string };
        tweetId = await replyToTweet(reply.reply, (reply as { reply: string; tweetUrl?: string; tweetId?: string }).tweetUrl ?? `https://x.com/i/web/status/${reply.tweetId}`);
        publishedContent = reply.reply;
      } else if (contentType === "thread") {
        const thread = content as { tweets: Array<{ position: number; content: string }> };
        const sorted = thread.tweets.sort((a, b) => a.position - b.position);

        // Post first tweet, then reply to each
        tweetId = await postTweet(sorted[0].content);
        publishedContent = sorted[0].content;

        let lastId = tweetId;
        for (let i = 1; i < sorted.length; i++) {
          lastId = await replyToTweet(sorted[i].content, lastId);
          await new Promise((r) => setTimeout(r, 2000)); // 2s between tweets
        }
      } else {
        const post = content as { text: string };
        tweetId = await postTweet(post.text);
        publishedContent = post.text;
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

      // Schedule metrics collection in 24h
      await enqueue(
        QUEUE_NAMES.METRICS,
        "collect-metrics",
        { publishedPostId: published.id, tweetUrl: `https://x.com/i/web/status/${tweetId}` },
        { delay: 24 * 60 * 60 * 1000 }
      );

      // Store in memory
      await enqueue(QUEUE_NAMES.MEMORY, "store", {
        type: contentType === "reply" ? "reply" : "tweet",
        content: publishedContent,
        topics: [],
      });

      log.info({ tweetId, contentType }, "Content published");
    },
    1
  );

  const metricsWorker = createWorker<MetricsJob>(
    QUEUE_NAMES.METRICS,
    async (job) => {
      const { publishedPostId, tweetId } = job.data;

      try {
        const { tweetUrl } = job.data as { publishedPostId: string; tweetUrl: string };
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

        log.info({ tweetId, metrics }, "Metrics collected");
      } catch (err) {
        log.error({ err, tweetId }, "Failed to collect metrics");
      }
    },
    2
  );

  publishWorker.on("failed", (job, err) =>
    log.error({ jobId: job?.id, err }, "Publish job failed")
  );
  metricsWorker.on("failed", (job, err) =>
    log.error({ jobId: job?.id, err }, "Metrics job failed")
  );

  return { publishWorker, metricsWorker };
}
