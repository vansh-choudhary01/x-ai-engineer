import { z } from "zod";

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  QDRANT_URL: z.string().default("http://localhost:6333"),
  OPENAI_API_KEY: z.string().min(1),
  PORT: z.coerce.number().default(3000),
  API_KEY: z.string().min(32),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error"]).default("info"),
});

export function validateEnv(schema = envSchema) {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    console.error("Invalid environment variables:", result.error.flatten());
    process.exit(1);
  }
  return result.data;
}

export const twitterEnvSchema = envSchema.extend({
  TWITTER_USERNAME: z.string().min(1),
  TWITTER_PASSWORD: z.string().min(1),
  TWITTER_EMAIL: z.string().email(),
  TWITTER_API_KEY: z.string().optional(),
  TWITTER_API_SECRET: z.string().optional(),
  TWITTER_ACCESS_TOKEN: z.string().optional(),
  TWITTER_ACCESS_SECRET: z.string().optional(),
});
