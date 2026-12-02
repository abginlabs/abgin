// Visual regression of the components (Phases 10 and 11): the sheets of component-sheets.ts in Standard Light and Dark and
// Glass Light and Dark (CSS material), and both directions. The reference pictures are in components-visual.e2e.ts-snapshots.
//
// Text rendering belongs to the operating system, so the pictures are compared where they were made: Windows, with the
// installed Chrome and Playwright's Firefox. Other systems and Edge (the same engine as Chrome) skip these tests and say so.
// Update after a reviewed change: pnpm exec playwright test components-visual --update-snapshots

import { expect, test } from "@playwright/test";
import { sheet, SHEETS } from "./component-sheets.ts";
import { CSS, open } from "./helpers.ts";

const CONFIGURATIONS = [
  ["standard", "light", "ltr"],
  ["standard", "dark", "ltr"],
  ["glass", "light", "ltr"],
  ["glass", "dark", "ltr"],
  ["standard", "light", "rtl"],
  ["glass", "dark", "rtl"],
] as const;

test.use({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 });

for (const name of Object.keys(SHEETS))
  for (const [appearance, theme, dir] of CONFIGURATIONS) {
    // Right-to-left pictures of the sheets in which direction decides most.
    if (dir === "rtl" && !["actions", "forms", "navigation", "overlays"].includes(name)) continue;
    test(`${name}: ${appearance}, ${theme}, ${dir}`, async ({ page }, info) => {
      test.skip(
        process.platform !== "win32" || Boolean(process.env["CI"]),
        "reference pictures exist for Windows with the installed browsers",
      );
      test.skip(info.project.name === "msedge", "the engine of Chrome, which is compared");
      await open(
        page,
        [CSS.all],
        sheet(name, `data-theme="${theme}" data-appearance="${appearance}" dir="${dir}"`, true),
      );
      await page.evaluate(async () => {
        const mixed = document.querySelectorAll<HTMLInputElement>(".checkbox")[2];
        if (mixed) mixed.indeterminate = true;
        await Promise.all([...document.images].map((img) => img.decode()));
      });
      await expect(page.locator(".sheet")).toHaveScreenshot(`${name}-${appearance}-${theme}-${dir}.png`, {
        // Absolute, not a share of the sheet: one small mark (a radio button's, about 150 pixels) must never pass.
        maxDiffPixels: 30,
        threshold: 0.15,
      });
    });
  }
