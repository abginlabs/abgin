// A fixed build (LOOK_CONTRACT.md section 6) draws what the switchable build draws: a style baked in on the page, with
// no data-style, against the same style switched on with data-style on the page. Every component sheet, in the style's
// own theme and in dark inside it, compared by every computed property of every element and of its ::before and ::after.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { SHEETS, SHEET_STYLE } from "./component-sheets.ts";
import { computed, customProperties, differences } from "./computed.ts";
import { CSS, open } from "./helpers.ts";

const SHEET = "[data-test-sheet]";
const ROOT = join(import.meta.dirname, "..", "..");
const PACKS = (
  JSON.parse(readFileSync(join(ROOT, "packages", "styles", "dist", "styles.json"), "utf8")) as {
    designs: Record<string, { fixed?: { css: string; patches?: Record<string, string> } }>;
  }
).designs;
/** A file of @abgin/styles as the test server serves it. */
const served = (file: string): string => file.replace(/^@abgin\/styles\//, "/packages/styles/dist/");

const markup = (attributes: string): string =>
  `${SHEET_STYLE(true, SHEET)}${Object.values(SHEETS)
    .map((sheet) => `<div data-test-sheet ${attributes}>${sheet}</div>`)
    .join("")}`;

test.use({ viewport: { width: 1000, height: 900 } });
test.setTimeout(180_000);

for (const style of ["clay", "skeuo"])
  for (const [theme, dir] of [
    ["", "ltr"],
    ["dark", "rtl"],
  ] as const)
    test(`a fixed build draws what the switchable one does: ${style}, ${theme || "its own theme"}, ${dir}`, async ({
      page,
    }) => {
      const fixed = PACKS[style]?.fixed;
      expect(fixed).toBeDefined();
      const html = markup(`${theme ? `data-theme="${theme}" ` : ""}dir="${dir}"`);

      await open(page, [CSS.standard, `/packages/styles/dist/${style}.css`], html);
      await page.evaluate((name) => {
        document.documentElement.setAttribute("data-style", name);
      }, style);
      const custom = await customProperties(page);
      const expected = await computed(page, SHEET, "", custom);
      expect(expected.length).toBeGreaterThan(1000);

      await open(page, [CSS.standard, ...[fixed!.css, ...Object.values(fixed!.patches ?? {})].map(served)], html);
      expect(await page.evaluate(() => document.documentElement.hasAttribute("data-style"))).toBe(false);
      expect(differences(expected, await computed(page, SHEET, "", custom))).toEqual([]);
    });
