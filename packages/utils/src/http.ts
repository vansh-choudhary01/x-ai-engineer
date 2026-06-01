import type { FastifyInstance } from "fastify";

export function registerHealthRoutes(app: FastifyInstance): void {
  app.get("/health", async () => ({ status: "ok", timestamp: new Date().toISOString() }));
  app.get("/ready", async () => ({ status: "ready" }));
}

export function validateApiKey(req: { headers: Record<string, string | string[] | undefined> }): boolean {
  const key = req.headers["x-api-key"];
  return key === process.env.INTERNAL_API_KEY;
}
