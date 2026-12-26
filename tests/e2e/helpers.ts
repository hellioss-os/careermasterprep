import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const PASSWORD = "correct horse battery 9";
export const OWNER = path.resolve("test-results/.auth/owner.json");
export const STRANGER = path.resolve("test-results/.auth/stranger.json");

export const newEmail = (name: string) => `e2e-${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;

export async function signUp(page: Page, email: string) {
  await page.goto("/auth/sign-up");
  await page.getByLabel("Full name").fill("Test Person");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/onboarding/);
}

export async function noSidewaysScroll(page: Page) {
  const { content, window } = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, window: innerWidth }));
  expect(content, `${page.url()} scrolls sideways`).toBeLessThanOrEqual(window);
}

/** Fails the test on any script error or server error seen while it runs. */
export function watchForErrors(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`script error: ${e.message}`));
  page.on("response", (r) => {
    if (r.status() >= 500) problems.push(`${r.status()} from ${new URL(r.url()).pathname}`);
  });
  return () => expect(problems).toEqual([]);
}

/** Opens a page and makes sure it is the real one, not the not-found or error screen. */
export async function open(page: Page, path: string) {
  await page.goto(path);
  const title = page.locator("main h1");
  await title.waitFor();
  await expect(title, path).not.toHaveText(/does not exist|could not load/);
}
