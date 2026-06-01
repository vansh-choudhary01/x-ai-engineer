import {
  embed,
  upsertVector,
  searchVectors,
  QDRANT_COLLECTIONS,
  createLogger,
} from "@xai/utils";
import { prisma } from "@xai/shared";
import { v4 as uuidv4 } from "uuid";
import type { MemoryType } from "@xai/types";

const log = createLogger("memory");

export async function storeMemory(params: {
  type: MemoryType;
  content: string;
  topics: string[];
}): Promise<string> {
  const vector = await embed(params.content);
  const embeddingId = uuidv4();

  const memory = await prisma.memory.create({
    data: {
      type: params.type,
      content: params.content,
      topics: params.topics,
      embeddingId,
    },
  });

  await upsertVector(QDRANT_COLLECTIONS.MEMORIES, embeddingId, vector, {
    memoryId: memory.id,
    type: params.type,
    topics: params.topics,
    content: params.content.slice(0, 500),
  });

  log.debug({ memoryId: memory.id, type: params.type }, "Memory stored");
  return memory.id;
}

export async function searchMemories(
  query: string,
  limit = 10,
  typeFilter?: MemoryType
): Promise<Array<{ content: string; type: string; score: number }>> {
  const vector = await embed(query);

  const filter = typeFilter
    ? { must: [{ key: "type", match: { value: typeFilter } }] }
    : undefined;

  const results = await searchVectors(
    QDRANT_COLLECTIONS.MEMORIES,
    vector,
    limit,
    filter
  );

  return results.map((r) => ({
    content: String(r.payload.content ?? ""),
    type: String(r.payload.type ?? ""),
    score: r.score,
  }));
}

export async function searchKnowledge(
  query: string,
  limit = 10
): Promise<Array<{ summary: string; topics: string[]; score: number }>> {
  const vector = await embed(query);
  const results = await searchVectors(QDRANT_COLLECTIONS.KNOWLEDGE, vector, limit);

  return results.map((r) => ({
    summary: String(r.payload.summary ?? ""),
    topics: (r.payload.topics as string[]) ?? [],
    score: r.score,
  }));
}
