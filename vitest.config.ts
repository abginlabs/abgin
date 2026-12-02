import { defineConfig } from "vitest/config";

// Vitest runs the maintained unit suites in Node. Browser tests use Playwright (`*.e2e.ts`).
export default defineConfig({
  test: {
    include: ["packages/*/tests/**/*.spec.ts", "tests/unit/**/*.spec.ts", "tests/unit/private-*.spec.mjs"],
    environment: "node",
    passWithNoTests: false,
    reporters: ["default"],
  },
});
