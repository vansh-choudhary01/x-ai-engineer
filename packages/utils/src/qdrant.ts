import { QdrantClient } from "@qdrant/js-client-rest";
import { createLogger } from "./logger";

const log = createLogger("qdrant");

let client: QdrantClient | null = null;

export const QDRANT_COLLECTIONS = {
  KNOWLEDGE: "knowledge",
  TWEETS: "tweets",
  REPLIES: "replies",
  PAPERS: "papers",
  REPOS: "repos",
  MEMORIES: "memories",
} as const;

export type QdrantCollection =
  (typeof QDRANT_COLLECTIONS)[keyof typeof QDRANT_COLLECTIONS];

export function getQdrantClient(): QdrantClient {
  if (!client) {
    client = new QdrantClient({
      url: process.env.QDRANT_URL!,
      apiKey: process.env.QDRANT_API_KEY,
    });
  }
  return client;
}

export async function ensureCollections(): Promise<void> {
  const qdrant = getQdrantClient();
  const vectorSize = 1536; // text-embedding-3-small

  for (const name of Object.values(QDRANT_COLLECTIONS)) {
    try {
      await qdrant.getCollection(name);
      log.info({ collection: name }, "Collection exists");
    } catch {
      await qdrant.createCollection(name, {
        vectors: { size: vectorSize, distance: "Cosine" },
        optimizers_config: { default_segment_number: 2 },
        replication_factor: 1,
      });
      log.info({ collection: name }, "Collection created");
    }
  }
}

export async function upsertVector(
  collection: QdrantCollection,
  id: string,
  vector: number[],
  payload: Record<string, unknown>
): Promise<void> {
  const qdrant = getQdrantClient();
  await qdrant.upsert(collection, {
    wait: true,
    points: [{ id: toQdrantId(id), vector, payload }],
  });
}

export async function searchVectors(
  collection: QdrantCollection,
  vector: number[],
  limit = 10,
  filter?: Record<string, unknown>
): Promise<Array<{ id: string; score: number; payload: Record<string, unknown> }>> {
  const qdrant = getQdrantClient();
  const results = await qdrant.search(collection, {
    vector,
    limit,
    filter: filter as never,
    with_payload: true,
  });
  return results.map((r) => ({
    id: String(r.id),
    score: r.score,
    payload: (r.payload ?? {}) as Record<string, unknown>,
  }));
}

// Qdrant requires numeric IDs — use a hash of the UUID
function toQdrantId(uuid: string): number {
  let hash = 0;
  for (let i = 0; i < uuid.length; i++) {
    hash = (Math.imul(31, hash) + uuid.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}
