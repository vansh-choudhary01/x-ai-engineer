import { createWorker, QUEUE_NAMES, createLogger } from "@xai/utils";
import type { ReplyJob } from "@xai/types";
import { replyGraph } from "./agents/reply-graph";

const log = createLogger("comment:worker");

export function startCommentWorker() {
  const worker = createWorker<ReplyJob>(
    QUEUE_NAMES.REPLY,
    async (job) => {
      const { tweetId, tweetContent, tweetAuthor, tweetUrl } = job.data;
      log.info({ tweetId }, "Generating reply");

      await replyGraph.invoke({
        tweetId,
        tweetContent,
        tweetAuthor,
        tweetUrl,
      });
    },
    2
  );

  worker.on("failed", (job, err) =>
    log.error({ jobId: job?.id, err }, "Reply job failed")
  );

  return worker;
}
