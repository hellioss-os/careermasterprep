import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { OWNER, STRANGER, watchForErrors } from "./helpers";

test.use({ storageState: OWNER });

test("track an application from adding it to an approved assessment, and keep the history", async ({ page, browser }) => {
  const done = watchForErrors(page);
  await page.goto("/applications/new");
  await page.getByLabel("Company").fill("Lintas Advisory");
  await page.getByLabel("Role").fill("Business Analyst");
  await page.getByLabel("Next action").fill("Finish the cover letter");
  await page.getByRole("button", { name: "Add application" }).click();
  await page.waitForURL(/\/applications\/[0-9a-f-]{36}$/);
  const address = page.url();

  await page.getByLabel("Move to").selectOption("submitted");
  await page.getByRole("button", { name: "Move stage" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: /submitted/i }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.reload();
  await expect(page.getByText("Submitted", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Add a message" }).click();
  await page.getByRole("dialog").getByLabel("Message").fill("Hello,\nThank you for applying. Please complete your assessment by Friday.");
  await page.getByRole("dialog").getByRole("button", { name: "Add message" }).click();
  await expect(page.getByText("Rule-based check").first()).toBeVisible();
  await expect(page.getByLabel("Move to")).toBeVisible();
  await page.getByRole("button", { name: /^Move to Assessment/ }).click();
  await expect(page.getByRole("button", { name: /^Move to Assessment/ })).toBeHidden();

  const history = page.locator("section").filter({ has: page.getByRole("heading", { name: "History" }) });
  await expect(history).toContainText("Assessment");
  await expect(history).toContainText("Preparing");

  await page.goto("/applications?q=lintas");
  await expect(page.getByRole("link", { name: "Business Analyst" }).filter({ visible: true }).first()).toBeVisible();

  const stranger = await browser.newContext({ storageState: STRANGER });
  const other = await stranger.newPage();
  await other.goto(address);
  await expect(other.getByRole("heading", { name: "This page does not exist" })).toBeVisible();
  await expect(other.getByText("Lintas Advisory")).toHaveCount(0);
  await stranger.close();
  done();
});

test("main screens have no accessibility violations", async ({ page }) => {
  for (const path of ["/dashboard", "/applications", "/applications/new", "/jobs", "/jobs/new", "/cv", "/interview", "/assessments", "/profile", "/settings", "/settings/integrations"]) {
    await page.goto(path);
    await page.locator("main h1").waitFor();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map((v) => `${path}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
  }
});
