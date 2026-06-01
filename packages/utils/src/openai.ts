import OpenAI from "openai";
import { createLogger } from "./logger";

const log = createLogger("openai");

let openai: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  if (!openai) {
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });
  }
  return openai;
}

export async function embed(text: string): Promise<number[]> {
  const client = getOpenAI();
  const response = await client.embeddings.create({
    model: process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small",
    input: text.slice(0, 8000),
  });
  return response.data[0].embedding;
}

export async function chat(
  systemPrompt: string,
  userPrompt: string,
  opts?: { temperature?: number; maxTokens?: number }
): Promise<string> {
  const client = getOpenAI();
  const response = await client.chat.completions.create({
    model: process.env.OPENAI_CHAT_MODEL ?? "gpt-4o",
    temperature: opts?.temperature ?? 0.7,
    max_tokens: opts?.maxTokens ?? 1000,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    response_format: { type: "json_object" },
  });
  const content = response.choices[0].message.content;
  if (!content) throw new Error("Empty response from OpenAI");
  return content;
}

export async function chatText(
  systemPrompt: string,
  userPrompt: string,
  opts?: { temperature?: number; maxTokens?: number }
): Promise<string> {
  const client = getOpenAI();
  const response = await client.chat.completions.create({
    model: process.env.OPENAI_CHAT_MODEL ?? "gpt-4o",
    temperature: opts?.temperature ?? 0.7,
    max_tokens: opts?.maxTokens ?? 2000,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });
  const content = response.choices[0].message.content;
  if (!content) throw new Error("Empty response from OpenAI");
  return content;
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
      const delay = Math.pow(2, i) * 1000;
      log.warn({ attempt: i + 1, delay }, "Retrying after error");
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw new Error("Max retries exceeded");
}
