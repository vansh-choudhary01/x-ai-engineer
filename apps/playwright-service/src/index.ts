import Fastify from "fastify";
import { registerHealthRoutes, createLogger, runStartupChecks } from "@xai/utils";
import { registerPlaywrightRoutes } from "./routes/playwright";
import { startPlaywrightPublishWorker } from "./workers/publish";
import { collectXContent } from "./actions/collect";
import { storeAndEnqueue } from "../collector-service/src/store";
import { humanDelay } from "./actions/behavior";

const log = createLogger("playwright-service");

async function bootstrap() {
  await runStartupChecks({ skipOllama: true });

  const app = Fastify({ logger: false });
  registerHealthRoutes(app);
  await registerPlaywrightRoutes(app);

  const { publishWorker, metricsWorker } = startPlaywrightPublishWorker();

  // Collect from X every 45 minutes with a random offset to avoid patterns
  const scheduleCollection = async () => {
    try {
      log.info("Starting scheduled X collection");
      const items = await collectXContent();
      const stored = await storeAndEnqueue(items);
      log.info({ collected: items.length, stored }, "Scheduled X collection complete");
    } catch (err) {
      log.error({ err }, "Scheduled X collection failed");
    }
  };

  // Initial collection after a short delay
  await humanDelay(5000, 15000);
  scheduleCollection();

  setInterval(async () => {
    await humanDelay(0, 5 * 60 * 1000); // random offset up to 5 min
    scheduleCollection();
  }, 45 * 60 * 1000);

  const port = Number(process.env.PLAYWRIGHT_PORT ?? 3008);
  await app.listen({ port, host: "0.0.0.0" });
  log.info({ port }, "Playwright service started");

  const shutdown = async () => {
    await publishWorker.close();
    await metricsWorker.close();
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
