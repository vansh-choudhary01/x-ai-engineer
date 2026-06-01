import { createWorker, enqueue, QUEUE_NAMES, createLogger } from "@xai/utils";
import { prisma } from "@xai/shared";
import type { ClassifyJob } from "@xai/types";
import { classifyContent } from "./classifier";

const log = createLogger("classifier:worker");

export function startClassifierWorker() {
  const worker = createWorker<ClassifyJob>(
    QUEUE_NAMES.CLASSIFY,
    async (job) => {
      const { rawContentId } = job.data;

      const raw = await prisma.rawContent.findUnique({
        where: { id: rawContentId },
      });
      if (!raw) {
        log.warn({ rawContentId }, "Raw content not found");
        return;
      }

      const result = await classifyContent(raw.id, raw.content, raw.url);

      if (!result) {
        // Mark as processed but not relevant
        await prisma.rawContent.update({
          where: { id: rawContentId },
          data: { processed: true },
        });
        return;
      }

      await prisma.$transaction([
        prisma.classifiedContent.create({
          data: {
            rawContentId: raw.id,
            relevanceScore: result.relevanceScore,
            topics: result.topics,
            embeddingId: result.embeddingId,
          },
        }),
        prisma.rawContent.update({
          where: { id: rawContentId },
          data: { processed: true },
        }),
      ]);

      // Push to knowledge pipeline
      const classified = await prisma.classifiedContent.findUnique({
        where: { rawContentId: raw.id },
      });
      if (classified) {
        await enqueue(QUEUE_NAMES.KNOWLEDGE, "extract", {
          classifiedContentId: classified.id,
        });
      }

      log.info({ rawContentId, score: result.relevanceScore }, "Classified");
    },
    3
  );

  worker.on("failed", (job, err) =>
    log.error({ jobId: job?.id, err }, "Classify job failed")
  );

  return worker;
}
