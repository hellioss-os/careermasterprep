import { expect, test } from "@playwright/test";
import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import { newEmail, signUp, STRANGER, watchForErrors } from "./helpers";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** An invented CV, made here so no real one is ever in the repository. */
function inventedCv() {
  const heading = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_1 });
  const line = (text: string) => new Paragraph({ text });
  const bullet = (text: string) => new Paragraph({ text, bullet: { level: 0 } });
  return Packer.toBuffer(
    new Document({
      sections: [
        {
          children: [
            line("Test Person"),
            heading("Work Experience"),
            line("Research Intern, Example Institute"),
            line("Jun 2026 - Aug 2026"),
            bullet("Interviewed 24 shop owners and summarised the findings in a 12-page report"),
            heading("Skills"),
            line("Excel, PowerPoint"),
          ],
        },
      ],
    }),
  );
}

test("from an uploaded CV to confirmed facts to an exported CV, with an invented number stopped on the way", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const done = watchForErrors(page);
  await signUp(page, newEmail("cv"));
  await page.goto("/cv");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "invented.docx", mimeType: DOCX, buffer: await inventedCv() });
  await page.getByRole("link", { name: "Find the career facts in it" }).click();
  await page.waitForURL(/\/cv\/documents\//);
  const fileAddress = `/api/documents/${page.url().split("/").pop()!}`;
  await page.getByRole("button", { name: "Find career facts" }).click();
  await expect(page.getByRole("link", { name: "Review the suggested facts" })).toBeVisible();

  const stranger = await browser.newContext({ storageState: STRANGER });
  expect((await stranger.request.get(fileAddress)).status()).toBe(404);
  await stranger.close();
  const download = await page.request.get(fileAddress);
  expect(download.headers()["content-disposition"]).toMatch(/^attachment/);

  await page.goto("/profile");
  await expect(page.getByText("Research Intern").first()).toBeVisible();
  for (let left = await page.getByRole("button", { name: "Confirm", exact: true }).count(); left > 0; left--) {
    await page.getByRole("button", { name: "Confirm", exact: true }).first().click();
    await expect(page.getByRole("button", { name: "Confirm", exact: true })).toHaveCount(left - 1);
  }

  await page.goto("/cv");
  await page.getByRole("button", { name: "New version" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Consulting CV");
  await dialog.getByLabel("Start from").selectOption("facts");
  await dialog.locator("button[type=submit]").click();
  await page.waitForURL(/\/cv\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;

  for (const format of ["docx", "pdf"]) {
    const response = await page.request.get(`/api/cv/${id}/export?format=${format}`);
    expect(response.status(), `${format}: ${response.ok() ? "" : await response.text()}`).toBe(200);
    expect((await response.body()).subarray(0, 4).toString("latin1")).toBe(format === "pdf" ? "%PDF" : "PK\x03\x04");
  }

  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PDF" }).click();
  expect((await file).suggestedFilename()).toMatch(/Consulting CV\.pdf$/);

  const bullet = page.getByRole("textbox", { name: /^Line 1 of/ }).first();
  await bullet.fill("Interviewed 240 shop owners");
  await expect(page.getByText(/“240” is not in the linked/).first()).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => (await page.request.get(`/api/cv/${id}/export?format=pdf`)).status()).toBe(422);
  await expect(page.getByRole("button", { name: /suggest/i }).first()).toBeDisabled();
  done();
});
