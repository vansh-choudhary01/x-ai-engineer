import { prisma } from "@xai/shared";
import { enqueue, QUEUE_NAMES, createLogger } from "@xai/utils";
import type { RawContent } from "@xai/types";

const log = createLogger("collector:store");

export async function storeAndEnqueue(items: RawContent[]): Promise<number> {
  let stored = 0;

  for (const item of items) {
    try {
      const existing = await prisma.rawContent.findUnique({
        where: { externalId: item.externalId },
      });
      if (existing) continue;

      const record = await prisma.rawContent.create({
        data: {
          source: item.source,
          externalId: item.externalId,
          author: item.author,
          content: item.content,
          url: item.url,
          timestamp: new Date(item.timestamp),
          metadata: item.metadata ?? {},
        },
      });

      await enqueue(QUEUE_NAMES.CLASSIFY, "classify", { rawContentId: record.id });
      stored++;
    } catch (err) {
      log.error({ err, externalId: item.externalId }, "Failed to store content");
    }
  }

  log.info({ stored, total: items.length }, "Content stored and enqueued");
  return stored;
}
