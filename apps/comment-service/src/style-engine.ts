import { prisma } from "@xai/shared";
import { STYLE_EXAMPLES } from "@xai/prompts";

export type StyleMode = "technical" | "founder" | "educational" | "opinionated";

const DEFAULT_WEIGHTS: Record<StyleMode, number> = {
  technical: 0.4,
  founder: 0.2,
  educational: 0.25,
  opinionated: 0.15,
};

export async function selectStyleMode(): Promise<StyleMode> {
  return weightedRandom(DEFAULT_WEIGHTS);
}

export async function getStyleExamples(mode: StyleMode, count = 3): Promise<string[]> {
  const examples = await prisma.styleExample.findMany({
    where: { mode },
    orderBy: { weight: "desc" },
    take: count,
  });

  if (examples.length === 0) {
    return STYLE_EXAMPLES[mode].slice(0, count);
  }

  return examples.map((e) => e.content);
}

function weightedRandom(weights: Record<StyleMode, number>): StyleMode {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let rand = Math.random() * total;
  for (const [mode, weight] of Object.entries(weights)) {
    rand -= weight;
    if (rand <= 0) return mode as StyleMode;
  }
  return "technical";
}
