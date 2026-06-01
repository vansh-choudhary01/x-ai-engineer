import type { FastifyInstance } from "fastify";
import { getQueue, QUEUE_NAMES } from "@xai/utils";
import type { ContentSource } from "@xai/types";

const SOURCES: ContentSource[] = [
  "github",
  "hackernews",
  "reddit",
  "arxiv",
  "twitter",
];

export async function registerCollectorRoutes(app: FastifyInstance) {
  // Trigger collection for all sources
  app.post("/collect/all", async (_req, reply) => {
    const queue = getQueue(QUEUE_NAMES.COLLECT);
    for (const source of SOURCES) {
      await queue.add("collect", { source });
    }
    return reply.send({ queued: SOURCES.length });
  });

  // Trigger collection for a specific source
  app.post<{ Params: { source: string } }>(
    "/collect/:source",
    async (req, reply) => {
      const { source } = req.params;
      if (!SOURCES.includes(source as ContentSource)) {
        return reply.status(400).send({ error: "Unknown source" });
      }
      const queue = getQueue(QUEUE_NAMES.COLLECT);
      await queue.add("collect", { source });
      return reply.send({ queued: source });
    }
  );

  // Queue stats
  app.get("/collect/stats", async (_req, reply) => {
    const queue = getQueue(QUEUE_NAMES.COLLECT);
    const [waiting, active, completed, failed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
    ]);
    return reply.send({ waiting, active, completed, failed });
  });
}
