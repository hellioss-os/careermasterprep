import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { newEmail, noSidewaysScroll, signUp, watchForErrors } from "./helpers";

// These hold whatever vacancies the sources have today, none included.
test("Discover says what it needs, where roles come from and what is missing", async ({ page }) => {
  const done = watchForErrors(page);
  await signUp(page, newEmail("discover"));
  await page.goto("/dashboard");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Jobs" }).click();
  await expect(page).toHaveURL(/\/jobs\/discover$/);
  await expect(page.locator("main")).not.toContainText("(made up)");
  await expect(page.getByRole("link", { name: "Complete your profile" })).toHaveAttribute("href", "/settings#goals");
  await expect(page.getByRole("button", { name: "Check for new roles" })).toBeVisible();
  const sources = page.locator("#sources");
  for (const name of ["LinkedIn", "Indeed", "Glassdoor", "Glints", "JobStreet"]) await expect(sources).toContainText(name);
  await noSidewaysScroll(page);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
  await sources.getByRole("link", { name: "Paste text" }).click();
  await expect(page.getByLabel("Job text")).toBeVisible();
  await page.goto("/jobs/discover");
  await page.getByRole("navigation", { name: "Job lists" }).getByRole("link", { name: "My jobs" }).click();
  await expect(page).toHaveURL(/\/jobs$/);
  done();
});

test("select a saved job and see that preparing sends nothing", async ({ page }) => {
  await signUp(page, newEmail("select"));
  await page.goto("/settings");
  await page.getByRole("button", { name: "Add sample data" }).click();
  await expect(page.getByRole("button", { name: "Remove sample data" })).toBeVisible();
  await page.goto("/jobs");
  await page.getByRole("checkbox", { name: /^Select / }).first().check();
  await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "In progress 2" }).click();
  await expect(page.getByRole("heading", { name: "2 jobs with an application" })).toBeVisible();
  await page.getByRole("checkbox", { name: /^Select / }).first().check();
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Prepare" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Nothing is sent to employers");
  await expect(dialog.getByRole("radio")).toHaveCount(3);
  await dialog.getByRole("button", { name: /^Remove / }).first().click();
  await expect(dialog.getByRole("button", { name: "Prepare 1 application" })).toBeVisible();
});

test("starting answers are offered, not chosen, and kept only when saved", async ({ page }) => {
  await signUp(page, newEmail("suggest"));
  const nationality = page.getByRole("combobox", { name: "Nationality" });
  const singapore = page.getByRole("checkbox", { name: "Singapore" });
  await expect(nationality).toHaveValue("");
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Fill in for an Indonesian student or graduate" }).click();
  await expect(nationality).toHaveValue("ID");
  await expect(singapore).toBeChecked();
  await page.reload();
  await expect(nationality).toHaveValue("");
  await page.getByRole("button", { name: "Fill in for an Indonesian student or graduate" }).click();
  await singapore.uncheck();
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.waitForURL(/\/dashboard/);
  await page.goto("/settings");
  await expect(nationality).toHaveValue("ID");
  await expect(singapore).not.toBeChecked();
  await expect(page.getByLabel("Full years of work after your studies")).toHaveValue("0");
});

test("the Gemini steps link to the official pages and have no field for a key", async ({ page }) => {
  await signUp(page, newEmail("gemini"));
  await page.goto("/settings/integrations");
  await expect(page.locator('main a[href="https://aistudio.google.com/app/apikey"]')).toBeVisible();
  await expect(page.locator('main a[href="https://vercel.com/hellioss/careermasterprep/settings/environment-variables"]')).toBeVisible();
  await expect(page.locator("main input, main textarea")).toHaveCount(0);
});
