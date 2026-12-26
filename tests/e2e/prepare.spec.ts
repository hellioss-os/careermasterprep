import { expect, test } from "@playwright/test";
import { Document, Packer, Paragraph } from "docx";
import { newEmail, noSidewaysScroll, signUp, watchForErrors } from "./helpers";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const SHOTS = process.env.SHOTS;

/** An invented CV. No real one is ever in the repository. */
const inventedCv = () =>
  Packer.toBuffer(
    new Document({
      sections: [
        {
          children: [
            "TEST PERSON",
            "Bandung | +62 800 0000 0000 | test.person@example.com | linkedin.com/in/example-test",
            "Economics student with internship experience at Example Institute and Contoh Retail. Interviewed 24 shop owners and built weekly sales reports in Excel and SQL.",
            "EDUCATION",
            "Bachelor of Economics, Universitas Contoh",
            "Aug 2023 - Aug 2027",
            "WORK EXPERIENCE",
            "Research Intern, Example Institute",
            "Jun 2026 - Aug 2026",
            "• Interviewed 24 shop owners and summarised the findings in a 12-page report",
            "Data Analyst Intern, Contoh Retail Group",
            "Jan 2026 - Mar 2026",
            "• Built weekly sales reports in Excel and SQL for 6 regional teams",
            "SKILLS",
            "Excel, SQL, PowerPoint",
          ].map((text) => new Paragraph({ text })),
        },
      ],
    }),
  );

// Uses the vacancies the database holds. With none, refresh the sources first.
test("from an uploaded CV to five prepared applications on real vacancies, with nothing sent until the person says so", async ({ page }) => {
  test.setTimeout(170_000);
  const done = watchForErrors(page);
  const shot = async (name: string) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
  };
  await signUp(page, newEmail("prepare"));
  await page.getByRole("button", { name: "Fill in for an Indonesian student or graduate" }).click();
  await shot("1-onboarding");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/cv");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "invented.docx", mimeType: DOCX, buffer: await inventedCv() });
  await page.getByRole("link", { name: "Find the career facts in it" }).click();
  await page.getByRole("button", { name: "Find career facts" }).click();
  await page.getByRole("link", { name: "Review the suggested facts" }).click();
  await page.waitForURL(/\/profile/);
  const confirm = page.getByRole("button", { name: "Confirm", exact: true });
  await expect(confirm.first()).toBeVisible();
  for (let left = await confirm.count(); left > 0; left--) {
    await confirm.first().click();
    await expect(confirm).toHaveCount(left - 1);
  }

  await page.goto("/jobs/discover");
  await expect(page.locator("main h1")).toContainText("in your target countries");
  const boxes = page.getByRole("checkbox", { name: /^Select / });
  expect(await boxes.count(), "fewer than five open vacancies: refresh the sources first").toBeGreaterThanOrEqual(5);
  await shot("2-discover");
  await page.getByRole("button", { name: /^Evidence and reasons/ }).first().click();
  await expect(page.getByText("Only the employer or the official site can confirm").first()).toBeVisible();
  await shot("3-evidence");
  for (let i = 0; i < 5; i++) await boxes.nth(i).check();
  await page.getByRole("button", { name: "Prepare", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Nothing is sent to employers");
  await dialog.getByRole("checkbox", { name: /cover letter/i }).check();
  await shot("4-dialog");
  await dialog.getByRole("button", { name: "Prepare 5 applications" }).click();
  await page.waitForURL(/\/prepare\/[0-9a-f-]{36}$/);

  const rows = page.locator('li[id^="p-"]');
  await expect(rows).toHaveCount(5);
  await expect(rows.getByText("Needs your review")).toHaveCount(5, { timeout: 90_000 });
  await noSidewaysScroll(page);
  await shot("5-batch");
  await expect(page.getByText(/submitted by you/i)).toHaveCount(0);

  // A letter keeps a gap for the person's own reason, and blocks approval until it is filled.
  const first = rows.first();
  await expect(first.getByRole("button", { name: /^Approve / })).toBeDisabled();
  await first.getByRole("link", { name: "Edit the cover letter" }).click();
  const letter = page.getByRole("textbox").first();
  await expect(letter).toHaveValue(/Example Institute|Contoh Retail/);
  await shot("6-letter");
  await letter.fill((await letter.inputValue()).replace(/\[[^\]]+\]/g, "I want to learn how your team works with clients."));
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByText(/saved/i).first()).toBeVisible();
  await page.goBack();
  await first.getByRole("button", { name: /^Approve / }).click();
  await expect(first.getByText("Ready for you to submit")).toBeVisible();
  await expect(first.getByRole("link", { name: /employer/i })).toHaveAttribute("rel", /noopener/);
  await shot("7-ready");

  const cv = await first.getByRole("link", { name: "Open the CV" }).getAttribute("href");
  const pdf = await page.request.get(`/api${cv}/export?format=pdf`);
  expect(pdf.status(), await pdf.text().catch(() => "")).toBe(200);
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  expect((await page.request.get(`/api${cv}/export?format=docx`)).status()).toBe(200);

  await page.goto("/applications");
  await expect(page.getByText("Prepared, not sent").filter({ visible: true }).first()).toBeVisible();
  await page.goBack();
  await first.getByRole("button", { name: /^I submitted it/ }).click();
  await shot("8-submitted-dialog");
  await page.getByRole("dialog").getByRole("button", { name: /submitted/i }).click();
  await expect(first.getByText("Submitted by you")).toBeVisible();
  await expect(rows.getByText("Submitted by you")).toHaveCount(1);
  done();
});
