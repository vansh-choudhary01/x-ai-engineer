// Human-like behavior helpers — random delays, scrolling, pauses

export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function humanDelay(minMs: number, maxMs: number): Promise<void> {
  const ms = randomInt(minMs, maxMs);
  await new Promise((r) => setTimeout(r, ms));
}

// 2–10 second reading delay
export const readingDelay = () => humanDelay(2000, 10000);

// 5–30 second reply thinking delay
export const replyDelay = () => humanDelay(5000, 30000);

// 30–180 second posting delay
export const postingDelay = () => humanDelay(30000, 180000);

// Short pause between keystrokes (50–150ms)
export const keystrokeDelay = () => humanDelay(50, 150);

// Type text character by character with human-like timing
import type { Page } from "playwright";

export async function humanType(page: Page, selector: string, text: string): Promise<void> {
  await page.click(selector);
  await humanDelay(300, 800);
  for (const char of text) {
    await page.keyboard.type(char);
    await keystrokeDelay();
  }
}

export async function humanScroll(page: Page, times = 3): Promise<void> {
  for (let i = 0; i < times; i++) {
    const scrollAmount = randomInt(200, 600);
    await page.mouse.wheel(0, scrollAmount);
    await humanDelay(800, 2500);
  }
}

export async function humanClick(page: Page, selector: string): Promise<void> {
  await humanDelay(200, 600);
  await page.click(selector);
  await humanDelay(300, 800);
}
