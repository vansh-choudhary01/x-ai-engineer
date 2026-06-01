import { StateGraph, END } from "@langchain/langgraph";
import { chat, createLogger } from "@xai/utils";
import { THREAD_SYSTEM_PROMPT, buildThreadPrompt } from "@xai/prompts";
import { prisma } from "@xai/shared";
import { enqueue, QUEUE_NAMES } from "@xai/utils";
import axios from "axios";

const log = createLogger("thread:graph");

interface ThreadState {
  sourceUrl: string;
  sourceType: "paper" | "repo" | "post";
  title: string;
  summary: string;
  styleMode: string;
  styleExamples: string[];
  knowledge: string[];
  tweets: Array<{ position: number; content: string }>;
  safetyScore: number;
  safetyFlags: string[];
  safe: boolean;
}

async function fetchKnowledge(state: ThreadState): Promise<Partial<ThreadState>> {
  const memoryUrl = `http://localhost:${process.env.MEMORY_PORT ?? 3004}`;
  try {
    const { data } = await axios.post(`${memoryUrl}/knowledge/search`, {
      query: `${state.title} ${state.summary}`,
      limit: 5,
    });
    const knowledge = data.knowledge.map((k: { summary: string }) => k.summary);
    return { knowledge };
  } catch {
    return { knowledge: [] };
  }
}

async function selectStyle(state: ThreadState): Promise<Partial<ThreadState>> {
  const { selectStyleMode, getStyleExamples } = await import(
    "../../comment-service/src/style-engine"
  ).catch(() => ({
    selectStyleMode: async () => "technical" as const,
    getStyleExamples: async () => [] as string[],
  }));

  const styleMode = await selectStyleMode();
  const styleExamples = await getStyleExamples(styleMode);
  return { styleMode, styleExamples };
}

async function generateThread(state: ThreadState): Promise<Partial<ThreadState>> {
  const prompt = buildThreadPrompt({
    title: state.title,
    summary: state.summary,
    sourceUrl: state.sourceUrl,
    sourceType: state.sourceType,
    styleMode: state.styleMode as never,
    styleExamples: state.styleExamples,
    knowledge: state.knowledge,
  });

  const raw = await chat(THREAD_SYSTEM_PROMPT, prompt, {
    temperature: 0.75,
    maxTokens: 3000,
  });

  const parsed = JSON.parse(raw) as {
    tweets: Array<{ position: number; content: string }>;
  };

  // Enforce 280 char limit per tweet
  const tweets = parsed.tweets.map((t) => ({
    position: t.position,
    content: t.content.slice(0, 280),
  }));

  return { tweets };
}

async function checkSafety(state: ThreadState): Promise<Partial<ThreadState>> {
  const { runSafetyFilter } = await import("../../comment-service/src/safety");
  const combined = state.tweets.map((t) => t.content).join("\n");
  const result = await runSafetyFilter(combined);
  return {
    safe: result.safe,
    safetyScore: result.toxicityScore,
    safetyFlags: result.reasons,
  };
}

function shouldProceed(state: ThreadState): "approve" | typeof END {
  if (!state.safe || state.tweets.length < 8) {
    log.warn({ flags: state.safetyFlags, count: state.tweets.length }, "Thread rejected");
    return END;
  }
  return "approve";
}

async function enqueueApproval(state: ThreadState): Promise<Partial<ThreadState>> {
  const item = await prisma.approvalQueue.create({
    data: {
      contentType: "thread",
      content: {
        tweets: state.tweets,
        sourceUrl: state.sourceUrl,
        sourceType: state.sourceType,
        title: state.title,
        styleMode: state.styleMode,
      },
      status: "PENDING",
      safetyScore: state.safetyScore,
      safetyFlags: state.safetyFlags,
    },
  });

  await enqueue(QUEUE_NAMES.APPROVAL, "review", { approvalItemId: item.id });
  log.info({ approvalId: item.id, tweets: state.tweets.length }, "Thread queued for approval");
  return {};
}

// ─── Build Graph ───────────────────────────────────────────────────────────────

const graph = new StateGraph<ThreadState>({
  channels: {
    sourceUrl: { value: (x: string) => x },
    sourceType: { value: (x: "paper" | "repo" | "post") => x },
    title: { value: (x: string) => x },
    summary: { value: (x: string) => x },
    styleMode: { value: (x: string) => x, default: () => "technical" },
    styleExamples: { value: (x: string[]) => x, default: () => [] },
    knowledge: { value: (x: string[]) => x, default: () => [] },
    tweets: {
      value: (x: Array<{ position: number; content: string }>) => x,
      default: () => [],
    },
    safetyScore: { value: (x: number) => x, default: () => 0 },
    safetyFlags: { value: (x: string[]) => x, default: () => [] },
    safe: { value: (x: boolean) => x, default: () => false },
  },
});

graph.addNode("fetchKnowledge", fetchKnowledge);
graph.addNode("selectStyle", selectStyle);
graph.addNode("generateThread", generateThread);
graph.addNode("checkSafety", checkSafety);
graph.addNode("enqueueApproval", enqueueApproval);

graph.setEntryPoint("fetchKnowledge");
graph.addEdge("fetchKnowledge", "selectStyle");
graph.addEdge("selectStyle", "generateThread");
graph.addEdge("generateThread", "checkSafety");
graph.addConditionalEdges("checkSafety", shouldProceed, {
  approve: "enqueueApproval",
  [END]: END,
});
graph.addEdge("enqueueApproval", END);

export const threadGraph = graph.compile();
