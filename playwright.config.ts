import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";
export default defineConfig({
  testDir: "./tests-browser",
  testMatch: "**/*.pw.ts",
  workers: process.env.CI ? 2 : 1, fullyParallel: true,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["./tests-browser/kontaktbogen.ts"], ["html", { open: "never" }]],
  use: {
    baseURL, browserName: "chromium", viewport: { width: 1366, height: 768 },
    launchOptions: { executablePath: process.env.BROWSER_PFAD, args: ["--disable-webgl"] },
    actionTimeout: 10_000, screenshot: "only-on-failure", trace: { mode: "retain-on-failure", screenshots: false, snapshots: false },
  },
  webServer: {
    command: "node --experimental-transform-types --no-warnings tests-browser/vorbereiten.ts && npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
    url: baseURL, timeout: 300_000, reuseExistingServer: false,
  },
});
