import { StateGraph, END } from "@langchain/langgraph";
import { chat, createLogger } from "@xai/utils";
import { REPLY_SYSTEM_PROMPT, buildReplyPrompt } from "@xai/prompts";
import { selectStyleMode, getStyleExamples } from "../style-engine";
import { runSafetyFilter } from "../safety";
import axios from "axios";

const log = createLogger("comment:graph");

interface ReplyState {
  tweetId: string;
  tweetContent: string;
  tweetAuthor: string;
  tweetUrl: string;
  styleMode: string;
  styleExamples: string[];
  memories: string[];
  knowledge: string[];
  reply: string;
  safetyScore: number;
  safetyFlags: string[];
  safe: boolean;
}

async function fetchContext(state: ReplyState): Promise<Partial<ReplyState>> {
  const memoryUrl = `http://localhost:${process.env.MEMORY_PORT ?? 3004}`;

  const [memoriesRes, knowledgeRes] = await Promise.allSettled([
    axios.post(`${memoryUrl}/memory/search`, {
      query: state.tweetContent,
      limit: 5,
    }),
    axios.post(`${memoryUrl}/knowledge/search`, {
      query: state.tweetContent,
      limit: 3,
    }),
  ]);

  const memories =
    memoriesRes.status === "fulfilled"
      ? memoriesRes.value.data.memories.map((m: { content: string }) => m.content)
      : [];

  const knowledge =
    knowledgeRes.status === "fulfilled"
      ? knowledgeRes.value.data.knowledge.map((k: { summary: string }) => k.summary)
      : [];

  return { memories, knowledge };
}

async function selectStyle(state: ReplyState): Promise<Partial<ReplyState>> {
  const styleMode = await selectStyleMode();
  const styleExamples = await getStyleExamples(styleMode);
  return { styleMode, styleExamples };
}

async function generateReply(state: ReplyState): Promise<Partial<ReplyState>> {
  const prompt = buildReplyPrompt({
    tweet: state.tweetContent,
    author: state.tweetAuthor,
    styleMode: state.styleMode as never,
    styleExamples: state.styleExamples,
    memories: state.memories,
    knowledge: state.knowledge,
  });

  const raw = await chat(REPLY_SYSTEM_PROMPT, prompt, { temperature: 0.8 });
  const parsed = JSON.parse(raw) as { reply: string };

  // Enforce 280 char limit
  const reply = parsed.reply.slice(0, 280);
  return { reply };
}

async function checkSafety(state: ReplyState): Promise<Partial<ReplyState>> {
  const result = await runSafetyFilter(state.reply);
  return {
    safe: result.safe,
    safetyScore: result.toxicityScore,
    safetyFlags: result.reasons,
  };
}

function shouldProceed(state: ReplyState): "approve" | typeof END {
  if (!state.safe) {
    log.warn({ tweetId: state.tweetId, flags: state.safetyFlags }, "Reply failed safety");
    return END;
  }
  return "approve";
}

async function enqueueApproval(state: ReplyState): Promise<Partial<ReplyState>> {
  const { prisma } = await import("@xai/shared");
  const { enqueue, QUEUE_NAMES } = await import("@xai/utils");

  const item = await prisma.approvalQueue.create({
    data: {
      contentType: "reply",
      content: {
        reply: state.reply,
        tweetId: state.tweetId,
        tweetUrl: state.tweetUrl,
        tweetAuthor: state.tweetAuthor,
        styleMode: state.styleMode,
      },
      status: "PENDING",
      safetyScore: state.safetyScore,
      safetyFlags: state.safetyFlags,
    },
  });

  await enqueue(QUEUE_NAMES.APPROVAL, "review", { approvalItemId: item.id });
  log.info({ approvalId: item.id, tweetId: state.tweetId }, "Reply queued for approval");
  return {};
}

// ─── Build Graph ───────────────────────────────────────────────────────────────

const graph = new StateGraph<ReplyState>({
  channels: {
    tweetId: { value: (x: string) => x },
    tweetContent: { value: (x: string) => x },
    tweetAuthor: { value: (x: string) => x },
    tweetUrl: { value: (x: string) => x },
    styleMode: { value: (x: string) => x, default: () => "technical" },
    styleExamples: { value: (x: string[]) => x, default: () => [] },
    memories: { value: (x: string[]) => x, default: () => [] },
    knowledge: { value: (x: string[]) => x, default: () => [] },
    reply: { value: (x: string) => x, default: () => "" },
    safetyScore: { value: (x: number) => x, default: () => 0 },
    safetyFlags: { value: (x: string[]) => x, default: () => [] },
    safe: { value: (x: boolean) => x, default: () => false },
  },
});

graph.addNode("fetchContext", fetchContext);
graph.addNode("selectStyle", selectStyle);
graph.addNode("generateReply", generateReply);
graph.addNode("checkSafety", checkSafety);
graph.addNode("enqueueApproval", enqueueApproval);

graph.setEntryPoint("fetchContext");
graph.addEdge("fetchContext", "selectStyle");
graph.addEdge("selectStyle", "generateReply");
graph.addEdge("generateReply", "checkSafety");
graph.addConditionalEdges("checkSafety", shouldProceed, {
  approve: "enqueueApproval",
  [END]: END,
});
graph.addEdge("enqueueApproval", END);

export const replyGraph = graph.compile();
