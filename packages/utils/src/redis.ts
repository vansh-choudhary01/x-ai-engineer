import Redis from "ioredis";
import { createLogger } from "./logger";

const log = createLogger("redis");

let client: Redis | null = null;

export function getRedisClient(): Redis {
  if (!client) {
    client = new Redis(process.env.REDIS_URL!, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });
    client.on("error", (err) => log.error({ err }, "Redis error"));
    client.on("connect", () => log.info("Redis connected"));
  }
  return client;
}

export async function closeRedis(): Promise<void> {
  if (client) {
    await client.quit();
    client = null;
  }
}
