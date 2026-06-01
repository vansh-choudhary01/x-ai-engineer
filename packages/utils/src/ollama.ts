import { createLogger } from "./logger";

const log = createLogger("ollama");

const OLLAMA_BASE = process.env.OLLAMA_URL ?? "http://localhost:11434";
const CHAT_MODEL = process.env.OLLAMA_CHAT_MODEL ?? "qwen3:latest";
const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL ?? "nomic-embed-text";

// nomic-embed-text produces 768-dim vectors
export const EMBEDDING_SIZE = 768;

interface OllamaChatResponse {
  message: { content: string };
  done: boolean;
}

interface OllamaEmbedResponse {
  embedding: number[];
}

async function ollamaFetch<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${OLLAMA_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Ollama ${path} failed ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export async function generateCompletion(
  systemPrompt: string,
  userPrompt: string,
  opts?: { temperature?: number }
): Promise<string> {
  const data = await ollamaFetch<OllamaChatResponse>("/api/chat", {
    model: CHAT_MODEL,
    stream: false,
    options: { temperature: opts?.temperature ?? 0.7 },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });
  return data.message.content;
}

// Wraps generateCompletion and extracts the first JSON object from the response.
// Local models sometimes wrap JSON in markdown fences or add thinking tokens.
export async function generateJson<T = unknown>(
  systemPrompt: string,
  userPrompt: string,
  opts?: { temperature?: number }
): Promise<T> {
  const raw = await generateCompletion(
    systemPrompt + "\n\nRespond with valid JSON only. No markdown, no explanation.",
    userPrompt,
    opts
  );

  // Strip markdown fences and <think>...</think> blocks (qwen3 thinking mode)
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/gi, "")
    .trim();

  // Extract first {...} or [...] block
  const match = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  if (!match) throw new Error(`No JSON found in Ollama response: ${cleaned.slice(0, 200)}`);

  return JSON.parse(match[0]) as T;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const data = await ollamaFetch<OllamaEmbedResponse>("/api/embeddings", {
    model: EMBED_MODEL,
    prompt: text.slice(0, 4096),
  });
  return data.embedding;
}

// Drop-in replacements matching the old openai.ts API surface
// so all callers (classifier, knowledge, comment, thread, safety, memory) need zero changes
// beyond swapping the import.

export async function embed(text: string): Promise<number[]> {
  return generateEmbedding(text);
}

export async function chat(
  systemPrompt: string,
  userPrompt: string,
  opts?: { temperature?: number; maxTokens?: number }
): Promise<string> {
  return generateJson<unknown>(systemPrompt, userPrompt, opts).then((v) =>
    JSON.stringify(v)
  );
}

export async function chatText(
  systemPrompt: string,
  userPrompt: string,
  opts?: { temperature?: number; maxTokens?: number }
): Promise<string> {
  return generateCompletion(systemPrompt, userPrompt, opts);
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  retries = 3
): Promise<T> {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err: unknown) {
      if (i === retries - 1) throw err;
      const delay = Math.pow(2, i) * 1500;
      log.warn({ attempt: i + 1, delay }, "Retrying after error");
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw new Error("Max retries exceeded");
}
