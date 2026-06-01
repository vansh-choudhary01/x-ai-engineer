import { prisma } from "@xai/shared";
import { createLogger } from "@xai/utils";

const log = createLogger("learning-loop");

interface StylePerformance {
  mode: string;
  avgLikes: number;
  avgImpressions: number;
  avgReplies: number;
  count: number;
  engagementRate: number;
}

export async function runLearningLoop(): Promise<void> {
  log.info("Running 24h learning loop");

  // Fetch posts from last 7 days with metrics
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const posts = await prisma.publishedPost.findMany({
    where: { postedAt: { gte: since }, impressions: { gt: 0 } },
    include: { approvalQueue: { select: { content: true } } },
  });

  if (posts.length < 5) {
    log.info("Not enough data for learning loop");
    return;
  }

  // Group by style mode
  const byStyle = new Map<string, StylePerformance>();

  for (const post of posts) {
    const content = post.approvalQueue?.content as Record<string, unknown> | null;
    const mode = (content?.styleMode as string) ?? "technical";

    if (!byStyle.has(mode)) {
      byStyle.set(mode, {
        mode,
        avgLikes: 0,
        avgImpressions: 0,
        avgReplies: 0,
        count: 0,
        engagementRate: 0,
      });
    }

    const perf = byStyle.get(mode)!;
    perf.count++;
    perf.avgLikes += post.likes;
    perf.avgImpressions += post.impressions;
    perf.avgReplies += post.replies;
  }

  // Compute averages and engagement rates
  for (const [, perf] of byStyle) {
    perf.avgLikes /= perf.count;
    perf.avgImpressions /= perf.count;
    perf.avgReplies /= perf.count;
    perf.engagementRate =
      perf.avgImpressions > 0
        ? (perf.avgLikes + perf.avgReplies * 2) / perf.avgImpressions
        : 0;
  }

  log.info({ styles: Object.fromEntries(byStyle) }, "Style performance analysis");

  // Update style example weights based on engagement
  const topStyle = [...byStyle.values()].sort(
    (a, b) => b.engagementRate - a.engagementRate
  )[0];

  if (topStyle) {
    // Boost weight of top-performing style examples
    await prisma.styleExample.updateMany({
      where: { mode: topStyle.mode },
      data: { weight: { increment: 0.1 } },
    });

    log.info(
      { mode: topStyle.mode, engagementRate: topStyle.engagementRate },
      "Boosted top style"
    );
  }

  // Identify top-performing topics
  const topPosts = posts
    .sort((a, b) => b.likes + b.replies * 2 - (a.likes + a.replies * 2))
    .slice(0, 10);

  log.info(
    { topPosts: topPosts.map((p) => ({ id: p.id, likes: p.likes, replies: p.replies })) },
    "Top performing posts"
  );
}
