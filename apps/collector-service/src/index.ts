import Fastify from "fastify";
import { registerHealthRoutes, createLogger, getQueue, QUEUE_NAMES, runStartupChecks } from "@xai/utils";
import { registerCollectorRoutes } from "./routes/collect";
import { startCollectorWorker } from "./worker";

const log = createLogger("collector-service");

async function bootstrap() {
  await runStartupChecks();

  const app = Fastify({ logger: false });

  registerHealthRoutes(app);
  await registerCollectorRoutes(app);

  const worker = startCollectorWorker();

  // Schedule periodic collection every 30 minutes
  const scheduleCollection = async () => {
    const queue = getQueue(QUEUE_NAMES.COLLECT);
    const sources = ["github", "hackernews", "reddit", "arxiv", "twitter"];
    for (const source of sources) {
      await queue.add("collect", { source }, { delay: 0 });
    }
    log.info("Scheduled collection for all sources");
  };

  await scheduleCollection();
  setInterval(scheduleCollection, 30 * 60 * 1000);

  const port = Number(process.env.COLLECTOR_PORT ?? 3001);
  await app.listen({ port, host: "0.0.0.0" });
  log.info({ port }, "Collector service started");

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
