import type { FastifyInstance } from "fastify";
import { prisma } from "@xai/shared";
import { enqueue, QUEUE_NAMES } from "@xai/utils";
import { z } from "zod";

const ReviewSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().optional(),
});

// When content is approved, store it as a style example for local style learning
async function learnFromApproval(approvalId: string): Promise<void> {
  const item = await prisma.approvalQueue.findUnique({ where: { id: approvalId } });
  if (!item) return;

  const content = item.content as Record<string, unknown>;
  const styleMode = (content.styleMode as string) ?? "technical";

  let text = "";
  if (item.contentType === "reply") {
    text = (content.reply as string) ?? "";
  } else if (item.contentType === "thread") {
    const tweets = content.tweets as Array<{ position: number; content: string }>;
    text = tweets?.[0]?.content ?? "";
  } else {
    text = (content.text as string) ?? "";
  }

  if (text.length > 20) {
    await prisma.styleExample.create({
      data: { mode: styleMode, content: text, weight: 1.2 }, // approved = higher weight
    });
  }
}

export async function registerApprovalRoutes(app: FastifyInstance) {
  app.get("/approval/pending", async (_req, reply) => {
    const items = await prisma.approvalQueue.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: 50,
    });
    return reply.send({ items });
  });

  app.patch<{ Params: { id: string } }>("/approval/:id", async (req, reply) => {
    const { id } = req.params;
    const { status, reviewNote } = ReviewSchema.parse(req.body);

    const item = await prisma.approvalQueue.update({
      where: { id },
      data: { status, reviewNote, reviewedAt: new Date() },
    });

    if (status === "APPROVED") {
      await enqueue(QUEUE_NAMES.PUBLISH, "publish", { approvalItemId: id });
      await learnFromApproval(id).catch(() => {}); // non-blocking
    }

    return reply.send({ item });
  });

  app.post("/approval/bulk-approve", async (req, reply) => {
    const { ids } = req.body as { ids: string[] };

    await prisma.approvalQueue.updateMany({
      where: { id: { in: ids }, status: "PENDING" },
      data: { status: "APPROVED", reviewedAt: new Date() },
    });

    for (const id of ids) {
      await enqueue(QUEUE_NAMES.PUBLISH, "publish", { approvalItemId: id });
      await learnFromApproval(id).catch(() => {});
    }

    return reply.send({ approved: ids.length });
  });

  app.get("/approval/stats", async (_req, reply) => {
    const [pending, approved, rejected, posted] = await Promise.all([
      prisma.approvalQueue.count({ where: { status: "PENDING" } }),
      prisma.approvalQueue.count({ where: { status: "APPROVED" } }),
      prisma.approvalQueue.count({ where: { status: "REJECTED" } }),
      prisma.approvalQueue.count({ where: { status: "POSTED" } }),
    ]);
    return reply.send({ pending, approved, rejected, posted });
  });
}
