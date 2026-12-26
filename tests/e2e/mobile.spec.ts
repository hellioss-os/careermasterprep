import { expect, test } from "@playwright/test";
import { noSidewaysScroll, open, OWNER } from "./helpers";

test.use({ storageState: OWNER });

test("every main screen fits a 375 px phone", async ({ page }) => {
  await page.goto("/settings");
  if (await page.getByRole("button", { name: "Add sample data" }).isVisible()) {
    await page.getByRole("button", { name: "Add sample data" }).click();
    await expect(page.getByRole("button", { name: "Remove sample data" })).toBeVisible();
  }
  for (const path of ["/dashboard", "/jobs", "/jobs/new", "/applications", "/applications/new", "/cv", "/interview", "/assessments", "/profile", "/onboarding", "/settings", "/settings/integrations"]) {
    await open(page, path);
    await noSidewaysScroll(page);
  }
  for (const [list, prefix] of [
    ["/jobs", "/jobs/"],
    ["/applications", "/applications/"],
  ] as const) {
    await page.goto(list);
    const href = await page.locator(`main a[href^="${prefix}"]:not([href$="/new"])`).first().getAttribute("href");
    await open(page, href!);
    await noSidewaysScroll(page);
  }
});

test("the tab bar and menu reach every area", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Jobs" }).click();
  await expect(page).toHaveURL(/\/jobs$/);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Career facts" }).click();
  await expect(page).toHaveURL(/\/profile$/);
});
