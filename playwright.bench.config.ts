import { defineConfig, devices } from "@playwright/test";

// Benchmarks (tests/bench): one worker, one browser at a time, separate from the test suites. The page is cross-origin
// isolated (ABGIN_ISOLATE), so timers have their finest resolution; Firefox gets the same through preferences.
process.env["PLAYWRIGHT_BROWSERS_PATH"] ??= "0";
const PORT = Number(process.env["ABGIN_TEST_PORT"] ?? 4312);
const viewport = { width: 1280, height: 800 };
const launchOptions = { args: ["--blink-settings=prefersReducedTransparency=false"] };

export default defineConfig({
  testDir: "tests/bench",
  testMatch: "**/*.bench.ts",
  outputDir: "test-results/bench-output",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["line"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "off" },
  webServer: {
    command: `node tools/serve.ts ${PORT}`,
    url: `http://127.0.0.1:${PORT}/package.json`,
    env: { ABGIN_ISOLATE: "1" },
    reuseExistingServer: false,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport, channel: "chrome", launchOptions } },
    { name: "msedge", use: { ...devices["Desktop Edge"], viewport, channel: "msedge", launchOptions } },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        viewport,
        launchOptions: { firefoxUserPrefs: { "privacy.reduceTimerPrecision": false } },
      },
    },
  ],
});
