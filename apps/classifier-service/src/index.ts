import Fastify from "fastify";
import { registerHealthRoutes, createLogger, ensureCollections, runStartupChecks } from "@xai/utils";
import { startClassifierWorker } from "./worker";

const log = createLogger("classifier-service");

async function bootstrap() {
  await runStartupChecks();
  await ensureCollections();

  const app = Fastify({ logger: false });
  registerHealthRoutes(app);

  const worker = startClassifierWorker();

  const port = Number(process.env.CLASSIFIER_PORT ?? 3002);
  await app.listen({ port, host: "0.0.0.0" });
  log.info({ port }, "Classifier service started");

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
