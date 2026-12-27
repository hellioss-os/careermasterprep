import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { newEmail, noSidewaysScroll, signUp, watchForErrors } from "./helpers";

async function cleanAxe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
}

// These hold whatever vacancies the sources have today, none included.
test("Discover says what it needs, where roles come from and what is missing", async ({ page }) => {
  const done = watchForErrors(page);
  await signUp(page, newEmail("discover"));
  await page.goto("/dashboard");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Jobs" }).click();
  await expect(page).toHaveURL(/\/jobs\/discover$/);
  await expect(page.locator("main")).not.toContainText("(made up)");
  await expect(page.getByRole("link", { name: "Complete your profile" })).toHaveAttribute("href", "/settings#goals");
  const sources = page.locator("#sources");
  await sources.locator("summary").first().click();
  await expect(page.getByRole("button", { name: "Check for new roles" })).toBeVisible();
  await expect(sources).toContainText("not the whole market");
  await expect(page.locator("main")).not.toContainText(/all jobs|every vacancy/i);
  await noSidewaysScroll(page);
  await cleanAxe(page);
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
  await expect(page.locator('main a[href="https://vercel.com/hellioss/careermasterprep/settings/environment-variables"]').first()).toBeVisible();
  await expect(page.locator("main input, main textarea")).toHaveCount(0);
  const index = page.getByRole("listitem").filter({ hasText: "Search index (Firecrawl)" }).first();
  // The steps stand there exactly when there is no key.
  const ready = await index.getByText("Ready", { exact: true }).isVisible();
  await expect(page.locator('main a[href="https://www.firecrawl.dev/app/api-keys"]')).toHaveCount(ready ? 0 : 1);
});

test("search and filters live in the address, by keyboard too, and each can be taken away", async ({ page }) => {
  const done = watchForErrors(page);
  await signUp(page, newEmail("filters"));
  await page.goto("/jobs/discover");
  await page.getByLabel("Role", { exact: true }).fill("analyst");
  await page.getByLabel("Place", { exact: true }).fill("Singapore");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/q=analyst&place=Singapore/);
  await page.getByRole("button", { name: "Sponsorship", exact: true }).press("Enter");
  await page.getByRole("checkbox", { name: "Unknown" }).press("Space");
  await expect(page).toHaveURL(/sponsorship=unknown/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Sponsorship 1 in use" })).toBeFocused();
  await page.getByRole("button", { name: "Graduation", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Fits my graduation date" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Add your graduation month" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Sort by").selectOption("newest");
  await expect(page).toHaveURL(/q=analyst&place=Singapore&sponsorship=unknown&sort=newest/);
  await cleanAxe(page);
  const chips = page.getByRole("list", { name: "Filters in use" });
  await expect(chips.getByRole("link", { name: /^Remove filter/ })).toHaveCount(3);
  await chips.getByRole("link", { name: "Remove filter: Role: analyst" }).press("Enter");
  await expect(page).not.toHaveURL(/q=/);
  await expect(page).toHaveURL(/place=Singapore&sponsorship=unknown/);
  await expect(page.getByLabel("Role", { exact: true })).toHaveValue("");
  await chips.getByRole("link", { name: "Clear all filters" }).click();
  await expect(page).toHaveURL(/\/jobs\/discover$/);
  done();
});

test("on a phone the filters open in a sheet and the button counts them", async ({ page }) => {
  await signUp(page, newEmail("sheet"));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/jobs/discover");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const sheet = page.getByRole("dialog");
  // Quick choices add up, even before the list has answered.
  await sheet.getByRole("checkbox", { name: "Singapore" }).click();
  await sheet.getByRole("checkbox", { name: "Greenhouse" }).click();
  await expect(page).toHaveURL(/country=SG&source=greenhouse/);
  await cleanAxe(page);
  await sheet.getByRole("button", { name: /^Show / }).click();
  await expect(page.getByRole("button", { name: "Filters, 2 in use" })).toBeFocused();
  await noSidewaysScroll(page);
});

test("a wider search gives an answer and never holds up the page", async ({ page }) => {
  let answer = () => {};
  const waiting = new Promise<void>((resolve) => (answer = resolve));
  // Real searches cost, so the server's answer is given here.
  await page.route("**/jobs/discover/wider", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ role: "strategy analyst", country: "SG" });
    await waiting;
    await route.fulfill({ json: { ok: true, data: { status: "limited", message: "You have used today’s searches." } } });
  });
  await signUp(page, newEmail("wider"));
  await page.goto("/jobs/discover?q=strategy+analyst&country=SG");
  await page.getByRole("button", { name: "Search wider for “strategy analyst” in Singapore" }).click();
  await expect(page.getByText("You can go on using the page.")).toBeVisible();
  await page.locator("#sources summary").first().click();
  await expect(page.locator("#sources")).toContainText("Found a role somewhere else?");
  answer();
  await expect(page.getByText("You have used today’s searches.")).toBeVisible();
});

test("a wider search needs a signed-in person", async ({ request }) => {
  const response = await request.post("/jobs/discover/wider", { data: { role: "analyst", country: null }, maxRedirects: 0 });
  expect(response.status()).not.toBe(200);
});
