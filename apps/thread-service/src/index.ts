import Fastify from "fastify";
import { registerHealthRoutes, createLogger, enqueue, QUEUE_NAMES, runStartupChecks } from "@xai/utils";
import { startThreadWorker } from "./worker";
import { z } from "zod";

const log = createLogger("thread-service");

const ThreadRequestSchema = z.object({
  sourceUrl: z.string().url(),
  sourceType: z.enum(["paper", "repo", "post"]),
  title: z.string(),
  summary: z.string(),
});

async function bootstrap() {
  await runStartupChecks();

  const app = Fastify({ logger: false });
  registerHealthRoutes(app);

  app.post("/thread", async (req, reply) => {
    const body = ThreadRequestSchema.parse(req.body);
    await enqueue(QUEUE_NAMES.THREAD, "generate-thread", body);
    return reply.send({ queued: true });
  });

  const worker = startThreadWorker();

  const port = Number(process.env.THREAD_PORT ?? 3006);
  await app.listen({ port, host: "0.0.0.0" });
  log.info({ port }, "Thread service started");

  const shutdown = async () => {
    await worker.close();
    await app.close();
    process.exit(0);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
