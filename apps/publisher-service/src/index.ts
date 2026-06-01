import Fastify from "fastify";
import { registerHealthRoutes, createLogger, runStartupChecks } from "@xai/utils";
import { registerApprovalRoutes } from "./routes/approval";
import { registerMetricsRoutes } from "./routes/metrics";
import { startPublisherWorker } from "./worker";
import { runLearningLoop } from "./learning/loop";

const log = createLogger("publisher-service");

async function bootstrap() {
  await runStartupChecks({ skipOllama: true });

  const app = Fastify({ logger: false });
  registerHealthRoutes(app);
  await registerApprovalRoutes(app);
  await registerMetricsRoutes(app);

  const { publishWorker, metricsWorker } = startPublisherWorker();

  const scheduleLearning = async () => {
    try {
      await runLearningLoop();
    } catch (err) {
      log.error({ err }, "Learning loop failed");
    }
  };

  setInterval(scheduleLearning, 24 * 60 * 60 * 1000);

  const port = Number(process.env.PUBLISHER_PORT ?? 3007);
  await app.listen({ port, host: "0.0.0.0" });
  log.info({ port }, "Publisher service started");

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
