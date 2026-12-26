import { test as setup } from "@playwright/test";
import { newEmail, OWNER, signUp, STRANGER } from "./helpers";

for (const [name, file] of [
  ["owner", OWNER],
  ["stranger", STRANGER],
] as const) {
  setup(`create ${name}`, async ({ page }) => {
    await signUp(page, newEmail(name));
    await page.getByRole("button", { name: "Skip for now" }).click();
    await page.waitForURL(/\/dashboard/);
    await page.context().storageState({ path: file });
  });
}
