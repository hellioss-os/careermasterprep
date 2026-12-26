import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
/** Set E2E_BASE_URL to test a server that is already running. */
const live = Boolean(process.env.E2E_BASE_URL);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

/** Runs against a production build (`npm run build` first) and the Neon branch in .env.local. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"]],
  use: { baseURL, trace: "off", timezoneId: "Asia/Jakarta" },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/, teardown: "cleanup" },
    { name: "cleanup", testMatch: /.*\.teardown\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testIgnore: /(mobile|with-key)\.spec\.ts/, dependencies: ["setup"] },
    { name: "mobile", use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }, dependencies: ["setup"], testMatch: /mobile\.spec\.ts/ },
    ...(live ? [] : [{ name: "with-key", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, baseURL: `http://localhost:${port + 1}` }, testMatch: /with-key\.spec\.ts/, teardown: "cleanup" }]),
  ],
  webServer: live
    ? undefined
    : [
        { command: `npx next start -p ${port}`, url: `${baseURL}/api/health`, reuseExistingServer: !process.env.CI, timeout: 60_000 },
        { command: `node tests/e2e/gemini-stand-in.mjs ${port + 2}`, url: `http://127.0.0.1:${port + 2}/`, reuseExistingServer: !process.env.CI },
        {
          command: `npx next start -p ${port + 1}`,
          url: `http://localhost:${port + 1}/api/health`,
          reuseExistingServer: !process.env.CI,
          timeout: 60_000,
          env: { GEMINI_API_KEY: "not-a-real-key", GEMINI_MODEL: "stand-in-model", GEMINI_BASE_URL: `http://127.0.0.1:${port + 2}` },
        },
      ],
});
