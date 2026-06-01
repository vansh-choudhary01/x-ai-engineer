import Fastify from "fastify";
import { registerHealthRoutes, createLogger, enqueue, QUEUE_NAMES, runStartupChecks } from "@xai/utils";
import { startCommentWorker } from "./worker";
import { z } from "zod";

const log = createLogger("comment-service");

const TweetSchema = z.object({
  tweetId: z.string(),
  tweetContent: z.string(),
  tweetAuthor: z.string(),
  tweetUrl: z.string().url(),
});

async function bootstrap() {
  await runStartupChecks();

  const app = Fastify({ logger: false });
  registerHealthRoutes(app);

  app.post("/reply", async (req, reply) => {
    const body = TweetSchema.parse(req.body);
    await enqueue(QUEUE_NAMES.REPLY, "generate-reply", body);
    return reply.send({ queued: true });
  });

  const worker = startCommentWorker();

  const port = Number(process.env.COMMENT_PORT ?? 3005);
  await app.listen({ port, host: "0.0.0.0" });
  log.info({ port }, "Comment service started");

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
