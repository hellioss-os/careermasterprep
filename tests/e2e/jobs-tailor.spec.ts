import { expect, test } from "@playwright/test";
import dotenv from "dotenv";
import { neon } from "@neondatabase/serverless";
import { newEmail, noSidewaysScroll, signUp, watchForErrors } from "./helpers";

dotenv.config({ path: ".env.local", quiet: true });
const url = process.env.DATABASE_URL;

const TEXT = `Junior Analyst in Singapore. You will build market models and prepare client reports with the team. ${"You need strong Excel and clear English. ".repeat(6)}`;

test("a job known only from search asks for its text, and then makes a CV", async ({ page }) => {
  test.skip(!url || Boolean(process.env.E2E_BASE_URL && !process.env.E2E_BASE_URL.includes("localhost")), "needs the database of the server under test");
  const sql = neon(url!);
  const id = crypto.randomUUID();
  const title = `Junior Analyst ${id.slice(0, 8)}`;
  const done = watchForErrors(page);
  await signUp(page, newEmail("tailor"));
  await page.goto("/jobs/new");
  await page.getByRole("button", { name: "From pasted text" }).click();
  await page.getByLabel("Job text").fill(`${title}. Apply now.`);
  await page.locator("form button[type=submit]").click();
  await page.locator("input[name=title]").fill(title);
  await page.getByLabel("Company").fill("Test (made up)");
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/jobs\/[0-9a-f-]{36}/);
  const jobId = page.url().match(/[0-9a-f-]{36}/)![0];
  // Seen long ago, so no list shows this vacancy to anyone.
  await sql`insert into postings (id, adapter, board, external_id, title, company, url, platform, via, text_kind, verification, description, sponsorship, dedupe_key, last_seen_at)
    values (${id}, 'search', 'e2e-tailor', ${id}, ${title}, 'Test (made up)', 'https://example.com/board', 'linkedin', 'search', 'snippet', 'unverified', 'Apply now.', '{"status":"unknown","evidence":[]}', ${id}, '2020-01-01')`;
  try {
    await sql`update jobs set posting_id = ${id}, source = 'url' where id = ${jobId}`;
    await page.goto(`/jobs/${jobId}`);
    await expect(page.getByRole("heading", { name: "Only a short excerpt is known" })).toBeVisible();
    await expect(page.getByText("Found through search, not checked with the employer")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open on LinkedIn", exact: true })).toHaveAttribute("href", "https://example.com/board");
    await page.setViewportSize({ width: 375, height: 812 });
    await noSidewaysScroll(page);

    // Without confirmed facts there is nothing to build from, and the page says where to go.
    await page.getByRole("button", { name: /^Tailor CV for/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Tailor without the text" }).click();
    await expect(dialog.getByRole("link", { name: "Open Career facts" })).toBeVisible();
    await sql`insert into career_facts (user_id, kind, title, organization, start_date, end_date, detail) select user_id, 'experience', 'Research Intern', 'Example Institute', 'Jun 2026', 'Aug 2026', 'Interviewed 24 shop owners and built weekly reports in Excel' from jobs where id = ${jobId}`;
    await dialog.getByLabel("Full text of the vacancy").fill(TEXT);
    await dialog.getByRole("button", { name: "Save text and tailor CV" }).click();
    await page.waitForURL(/\/cv\/[0-9a-f-]{36}/);
    await expect(page.locator("main")).toContainText("Example Institute");

    await page.goto(`/jobs/${jobId}`);
    await expect(page.locator("main")).toContainText("You need strong Excel");
    await expect(page.getByRole("heading", { name: "Only a short excerpt is known" })).toHaveCount(0);
    await page.getByRole("button", { name: /^Prepare application for/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Prepare 1 application" }).click();
    await page.waitForURL(/\/prepare\/[0-9a-f-]{36}$/);
    await expect(page.locator('li[id^="p-"]')).toHaveCount(1);
  } finally {
    await sql`delete from postings where id = ${id}`;
  }
  done();
});
