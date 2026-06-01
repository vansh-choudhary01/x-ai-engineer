import type { RawContent } from "@xai/types";
import { createLogger } from "@xai/utils";

const log = createLogger("collector:twitter");

// X collection is now handled entirely by playwright-service via Playwright.
// This module delegates to the playwright-service HTTP endpoint so the
// collector-service worker can still trigger X collection through the
// same source-dispatch pattern without any Twitter API credentials.

export async function fetchXTimeline(): Promise<RawContent[]> {
  const playwrightUrl = `http://localhost:${process.env.PLAYWRIGHT_PORT ?? 3008}`;

  try {
    const res = await fetch(`${playwrightUrl}/playwright/collect`, {
      method: "POST",
      signal: AbortSignal.timeout(120_000), // 2 min — browser is slow
    });

    if (!res.ok) {
      log.warn({ status: res.status }, "Playwright collect endpoint returned error");
      return [];
    }

    // playwright-service stores directly — return empty so collector doesn't double-store
    const data = (await res.json()) as { collected: number; stored: number };
    log.info(data, "Playwright X collection triggered");
    return [];
  } catch (err) {
    log.warn({ err }, "Playwright service unreachable, skipping X collection");
    return [];
  }
}
