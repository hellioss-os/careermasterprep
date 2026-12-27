#!/usr/bin/env node
// Checks a live deployment from the outside, as a new person would use it:
//   node scripts/smoke.mjs https://careermasterprep.vercel.app
// Creates one throwaway account and deletes it through the app, also when a check fails.

import { chromium } from "@playwright/test";

const base = process.argv[2]?.replace(/\/$/, "");
if (!/^https?:\/\//.test(base ?? "")) {
  console.error("usage: node scripts/smoke.mjs https://your-deployment");
  process.exit(2);
}
const email = `smoke-${Date.now()}@example.com`;
const password = `Smoke-${Math.random().toString(36).slice(2)}-9`;
let failed = 0;

async function check(name, run) {
  const started = Date.now();
  try {
    const note = await run();
    console.log(`pass  ${name}${note ? `: ${note}` : ""} (${Date.now() - started} ms)`);
    return true;
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}: ${String(error.message ?? error).split("\n")[0]}`);
    return false;
  }
}
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "Asia/Jakarta" });
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);
  const problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("response", (r) => r.status() >= 500 && problems.push(`${r.status()} ${new URL(r.url()).pathname}`));
  const open = async (path) => {
    await page.goto(base + path);
    const heading = await page.locator("main h1").innerText();
    assert(!/does not exist|could not load/.test(heading), `${path} shows "${heading}"`);
  };

  await check("health", async () => {
    const response = await context.request.get(`${base}/api/health`);
    const body = await response.json();
    assert(body.database && body.storage, JSON.stringify(body));
    return JSON.stringify(body);
  });
  await check("security headers", async () => {
    const headers = (await context.request.get(`${base}/auth/sign-in`)).headers();
    assert(headers["content-security-policy"]?.includes("frame-ancestors 'none'"), "no content security policy");
    assert(headers["strict-transport-security"], "no HSTS");
  });
  await check("the scheduled runs refuse strangers", async () => {
    for (const path of ["refresh", "refresh?layer=careers", "search", "search?check=1"]) {
      const answer = await context.request.get(`${base}/api/cron/${path}`, { headers: { authorization: "Bearer guess" } });
      assert(answer.status() === 401, `${path} answered ${answer.status()}`);
    }
  });
  await check("signed-out visitor is sent to sign in", async () => {
    await page.goto(`${base}/applications`);
    assert(page.url().includes("/auth/sign-in"), page.url());
  });

  const account = await check("sign up", async () => {
    await page.goto(`${base}/auth/sign-up`);
    await page.getByLabel("Full name").fill("Smoke Test");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/onboarding/);
  });
  if (account) {
    await check("session survives a reload", async () => {
      await open("/settings");
      await page.reload();
      await page.getByText(`Signed in as ${email}`).waitFor();
    });
    await check("application is saved and still there after a reload", async () => {
      await open("/applications/new");
      await page.getByLabel("Company").fill("Smoke Test Co");
      await page.getByLabel("Role").fill("Analyst");
      await page.getByRole("button", { name: "Add application" }).click();
      await page.waitForURL(/\/applications\/[0-9a-f-]{36}$/);
      await open("/applications");
      await page.getByText("Smoke Test Co").filter({ visible: true }).first().waitFor();
    });
    await check("job from pasted text", async () => {
      await open("/jobs/new");
      await page.getByRole("button", { name: "From pasted text" }).click();
      await page.locator("textarea").first().fill("Company: Smoke Foods\nLocation: Jakarta\n\nWe need Excel skills.");
      await page.locator("form button[type=submit]").first().click();
      await page.locator("input[name=title]").fill("Analyst");
      await page.locator("form button[type=submit]").last().click();
      await page.waitForURL(/\/jobs\/[0-9a-f-]{36}/);
      await page.getByText("Rule-based check").filter({ visible: true }).first().waitFor();
    });
    await check("private file upload, download and access", async () => {
      const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");
      const sent = await context.request.post(`${base}/api/documents`, { headers: { origin: base }, multipart: { file: { name: "smoke.pdf", mimeType: "application/pdf", buffer: pdf } } });
      assert(sent.ok(), `upload answered ${sent.status()}`);
      await open("/cv");
      const href = await page.locator('a[href^="/api/documents/"]').first().getAttribute("href");
      const got = await context.request.get(base + href);
      assert((await got.body()).equals(pdf), "the downloaded file differs");
      assert(got.headers()["content-disposition"]?.startsWith("attachment"), "not sent as an attachment");
      const visitor = await browser.newContext();
      const refused = await visitor.request.get(base + href, { maxRedirects: 0 });
      await visitor.close();
      assert(refused.status() === 401, `a visitor got ${refused.status()}`);
    });
    await check("job link is read by the server", async () => {
      await open("/jobs/new");
      await page.getByLabel("Web address").fill("https://neon.com/docs/introduction");
      await page.getByRole("button", { name: "Read the page" }).click();
      await page.locator("input[name=title]").waitFor();
      return `title read as "${await page.locator("input[name=title]").inputValue()}"`;
    });
    await check("CV from a confirmed fact, exported as PDF and DOCX", async () => {
      await open("/profile");
      await page.getByRole("button", { name: "Add a fact" }).click();
      const fact = page.getByRole("dialog");
      await fact.locator("[name=title]").fill("Research intern");
      await fact.locator("[name=organization]").fill("Smoke Institute");
      await fact.locator("[name=detail]").fill("Interviewed 24 shop owners.");
      await fact.getByRole("button", { name: "Add fact" }).click();
      await fact.waitFor({ state: "hidden" });
      await open("/cv");
      await page.getByRole("button", { name: "New version" }).first().click();
      const version = page.getByRole("dialog");
      await version.getByLabel("Name").fill("Smoke CV");
      await version.getByLabel("Start from").selectOption("facts");
      await version.locator("button[type=submit]").click();
      await page.waitForURL(/\/cv\/[0-9a-f-]{36}$/);
      const id = page.url().split("/").pop();
      for (const [format, magic] of [
        ["pdf", "%PDF"],
        ["docx", "PK"],
      ]) {
        const response = await context.request.get(`${base}/api/cv/${id}/export?format=${format}`);
        assert(response.ok(), `${format} answered ${response.status()}`);
        assert((await response.body()).toString("latin1").startsWith(magic), `${format} is not a ${format} file`);
      }
    });
    await check("real vacancies, dated and linked", async () => {
      await open("/jobs/discover");
      const title = await page.locator("main h1").innerText();
      const links = page.getByRole("link", { name: /^(Apply|Open) on .+: / });
      assert((await links.count()) >= 5, `"${title}"`);
      const href = await links.first().getAttribute("href");
      assert(/^https:\/\//.test(href), href);
      const posting = await context.request.get(href).catch(() => null);
      return `${title}. First link answers ${posting?.status() ?? "nothing"}`;
    });
    await check("vacancies by source and by sponsorship", async () => {
      const seen = [];
      const counted = async (query) => {
        await open(`/jobs/discover?${query}`);
        return page.getByRole("link", { name: /^(Apply|Open) on .+: / }).count();
      };
      for (const platform of ["workday", "company", "greenhouse", "linkedin"]) {
        const n = await counted(`country=all&source=${platform}`);
        assert(n > 0, `none from ${platform}`);
        seen.push(`${platform} ${n}`);
      }
      const confirmed = await counted("country=all&sponsorship=confirmed");
      assert(confirmed > 0, "no confirmed sponsorship");
      return `on the first page: ${seen.join(", ")}, confirmed sponsorship ${confirmed}`;
    });
    await check("one vacancy prepared, and not sent", async () => {
      await page.getByRole("checkbox", { name: /^Select / }).first().check();
      await page.getByRole("button", { name: "Prepare", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Prepare 1 application" }).click();
      await page.waitForURL(/\/prepare\/[0-9a-f-]{36}$/);
      const row = page.locator('li[id^="p-"]');
      const started = Date.now();
      await row.getByText("Needs your review").waitFor({ timeout: 45_000 });
      const cv = await row.getByRole("link", { name: "Open the CV" }).getAttribute("href");
      const pdf = await context.request.get(`${base}/api${cv}/export?format=pdf`);
      assert(pdf.ok(), `its PDF answered ${pdf.status()}`);
      assert((await page.getByText("Submitted by you").count()) === 0, "shown as submitted");
      return `ready in ${Date.now() - started} ms`;
    });
    await check("case interview starts", async () => {
      await open("/interview");
      await page.getByRole("button", { name: "Start the case" }).click();
      await page.getByLabel("Your answer").waitFor();
    });
    await check("every main page opens", async () => {
      for (const path of ["/dashboard", "/jobs", "/prepare", "/applications", "/cv", "/interview", "/assessments", "/profile", "/settings/integrations"]) await open(path);
    });
    await check("AI state is shown as it is", async () => {
      await open("/settings/integrations");
      const text = await page.getByRole("listitem").filter({ hasText: "AI (Google Gemini)" }).first().innerText();
      return text.split("\n")[1];
    });
    await check("delete the throwaway account", async () => {
      await open("/settings");
      await page.getByRole("button", { name: "Delete my account" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("textbox").fill(email);
      await dialog.getByRole("button", { name: "Delete my account" }).click();
      await page.getByRole("link", { name: "Create an account" }).waitFor();
    });
  }
  await check("no script or server errors", async () => assert(!problems.length, problems.slice(0, 3).join("; ")));
  await browser.close();
  console.log(failed ? `${failed} check(s) failed` : "all checks passed");
  process.exit(failed ? 1 : 0);
})();
