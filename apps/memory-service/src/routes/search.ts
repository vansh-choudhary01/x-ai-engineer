import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { searchMemories, searchKnowledge } from "../memory";

const SearchSchema = z.object({
  query: z.string().min(1),
  limit: z.number().int().min(1).max(20).default(10),
  type: z.enum(["tweet", "reply", "thread", "knowledge", "opinion"]).optional(),
});

export async function registerMemoryRoutes(app: FastifyInstance) {
  app.post("/memory/search", async (req, reply) => {
    const body = SearchSchema.parse(req.body);
    const memories = await searchMemories(body.query, body.limit, body.type);
    return reply.send({ memories });
  });

  app.post("/knowledge/search", async (req, reply) => {
    const body = SearchSchema.parse(req.body);
    const knowledge = await searchKnowledge(body.query, body.limit);
    return reply.send({ knowledge });
  });
}
