import { StateGraph, END } from "@langchain/langgraph";
import { chat, embed, upsertVector, enqueue, QUEUE_NAMES, createLogger } from "@xai/utils";
import { buildKnowledgeExtractionPrompt } from "@xai/prompts";
import { prisma } from "@xai/shared";
import { v4 as uuidv4 } from "uuid";

const log = createLogger("knowledge:graph");

interface KnowledgeState {
  classifiedContentId: string;
  content: string;
  url: string;
  topics: string[];
  summary: string;
  keyInsights: string[];
  extractedTopics: string[];
  embeddingId: string;
  error?: string;
}

// ─── Graph Nodes ───────────────────────────────────────────────────────────────

async function extractKnowledge(state: KnowledgeState): Promise<Partial<KnowledgeState>> {
  const prompt = buildKnowledgeExtractionPrompt(state.content);
  const raw = await chat(
    "You are a knowledge extraction system. Return valid JSON only.",
    prompt
  );
  const parsed = JSON.parse(raw) as {
    summary: string;
    keyInsights: string[];
    topics: string[];
  };

  return {
    summary: parsed.summary,
    keyInsights: parsed.keyInsights,
    extractedTopics: [...new Set([...state.topics, ...parsed.topics])],
  };
}

async function generateEmbedding(state: KnowledgeState): Promise<Partial<KnowledgeState>> {
  const text = `${state.summary}\n${state.keyInsights.join("\n")}`;
  const vector = await embed(text);
  const embeddingId = uuidv4();

  await upsertVector("knowledge", embeddingId, vector, {
    classifiedContentId: state.classifiedContentId,
    url: state.url,
    summary: state.summary,
    topics: state.extractedTopics,
  });

  return { embeddingId };
}

async function persistKnowledge(state: KnowledgeState): Promise<Partial<KnowledgeState>> {
  await prisma.knowledgeItem.create({
    data: {
      classifiedContentId: state.classifiedContentId,
      sourceUrl: state.url,
      summary: state.summary,
      keyInsights: state.keyInsights,
      topics: state.extractedTopics,
      embeddingId: state.embeddingId,
    },
  });

  // Enqueue memory storage
  await enqueue(QUEUE_NAMES.MEMORY, "store", {
    type: "knowledge",
    content: `${state.summary}\n${state.keyInsights.join(". ")}`,
    topics: state.extractedTopics,
  });

  log.info({ classifiedContentId: state.classifiedContentId }, "Knowledge persisted");
  return {};
}

// ─── Build Graph ───────────────────────────────────────────────────────────────

const graph = new StateGraph<KnowledgeState>({
  channels: {
    classifiedContentId: { value: (x: string) => x },
    content: { value: (x: string) => x },
    url: { value: (x: string) => x },
    topics: { value: (x: string[]) => x },
    summary: { value: (x: string) => x, default: () => "" },
    keyInsights: { value: (x: string[]) => x, default: () => [] },
    extractedTopics: { value: (x: string[]) => x, default: () => [] },
    embeddingId: { value: (x: string) => x, default: () => "" },
    error: { value: (x?: string) => x },
  },
});

graph.addNode("extract", extractKnowledge);
graph.addNode("embed", generateEmbedding);
graph.addNode("persist", persistKnowledge);

graph.setEntryPoint("extract");
graph.addEdge("extract", "embed");
graph.addEdge("embed", "persist");
graph.addEdge("persist", END);

export const knowledgeGraph = graph.compile();
