import { chromium, type BrowserContext } from "playwright";
import path from "path";
import { createLogger } from "@xai/utils";

const log = createLogger("playwright:browser");

const PROFILE_DIR = path.resolve(
  process.env.PLAYWRIGHT_PROFILE_DIR ?? "./playwright-profile"
);

let context: BrowserContext | null = null;

export async function getBrowserContext(): Promise<BrowserContext> {
  if (context) return context;

  log.info({ profileDir: PROFILE_DIR }, "Launching persistent browser context");

  context = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: process.env.PLAYWRIGHT_HEADLESS !== "false",
    viewport: { width: 1280, height: 900 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    locale: "en-US",
    timezoneId: "America/New_York",
    args: [
      "--no-sandbox",
      "--disable-blink-features=AutomationControlled",
      "--disable-infobars",
    ],
  });

  // Mask automation signals
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => undefined });
  });

  context.on("close", () => {
    log.warn("Browser context closed");
    context = null;
  });

  return context;
}

export async function closeBrowser(): Promise<void> {
  if (context) {
    await context.close();
    context = null;
  }
}

export async function isLoggedIn(): Promise<boolean> {
  const ctx = await getBrowserContext();
  const page = await ctx.newPage();
  try {
    await page.goto("https://x.com/home", { waitUntil: "domcontentloaded", timeout: 15000 });
    // If redirected to login page, not logged in
    const url = page.url();
    return !url.includes("/login") && !url.includes("/i/flow/login");
  } catch {
    return false;
  } finally {
    await page.close();
  }
}
