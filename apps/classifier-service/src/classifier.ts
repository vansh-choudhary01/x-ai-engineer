import { embed, chat, upsertVector, QDRANT_COLLECTIONS, createLogger } from "@xai/utils";
import { RELEVANCE_SYSTEM_PROMPT } from "@xai/prompts";
import { v4 as uuidv4 } from "uuid";

const log = createLogger("classifier");

const RELEVANCE_THRESHOLD = 0.4;

interface ClassifyResult {
  relevanceScore: number;
  topics: string[];
  embeddingId: string;
}

export async function classifyContent(
  id: string,
  content: string,
  url: string
): Promise<ClassifyResult | null> {
  // Get relevance score from LLM
  const raw = await chat(RELEVANCE_SYSTEM_PROMPT, content.slice(0, 2000));
  const parsed = JSON.parse(raw) as { relevanceScore: number; topics: string[] };

  if (parsed.relevanceScore < RELEVANCE_THRESHOLD) {
    log.debug({ id, score: parsed.relevanceScore }, "Content below threshold, skipping");
    return null;
  }

  // Generate embedding
  const vector = await embed(`${content}\n${url}`);
  const embeddingId = uuidv4();

  // Store in Qdrant
  await upsertVector(QDRANT_COLLECTIONS.KNOWLEDGE, embeddingId, vector, {
    contentId: id,
    url,
    topics: parsed.topics,
    relevanceScore: parsed.relevanceScore,
  });

  return {
    relevanceScore: parsed.relevanceScore,
    topics: parsed.topics,
    embeddingId,
  };
}
