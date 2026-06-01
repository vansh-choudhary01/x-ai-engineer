import Fastify from "fastify";
import { registerHealthRoutes, createLogger, runStartupChecks } from "@xai/utils";
import { startKnowledgeWorker } from "./worker";

const log = createLogger("knowledge-service");

async function bootstrap() {
  await runStartupChecks();
  const app = Fastify({ logger: false });
  registerHealthRoutes(app);

  const worker = startKnowledgeWorker();

  const port = Number(process.env.KNOWLEDGE_PORT ?? 3003);
  await app.listen({ port, host: "0.0.0.0" });
  log.info({ port }, "Knowledge service started");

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
