import type { FastifyInstance } from "fastify";
import { prisma } from "@xai/shared";

export async function registerMetricsRoutes(app: FastifyInstance) {
  app.get("/metrics/posts", async (req, reply) => {
    const { limit = "20" } = req.query as { limit?: string };

    const posts = await prisma.publishedPost.findMany({
      orderBy: { postedAt: "desc" },
      take: Number(limit),
      include: { metrics: { orderBy: { recordedAt: "desc" }, take: 1 } },
    });

    return reply.send({ posts });
  });

  app.get("/metrics/summary", async (_req, reply) => {
    const posts = await prisma.publishedPost.findMany({
      select: {
        contentType: true,
        impressions: true,
        likes: true,
        replies: true,
        bookmarks: true,
      },
    });

    const byType = posts.reduce(
      (acc, p) => {
        if (!acc[p.contentType]) {
          acc[p.contentType] = { count: 0, impressions: 0, likes: 0, replies: 0 };
        }
        acc[p.contentType].count++;
        acc[p.contentType].impressions += p.impressions;
        acc[p.contentType].likes += p.likes;
        acc[p.contentType].replies += p.replies;
        return acc;
      },
      {} as Record<string, { count: number; impressions: number; likes: number; replies: number }>
    );

    return reply.send({ byType, total: posts.length });
  });
}
