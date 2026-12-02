import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

process.env["PLAYWRIGHT_BROWSERS_PATH"] ??= "0";
const directory = process.env["ABGIN_DOCUMENTATION_DIST"];
if (!directory) throw new Error("Set ABGIN_DOCUMENTATION_DIST to the independent catalog consumer's dist directory.");

const baseURL = "http://127.0.0.1:4315";
const chromium = {
  launchOptions: { args: ["--blink-settings=prefersReducedTransparency=false", "--enable-unsafe-swiftshader"] },
};

export default defineConfig({
  testDir: "tests/browser",
  testMatch: "documentation-*.spec.ts",
  workers: 3,
  outputDir: "test-results/documentation",
  reporter: [["list"], ["json", { outputFile: "test-results/documentation-results.json" }]],
  use: { baseURL },
  webServer: {
    command: "node tools/serve.ts 4315",
    url: `${baseURL}/index.html`,
    env: { ABGIN_SERVE_ROOT: resolve(directory) },
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], channel: "chrome", ...chromium } },
    { name: "msedge", use: { ...devices["Desktop Edge"], channel: "msedge", ...chromium } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  ],
});
