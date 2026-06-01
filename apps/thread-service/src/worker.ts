import { createWorker, QUEUE_NAMES, createLogger } from "@xai/utils";
import type { ThreadJob } from "@xai/types";
import { threadGraph } from "./agents/thread-graph";

const log = createLogger("thread:worker");

export function startThreadWorker() {
  const worker = createWorker<ThreadJob>(
    QUEUE_NAMES.THREAD,
    async (job) => {
      const { sourceUrl, sourceType, title, summary } = job.data;
      log.info({ sourceUrl, sourceType }, "Generating thread");
      await threadGraph.invoke({ sourceUrl, sourceType, title, summary });
    },
    1
  );

  worker.on("failed", (job, err) =>
    log.error({ jobId: job?.id, err }, "Thread job failed")
  );

  return worker;
}
