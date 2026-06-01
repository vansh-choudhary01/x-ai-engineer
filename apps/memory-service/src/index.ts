import Fastify from "fastify";
import { registerHealthRoutes, createLogger, runStartupChecks } from "@xai/utils";
import { registerMemoryRoutes } from "./routes/search";
import { startMemoryWorker } from "./worker";

const log = createLogger("memory-service");

async function bootstrap() {
  await runStartupChecks();
  const app = Fastify({ logger: false });
  registerHealthRoutes(app);
  await registerMemoryRoutes(app);

  const worker = startMemoryWorker();

  const port = Number(process.env.MEMORY_PORT ?? 3004);
  await app.listen({ port, host: "0.0.0.0" });
  log.info({ port }, "Memory service started");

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
