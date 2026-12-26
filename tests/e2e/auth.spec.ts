import { expect, test } from "@playwright/test";
import { newEmail, PASSWORD, signUp, watchForErrors } from "./helpers";

test("sign up, reload, sign out, sign in, delete the account", async ({ page }) => {
  const done = watchForErrors(page);
  const email = newEmail("auth");
  await signUp(page, email);
  await page.goto("/settings");
  await page.reload();
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/auth\/sign-in/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("the wrong password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password do not match an account.")).toBeVisible();
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Delete my account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Type .* to confirm/).fill(email);
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("link", { name: "Create an account" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/auth\/sign-in/);
  done();
});

test("signed-out visitors reach no page and no data", async ({ page, request }) => {
  const id = crypto.randomUUID();
  for (const path of ["/dashboard", "/jobs", `/jobs/${id}`, "/applications", `/applications/${id}`, "/cv", `/cv/${id}`, "/interview", "/assessments", "/profile", "/settings"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/auth\/sign-in/);
  }
  for (const path of ["/api/account/export", `/api/documents/${id}`, `/api/cv/${id}/export?format=pdf`]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(401);
  }
  const upload = await request.post("/api/documents", { multipart: { file: { name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") } }, maxRedirects: 0 });
  expect(upload.status()).toBe(401);
});

test("security headers are set, and health says nothing private", async ({ request }) => {
  const response = await request.get("/auth/sign-in");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();
  const health = await (await request.get("/api/health")).json();
  expect(Object.keys(health).sort()).toEqual(["ai", "database", "storage"]);
});

test("a password never reaches the address, even when the button is pressed before the page script loads", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const [path, button] of [
    ["/auth/sign-in", "Sign in"],
    ["/auth/sign-up", "Create account"],
  ] as const) {
    await page.goto(path);
    if (path.endsWith("up")) await page.getByLabel("Full name").fill("Test Person");
    await page.getByLabel("Email").fill("someone@example.com");
    await page.getByLabel("Password").fill("secret-pass");
    await page.getByRole("button", { name: button }).click();
    await page.waitForLoadState();
    expect(page.url()).not.toMatch(/secret-pass|someone/);
  }
  await context.close();
});
