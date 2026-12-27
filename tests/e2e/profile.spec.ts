import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { newEmail, signUp, watchForErrors } from "./helpers";

test("set preferences, add and edit a career fact, add and remove sample data", async ({ page }) => {
  const done = watchForErrors(page);
  await signUp(page, newEmail("profile"));
  await page.getByRole("textbox", { name: "Roles" }).fill("Consulting analyst, consulting analyst, Strategy intern");
  await page.getByRole("button", { name: "Add a language" }).click();
  await page.getByRole("textbox", { name: "Language", exact: true }).fill("English");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.waitForURL(/\/dashboard/);
  await page.goto("/settings");
  await expect(page.getByRole("textbox", { name: "Roles" })).toHaveValue("Consulting analyst, Strategy intern");

  await page.goto("/profile");
  await page.getByRole("button", { name: "Add a fact" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Role").fill("Research intern");
  await dialog.getByLabel("Employer").fill("Example Institute");
  await dialog.getByLabel("Details").fill("Interviewed 24 shop owners.");
  await dialog.getByRole("button", { name: "Add fact" }).click();
  await expect(page.getByRole("heading", { name: "1 confirmed fact can support your CV" })).toBeVisible();
  await page.getByRole("button", { name: "Edit Research intern" }).click();
  await page.getByRole("dialog").getByLabel("Role").fill("Research assistant");
  await page.getByRole("dialog").getByRole("button", { name: "Save fact" }).click();
  await expect(page.getByText("Research assistant")).toBeVisible();

  await page.goto("/settings");
  await page.getByRole("button", { name: "Add sample data" }).click();
  await expect(page.getByRole("button", { name: "Remove sample data" })).toBeVisible();
  await page.goto("/applications");
  await expect(page.getByText("Sample", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Remove sample data" }).click();
  await expect(page.getByRole("button", { name: "Add sample data" })).toBeVisible();
  done();
});

test("no key: the app says AI is off and offers no way to pretend otherwise", async ({ page }) => {
  await signUp(page, newEmail("nokey"));
  await page.goto("/settings/integrations");
  const ai = page.getByRole("listitem").filter({ hasText: "AI (Google Gemini)" }).first();
  await expect(ai.getByText("Not configured")).toBeVisible();
  await expect(ai).toContainText("nothing in this app is written or scored by AI today");
  await expect(page.getByRole("listitem").filter({ hasText: "Gmail" }).getByText("Not connected")).toBeVisible();
});

test("public pages have no accessibility violations", async ({ page }) => {
  for (const path of ["/", "/auth/sign-in", "/auth/sign-up", "/auth/reset-password", "/offline"]) {
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map((v) => `${path}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
  }
});
