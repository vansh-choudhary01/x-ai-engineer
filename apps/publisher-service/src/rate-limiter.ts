import { prisma } from "@xai/shared";
import { createLogger } from "@xai/utils";

const log = createLogger("publisher:rate-limit");

const LIMITS = {
  reply: { max: Number(process.env.MAX_REPLIES_PER_HOUR ?? 10), windowMs: 60 * 60 * 1000 },
  thread: { max: Number(process.env.MAX_THREADS_PER_DAY ?? 3), windowMs: 24 * 60 * 60 * 1000 },
  post: { max: Number(process.env.MAX_POSTS_PER_DAY ?? 10), windowMs: 24 * 60 * 60 * 1000 },
};

export async function checkRateLimit(
  action: "reply" | "thread" | "post"
): Promise<boolean> {
  const limit = LIMITS[action];
  const windowEnd = new Date(Date.now() + limit.windowMs);

  // Find or create current window
  const existing = await prisma.rateLimit.findFirst({
    where: {
      action,
      windowEnd: { gt: new Date() },
    },
    orderBy: { windowEnd: "desc" },
  });

  if (!existing) {
    await prisma.rateLimit.create({
      data: { action, count: 1, windowEnd },
    });
    return true;
  }

  if (existing.count >= limit.max) {
    log.warn({ action, count: existing.count, max: limit.max }, "Rate limit exceeded");
    return false;
  }

  await prisma.rateLimit.update({
    where: { id: existing.id },
    data: { count: { increment: 1 } },
  });

  return true;
}
