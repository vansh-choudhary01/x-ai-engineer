import { PrismaClient } from "@prisma/client";
import { createLogger } from "@xai/utils";

const log = createLogger("prisma");

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

export const prisma =
  global.__prisma ??
  new PrismaClient({
    log: [
      { emit: "event", level: "error" },
      { emit: "event", level: "warn" },
    ],
  });

if (process.env.NODE_ENV !== "production") {
  global.__prisma = prisma;
}

prisma.$on("error" as never, (e: unknown) => log.error(e, "Prisma error"));
prisma.$on("warn" as never, (e: unknown) => log.warn(e, "Prisma warning"));

export * from "@prisma/client";
