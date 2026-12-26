import { expect, test, type Page } from "@playwright/test";
import { newEmail, signUp, watchForErrors } from "./helpers";

// The server for this project has a made-up key and talks to gemini-stand-in.mjs, not to Google.

async function addFact(page: Page, title: string, detail: string) {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Add a fact" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("[name=title]").fill(title);
  await dialog.locator("[name=organization]").fill("Example Institute");
  await dialog.locator("[name=detail]").fill(detail);
  await dialog.getByRole("button", { name: "Add fact" }).click();
  await expect(dialog).toBeHidden();
}

test("with a key, AI answers are labelled with the model, and unsupported claims are thrown away", async ({ page }) => {
  test.setTimeout(60_000);
  const done = watchForErrors(page);
  await signUp(page, newEmail("ai"));
  await page.goto("/settings/integrations");
  const ai = page.getByRole("listitem").filter({ hasText: "AI (Google Gemini)" });
  await expect(ai.getByText("On", { exact: true })).toBeVisible();
  await addFact(page, "Research intern", "Analysed data from 24 shops in Excel.");

  await page.goto("/jobs/new");
  await page.getByRole("button", { name: "From pasted text" }).click();
  await page.getByLabel("Job text").fill("Company: Stand-in Foods\nLocation: Jakarta\n\nYou will use Excel every day.");
  await page.locator("form button[type=submit]").click();
  await page.locator("input[name=title]").fill("Analyst");
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/jobs\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Ask AI" }).click();
  await expect(page.getByText("AI (stand-in-model)").filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator("main")).toContainText("81");
  await expect(page.locator("main")).not.toContainText("99");
  await expect(page.locator("main")).not.toContainText("Words the post never said");

  await page.goto("/cv");
  await page.getByRole("button", { name: "New version" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("AI CV");
  await dialog.getByLabel("Start from").selectOption("facts");
  await dialog.locator("button[type=submit]").click();
  await page.waitForURL(/\/cv\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Suggest wording" }).click();
  await expect(page.getByRole("button", { name: "Suggest wording" })).toBeEnabled();
  await expect(page.locator("main")).toContainText(/left out|withheld|not shown|failed the/i);
  await expect(page.locator("main")).not.toContainText("999 clients");

  await page.goto("/interview");
  await page.getByRole("button", { name: "Start the case" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Your answer").fill("Is the goal to restore profit, and by when?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log")).toContainText("Is the goal to restore profit");
  await page.getByLabel("Your answer").fill("I would split profit into revenue and costs, because sales grew while profit fell.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log")).toContainText("I would split profit into revenue");
  await page.getByRole("button", { name: "Finish early" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /finish/i }).click();
  await expect(page.getByText("Rule-based check").first()).toBeVisible();
  await page.getByRole("button", { name: /AI feedback/i }).click();
  await expect(page.getByText("AI (stand-in-model)").first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText("words never said");
  done();
});
