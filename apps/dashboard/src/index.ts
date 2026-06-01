import Fastify from "fastify";
import { createLogger, getQueue, QUEUE_NAMES } from "@xai/utils";
import { prisma } from "@xai/shared";

const log = createLogger("dashboard");

const SERVICES = [
  { name: "collector", port: process.env.COLLECTOR_PORT ?? 3001 },
  { name: "classifier", port: process.env.CLASSIFIER_PORT ?? 3002 },
  { name: "knowledge", port: process.env.KNOWLEDGE_PORT ?? 3003 },
  { name: "memory", port: process.env.MEMORY_PORT ?? 3004 },
  { name: "comment", port: process.env.COMMENT_PORT ?? 3005 },
  { name: "thread", port: process.env.THREAD_PORT ?? 3006 },
  { name: "publisher", port: process.env.PUBLISHER_PORT ?? 3007 },
  { name: "playwright", port: process.env.PLAYWRIGHT_PORT ?? 3008 },
];

async function checkService(name: string, port: string | number): Promise<{ name: string; status: string }> {
  try {
    const res = await fetch(`http://localhost:${port}/health`, {
      signal: AbortSignal.timeout(2000),
    });
    return { name, status: res.ok ? "up" : "degraded" };
  } catch {
    return { name, status: "down" };
  }
}

async function checkOllama(): Promise<{ running: boolean; models: string[] }> {
  try {
    const res = await fetch(`${process.env.OLLAMA_URL ?? "http://localhost:11434"}/api/tags`, {
      signal: AbortSignal.timeout(2000),
    });
    const data = (await res.json()) as { models?: Array<{ name: string }> };
    return { running: true, models: data.models?.map((m) => m.name) ?? [] };
  } catch {
    return { running: false, models: [] };
  }
}

async function getQueueStats() {
  const names = Object.values(QUEUE_NAMES);
  const stats: Record<string, { waiting: number; active: number; failed: number }> = {};
  for (const name of names) {
    try {
      const q = getQueue(name);
      const [waiting, active, failed] = await Promise.all([
        q.getWaitingCount(),
        q.getActiveCount(),
        q.getFailedCount(),
      ]);
      stats[name] = { waiting, active, failed };
    } catch {
      stats[name] = { waiting: -1, active: -1, failed: -1 };
    }
  }
  return stats;
}

function html(content: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>XAI Engineer Dashboard</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <meta http-equiv="refresh" content="30"/>
</head>
<body class="bg-gray-950 text-gray-100 font-mono p-6">
  <div class="max-w-6xl mx-auto">
    <div class="flex items-center justify-between mb-8">
      <h1 class="text-2xl font-bold text-white">⚡ XAI Engineer</h1>
      <span class="text-xs text-gray-500">auto-refresh 30s · ${new Date().toLocaleTimeString()}</span>
    </div>
    ${content}
  </div>
</body>
</html>`;
}

function card(title: string, body: string): string {
  return `<div class="bg-gray-900 border border-gray-800 rounded-lg p-4 mb-4">
    <h2 class="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3">${title}</h2>
    ${body}
  </div>`;
}

function badge(text: string, color: string): string {
  return `<span class="inline-block px-2 py-0.5 rounded text-xs font-bold bg-${color}-900 text-${color}-300">${text}</span>`;
}

async function bootstrap() {
  const app = Fastify({ logger: false });

  app.get("/", async (_req, reply) => {
    const [services, ollama, queueStats, approvalStats, recentPosts] = await Promise.all([
      Promise.all(SERVICES.map((s) => checkService(s.name, s.port))),
      checkOllama(),
      getQueueStats(),
      prisma.approvalQueue.groupBy({ by: ["status"], _count: true }),
      prisma.publishedPost.findMany({
        orderBy: { postedAt: "desc" },
        take: 10,
        select: { tweetId: true, contentType: true, content: true, likes: true, replies: true, postedAt: true },
      }),
    ]);

    const approvalMap = Object.fromEntries(approvalStats.map((s) => [s.status, s._count]));

    const servicesHtml = services
      .map((s) => {
        const color = s.status === "up" ? "green" : s.status === "degraded" ? "yellow" : "red";
        return `<div class="flex items-center justify-between py-1">
          <span class="text-gray-300">${s.name}</span>
          ${badge(s.status, color)}
        </div>`;
      })
      .join("");

    const ollamaHtml = `
      <div class="flex items-center justify-between py-1">
        <span class="text-gray-300">ollama</span>
        ${badge(ollama.running ? "running" : "down", ollama.running ? "green" : "red")}
      </div>
      ${ollama.running ? `<div class="text-xs text-gray-500 mt-1">models: ${ollama.models.join(", ") || "none"}</div>` : ""}`;

    const queuesHtml = Object.entries(queueStats)
      .map(([name, s]) => `<div class="flex items-center justify-between py-1 text-sm">
        <span class="text-gray-400">${name}</span>
        <span class="space-x-2">
          <span class="text-yellow-400">${s.waiting}w</span>
          <span class="text-blue-400">${s.active}a</span>
          <span class="text-red-400">${s.failed}f</span>
        </span>
      </div>`)
      .join("");

    const approvalHtml = `
      <div class="grid grid-cols-4 gap-3">
        ${["PENDING", "APPROVED", "REJECTED", "POSTED"]
          .map((s) => {
            const colors: Record<string, string> = { PENDING: "yellow", APPROVED: "green", REJECTED: "red", POSTED: "blue" };
            return `<div class="text-center p-3 bg-gray-800 rounded">
              <div class="text-2xl font-bold text-${colors[s]}-400">${approvalMap[s] ?? 0}</div>
              <div class="text-xs text-gray-500 mt-1">${s}</div>
            </div>`;
          })
          .join("")}
      </div>`;

    const postsHtml = recentPosts.length === 0
      ? `<p class="text-gray-600 text-sm">No posts yet</p>`
      : recentPosts
          .map((p) => `<div class="border-b border-gray-800 py-2">
            <div class="flex items-center gap-2 mb-1">
              ${badge(p.contentType, "blue")}
              <span class="text-xs text-gray-500">${new Date(p.postedAt).toLocaleString()}</span>
              <span class="text-xs text-gray-500 ml-auto">❤ ${p.likes} · 💬 ${p.replies}</span>
            </div>
            <p class="text-sm text-gray-300 truncate">${p.content.slice(0, 120)}</p>
          </div>`)
          .join("");

    const pendingItems = await prisma.approvalQueue.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: 20,
    });

    const pendingHtml = pendingItems.length === 0
      ? `<p class="text-gray-600 text-sm">Queue empty</p>`
      : pendingItems
          .map((item) => {
            const c = item.content as Record<string, unknown>;
            const preview = item.contentType === "reply"
              ? String(c.reply ?? "").slice(0, 120)
              : item.contentType === "thread"
              ? String((c.tweets as Array<{ content: string }>)?.[0]?.content ?? "").slice(0, 120)
              : String(c.text ?? "").slice(0, 120);
            const safetyColor = (item.safetyScore ?? 0) < 0.3 ? "green" : "yellow";
            return `<div class="border-b border-gray-800 py-2">
              <div class="flex items-center gap-2 mb-1">
                ${badge(item.contentType, "purple")}
                ${badge(`safety: ${((1 - (item.safetyScore ?? 0)) * 100).toFixed(0)}%`, safetyColor)}
                <span class="text-xs text-gray-500">${new Date(item.createdAt).toLocaleString()}</span>
                <span class="ml-auto flex gap-2">
                  <a href="/approve/${item.id}" class="text-xs text-green-400 hover:text-green-300">✓ approve</a>
                  <a href="/reject/${item.id}" class="text-xs text-red-400 hover:text-red-300">✗ reject</a>
                </span>
              </div>
              <p class="text-sm text-gray-300">${preview}</p>
            </div>`;
          })
          .join("");

    const body = `
      <div class="grid grid-cols-3 gap-4 mb-4">
        <div class="col-span-1">
          ${card("Services", servicesHtml + ollamaHtml)}
          ${card("Queues <span class='text-gray-600 font-normal normal-case'>(w=waiting a=active f=failed)</span>", queuesHtml)}
        </div>
        <div class="col-span-2">
          ${card("Approval Queue", approvalHtml)}
          ${card("Pending Review", pendingHtml)}
          ${card("Recent Posts", postsHtml)}
        </div>
      </div>`;

    return reply.type("text/html").send(html(body));
  });

  // Quick approve/reject via GET for dashboard links
  app.get<{ Params: { id: string } }>("/approve/:id", async (req, reply) => {
    const { id } = req.params;
    await prisma.approvalQueue.update({
      where: { id },
      data: { status: "APPROVED", reviewedAt: new Date() },
    });
    const { enqueue: eq } = await import("@xai/utils");
    await eq(QUEUE_NAMES.PUBLISH, "publish", { approvalItemId: id });
    return reply.redirect("/");
  });

  app.get<{ Params: { id: string } }>("/reject/:id", async (req, reply) => {
    const { id } = req.params;
    await prisma.approvalQueue.update({
      where: { id },
      data: { status: "REJECTED", reviewedAt: new Date() },
    });
    return reply.redirect("/");
  });

  app.get("/health", async () => ({ status: "ok" }));

  const port = Number(process.env.DASHBOARD_PORT ?? 3009);
  await app.listen({ port, host: "0.0.0.0" });
  log.info({ port }, `Dashboard running → http://localhost:${port}`);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
