import { createWorker, QUEUE_NAMES, createLogger } from "@xai/utils";
import { storeMemory } from "./memory";
import type { MemoryType } from "@xai/types";

const log = createLogger("memory:worker");

interface MemoryJob {
  type: MemoryType;
  content: string;
  topics: string[];
}

export function startMemoryWorker() {
  const worker = createWorker<MemoryJob>(
    QUEUE_NAMES.MEMORY,
    async (job) => {
      const { type, content, topics } = job.data;
      await storeMemory({ type, content, topics });
    },
    3
  );

  worker.on("failed", (job, err) =>
    log.error({ jobId: job?.id, err }, "Memory job failed")
  );

  return worker;
}
