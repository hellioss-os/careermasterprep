import { expect, test, type Page } from "@playwright/test";
import { OWNER, STRANGER, watchForErrors } from "./helpers";

test.use({ storageState: OWNER });

async function answer(page: Page, text: string) {
  const log = page.getByRole("log");
  const before = await log.innerText();
  await page.getByLabel("Your answer").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(log).toContainText(text.split("\n")[0]!);
  await expect(log).not.toHaveText(before);
  await expect(page.getByLabel("Your answer")).toHaveValue("");
}

test("the case shows data only when it is earned, survives a refresh, and ends with labelled feedback", async ({ page, browser }) => {
  const done = watchForErrors(page);
  await page.goto("/interview");
  await page.getByRole("button", { name: "Start the case" }).click();
  await page.waitForURL(/\/interview\/[0-9a-f-]{36}$/);
  await page.getByLabel("Your answer").waitFor();
  expect(await page.content()).not.toContain("Profit statement");

  await answer(page, "Is the goal to restore profit, and by when?");
  await answer(page, "I would split profit into revenue and costs. Revenue is price times volume by channel, and costs are variable and fixed.");
  await expect(page.getByText(/Profit statement/).first()).toBeVisible();
  const said = await page.getByRole("log").innerText();
  await page.reload();
  await expect(page.getByRole("log")).toHaveText(said, { useInnerText: true });
  // The solution must not be anywhere in the page while the interview is open.
  expect(await page.content()).not.toContain("Stop the weekly price cuts");

  const stranger = await browser.newContext({ storageState: STRANGER });
  const other = await stranger.newPage();
  await other.goto(page.url());
  await expect(other.getByRole("heading", { name: "This page does not exist" })).toBeVisible();
  await stranger.close();

  await page.getByRole("button", { name: "Finish early" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /finish/i }).click();
  await expect(page.getByText(/out of 5 so far: you stopped at step/)).toBeVisible();
  await expect(page.getByText("Rule-based check").first()).toBeVisible();
  await expect(page.getByText("AI feedback is not configured.")).toBeVisible();
  done();
});

test("an assessment keeps answers after a refresh and locks when finished", async ({ page }) => {
  await page.goto("/assessments");
  await page.getByRole("button", { name: /start/i }).first().click();
  await page.waitForURL(/\/assessments\/[0-9a-f-]{36}$/);
  const first = page.getByRole("radio").first();
  await first.check();
  await expect(page.getByRole("button", { name: "Question 1, answered" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("button", { name: "Question 1, answered" })).toBeVisible();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /finish/i }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/8/);
  await expect(page.getByRole("radio")).toHaveCount(0);
});
