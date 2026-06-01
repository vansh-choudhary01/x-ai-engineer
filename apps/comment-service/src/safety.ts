import { chat, createLogger } from "@xai/utils";
import { SAFETY_SYSTEM_PROMPT } from "@xai/prompts";

const log = createLogger("safety");

interface SafetyResult {
  safe: boolean;
  toxicityScore: number;
  reasons: string[];
}

export async function runSafetyFilter(content: string): Promise<SafetyResult> {
  try {
    const raw = await chat(SAFETY_SYSTEM_PROMPT, content.slice(0, 1000));
    const parsed = JSON.parse(raw) as SafetyResult;
    return parsed;
  } catch (err) {
    log.error({ err }, "Safety filter failed, defaulting to unsafe");
    return { safe: false, toxicityScore: 1, reasons: ["safety-check-failed"] };
  }
}

export function isDuplicate(content: string, recentContents: string[]): boolean {
  const normalized = content.toLowerCase().replace(/\s+/g, " ").trim();
  return recentContents.some((existing) => {
    const existingNorm = existing.toLowerCase().replace(/\s+/g, " ").trim();
    // Simple Jaccard similarity on words
    const a = new Set(normalized.split(" "));
    const b = new Set(existingNorm.split(" "));
    const intersection = new Set([...a].filter((x) => b.has(x)));
    const union = new Set([...a, ...b]);
    return intersection.size / union.size > 0.7;
  });
}
