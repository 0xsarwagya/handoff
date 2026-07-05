import { defineConfig, devices } from "@playwright/test";

/**
 * Cross-browser matrix for handoff.
 *
 *  chromium-transfer    : the real journey. Create an offer in one page,
 *                         open offer.url in a fresh context, receive the
 *                         exact state. Plus malformed fragments, oversized
 *                         payloads, and fragment scrubbing.
 *  firefox-transfer     : same journey on Gecko.
 *  webkit-transfer      : same journey on WebKit.
 *  chromium-unsupported : Compression Streams stubbed out — encoding must
 *                         degrade to uncompressed, and receiving a
 *                         compressed artifact must surface UNSUPPORTED.
 *                         Chromium-only because the code path is
 *                         engine-independent.
 *
 * The transfer projects are the release gate: an artifact created in any
 * engine must decode to the identical state in every engine.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "on-first-retry",
  },
  webServer: {
    command:
      "pnpm exec vite --config tests/e2e/fixtures/vite.config.ts --port 4173 --strictPort",
    url: "http://127.0.0.1:4173/sender.html",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [
    {
      name: "chromium-transfer",
      testMatch: /transfer\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "firefox-transfer",
      testMatch: /transfer\.spec\.ts$/,
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "webkit-transfer",
      testMatch: /transfer\.spec\.ts$/,
      use: { ...devices["Desktop Safari"] },
    },
    {
      name: "chromium-unsupported",
      testMatch: /unsupported\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
