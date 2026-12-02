import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Smoke tests of the examples as tools/consumers.ts installed them from the packed tarballs (tests/consumers). Run through
// that tool, which sets ABGIN_CONSUMERS (the directory of the installed examples) and ABGIN_CONSUMERS_READY (the examples
// that were installed and built). Browsers as in playwright.config.ts.
process.env["PLAYWRIGHT_BROWSERS_PATH"] ??= "0";

const WORK = process.env["ABGIN_CONSUMERS"] ?? "";
const READY = new Set((process.env["ABGIN_CONSUMERS_READY"] ?? "").split(",").filter(Boolean));
const CI = Boolean(process.env["CI"]);
const chromiumArgs = ["--blink-settings=prefersReducedTransparency=false"];
const python = READY.has("django") ? readFileSync(join(WORK, "django-python.txt"), "utf8").trim() : "";

export default defineConfig({
  testDir: "tests/consumers",
  testMatch: "**/*.e2e.ts",
  testIgnore: ["html", "vite-ts", "tailwind", "documentation", "react", "react-strict", "vue", "laravel", "django"]
    .filter((name) => !READY.has(name))
    .map((name) => `**/${name}.e2e.ts`),
  fullyParallel: true,
  forbidOnly: CI,
  retries: 0,
  // The fixture applications share their test servers, including Laravel's PHP development server.
  workers: 2,
  outputDir: "test-results/consumers",
  reporter: [["list"], ["json", { outputFile: "test-results/consumers-results.json" }]],
  use: { trace: "off" },
  webServer: [
    {
      command: "node tools/serve.ts 4320",
      env: { ABGIN_SERVE_ROOT: WORK },
      url: "http://127.0.0.1:4320/node/package.json",
      reuseExistingServer: false,
    },
    ...(READY.has("laravel")
      ? [
          {
            command: "php artisan serve --host=127.0.0.1 --port=4321 --no-reload",
            cwd: join(WORK, "laravel"),
            url: "http://127.0.0.1:4321/",
            reuseExistingServer: false,
            timeout: 60_000,
          },
        ]
      : []),
    ...(READY.has("django")
      ? [
          {
            command: `"${python}" manage.py runserver 127.0.0.1:4322 --noreload`,
            cwd: join(WORK, "django"),
            url: "http://127.0.0.1:4322/",
            reuseExistingServer: false,
            timeout: 60_000,
          },
        ]
      : []),
  ],
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(CI ? {} : { channel: "chrome" }),
        launchOptions: { args: chromiumArgs },
      },
    },
    ...(CI
      ? []
      : [
          {
            name: "msedge",
            use: { ...devices["Desktop Edge"], channel: "msedge", launchOptions: { args: chromiumArgs } },
          },
        ]),
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  ],
});
