import { createLogger } from "./logger";

const log = createLogger("startup");

interface CheckResult {
  name: string;
  ok: boolean;
  error?: string;
}

async function checkOllama(): Promise<CheckResult> {
  try {
    const res = await fetch(`${process.env.OLLAMA_URL ?? "http://localhost:11434"}/api/tags`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { models?: Array<{ name: string }> };
    const models = data.models?.map((m) => m.name) ?? [];
    const chatModel = process.env.OLLAMA_CHAT_MODEL ?? "qwen3:latest";
    const embedModel = process.env.OLLAMA_EMBED_MODEL ?? "nomic-embed-text";
    const missingChat = !models.some((m) => m.startsWith(chatModel.split(":")[0]));
    const missingEmbed = !models.some((m) => m.startsWith(embedModel.split(":")[0]));
    if (missingChat || missingEmbed) {
      const missing = [missingChat && chatModel, missingEmbed && embedModel].filter(Boolean);
      return { name: "ollama", ok: false, error: `Missing models: ${missing.join(", ")}. Run: ollama pull <model>` };
    }
    return { name: "ollama", ok: true };
  } catch (err: unknown) {
    return { name: "ollama", ok: false, error: `Not reachable — run: ollama serve (${String(err)})` };
  }
}

async function checkHttp(name: string, url: string): Promise<CheckResult> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return { name, ok: res.ok };
  } catch (err: unknown) {
    return { name, ok: false, error: String(err) };
  }
}

async function checkRedis(): Promise<CheckResult> {
  try {
    const { getRedisClient } = await import("./redis");
    const client = getRedisClient();
    await client.ping();
    return { name: "redis", ok: true };
  } catch (err: unknown) {
    return { name: "redis", ok: false, error: String(err) };
  }
}

async function checkPostgres(): Promise<CheckResult> {
  try {
    const { prisma } = await import("@xai/shared");
    await prisma.$queryRaw`SELECT 1`;
    return { name: "postgres", ok: true };
  } catch (err: unknown) {
    return { name: "postgres", ok: false, error: String(err) };
  }
}

export async function runStartupChecks(opts?: { skipOllama?: boolean }): Promise<void> {
  const checks: Promise<CheckResult>[] = [
    checkRedis(),
    checkPostgres(),
    checkHttp("qdrant", `${process.env.QDRANT_URL ?? "http://localhost:6333"}/healthz`),
  ];

  if (!opts?.skipOllama) {
    checks.push(checkOllama());
  }

  const results = await Promise.all(checks);
  const failed = results.filter((r) => !r.ok);

  for (const r of results) {
    if (r.ok) {
      log.info({ service: r.name }, "✓ dependency ready");
    } else {
      log.error({ service: r.name, error: r.error }, "✗ dependency not ready");
    }
  }

  if (failed.length > 0) {
    const names = failed.map((r) => r.name).join(", ");
    throw new Error(`Startup failed — dependencies not ready: ${names}`);
  }
}
