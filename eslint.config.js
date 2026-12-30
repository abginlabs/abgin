// ESLint 10 flat config: typescript-eslint strict type-checked rules, plus the package-boundary rules of
// ARCHITECTURE.md section 5 (also enforced by tools/check-boundaries.ts and the size fixtures).
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

const restrict = (patterns) => ({ "no-restricted-imports": ["error", { patterns }] });
const internal = {
  group: ["@abgin/*/src/*", "@abgin/*/dist/*", "../../*/src/*"],
  message: "Import public entry points only.",
};
const frameworks = {
  group: ["react", "react-dom", "vue", "@vue/*", "svelte", "@angular/*", "laravel-*", "livewire"],
  message: "Packages must not depend on application frameworks (ARCHITECTURE.md section 5).",
};

export default defineConfig(
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      "artifacts/verification/**",
      ".review/**",
      "tests/size/.build/**",
      // Built by the browser tests' setup.
      "tests/browser/.generated/**",
      "test-results/**",
      "playwright-report/**",
      // Sources of other projects, in their languages: read as text by the class selection tests.
      "packages/css/tests/fixtures/**",
      // Projects of their own with their own dependencies; tools/consumers.ts builds and type-checks them.
      "examples/**",
      // The starters of @abgin/create, copied from examples/ by its build.
      "packages/create/templates/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.repo.json", "./packages/*/tsconfig.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
    },
  },
  {
    files: ["**/*.js", "tools/website-handoff/*.mjs", "tests/unit/private-*.spec.mjs"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["tests/browser/fixtures/**/*.js", "tests/bench/fixtures/**/*.js"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["packages/core/src/**/*.ts"],
    rules: restrict([{ group: ["@abgin/*"], message: "@abgin/core imports nothing from the monorepo." }, frameworks]),
  },
  {
    files: ["packages/ui/src/**/*.ts"],
    rules: restrict([
      { group: ["@abgin/glass", "@abgin/glass/*"], message: "@abgin/ui must not import @abgin/glass." },
      internal,
      frameworks,
    ]),
  },
  {
    files: ["packages/glass/src/**/*.ts"],
    rules: restrict([
      {
        group: ["@abgin/ui", "@abgin/ui/*", "@abgin/css", "@abgin/css/*"],
        message: "@abgin/glass must not import @abgin/ui or component CSS.",
      },
      internal,
      frameworks,
    ]),
  },
  {
    files: ["packages/abgin/src/**/*.ts"],
    rules: restrict([internal, frameworks]),
  },
  {
    files: ["packages/tailwind/src/**/*.ts"],
    rules: restrict([
      {
        group: ["@abgin/ui", "@abgin/ui/*", "@abgin/glass", "@abgin/glass/*", "@abgin/core", "@abgin/core/*"],
        message: "@abgin/tailwind needs no runtime package of Abgin; its data is generated at build time.",
      },
      internal,
      frameworks,
    ]),
  },
  {
    // They run in Node.js, never in a browser (D-111, D-143).
    files: ["packages/create/src/**/*.ts", "packages/mcp/src/**/*.ts"],
    languageOptions: { globals: globals.node },
    rules: restrict([internal, frameworks]),
  },
  {
    files: [
      "packages/*/tests/**/*.ts",
      "packages/*/scripts/**/*.ts",
      "tests/**/*.ts",
      "tools/**/*.ts",
      "packages/css/scripts/**/*.ts",
      "*.config.ts",
      "apps/*/*.config.ts",
    ],
    languageOptions: { globals: globals.node },
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
);
