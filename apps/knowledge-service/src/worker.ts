import { createWorker, QUEUE_NAMES, createLogger } from "@xai/utils";
import { prisma } from "@xai/shared";
import type { KnowledgeJob } from "@xai/types";
import { knowledgeGraph } from "./agents/knowledge-graph";

const log = createLogger("knowledge:worker");

export function startKnowledgeWorker() {
  const worker = createWorker<KnowledgeJob>(
    QUEUE_NAMES.KNOWLEDGE,
    async (job) => {
      const { classifiedContentId } = job.data;

      const classified = await prisma.classifiedContent.findUnique({
        where: { id: classifiedContentId },
        include: { rawContent: true },
      });

      if (!classified) {
        log.warn({ classifiedContentId }, "Classified content not found");
        return;
      }

      // Check if already processed
      const existing = await prisma.knowledgeItem.findUnique({
        where: { classifiedContentId },
      });
      if (existing) return;

      await knowledgeGraph.invoke({
        classifiedContentId,
        content: classified.rawContent.content,
        url: classified.rawContent.url,
        topics: classified.topics,
      });
    },
    2
  );

  worker.on("failed", (job, err) =>
    log.error({ jobId: job?.id, err }, "Knowledge job failed")
  );

  return worker;
}
