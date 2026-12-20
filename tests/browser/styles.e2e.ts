// The styles of @abgin/styles (STYLES.md): what each one must show in the browser. A style may restyle components,
// unlike a pack (design-packs.e2e.ts), but in every style text stays readable on each surface in light and dark,
// surfaces turn opaque when people ask for less transparency and drop their backdrop in forced colors, focus stays
// visible, and a Standard or Glass region inside it, or anywhere else on the page, looks as it does without the
// style. What can be read from the files (the layer, the scope, the manifest, the size) is in
// packages/styles/tests/styles.spec.ts. Runs on the built package.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const styles = Object.keys(
  (
    JSON.parse(readFileSync(join(ROOT, "packages", "styles", "dist", "styles.json"), "utf8")) as {
      designs: Record<string, unknown>;
    }
  ).designs,
);

/** The slots components read (DESIGN_TOKENS.md "Surface slots"). */
const SLOTS = [
  "overlay-fill",
  "overlay-edge",
  "overlay-shadow",
  "overlay-backdrop",
  "bar-fill",
  "bar-edge",
  "bar-shadow",
  "bar-backdrop",
  "control-fill",
  "control-shadow",
  "control-shadow-pressed",
  "container-fill",
  "container-edge",
  "container-shadow",
  "well-fill",
  "well-edge",
  "well-shadow",
].map((s) => `--ab-surface-${s}`);

/** One surface of each role. */
const SURFACES = [
  { role: "overlay", html: `<div class="popover" popover="manual" id="overlay">Saved to Photos</div>` },
  { role: "bar", html: `<nav class="navbar" id="bar">Library</nav>` },
  { role: "container", html: `<div class="card" id="container"><div class="card-body">Card</div></div>` },
  {
    role: "control",
    html: `<header class="appbar"><button type="button" class="appbar-button" id="control">Done</button></header>`,
  },
  { role: "well", html: `<input class="input" id="well" value="Sara" aria-label="Name">` },
];
const APPBAR = "/packages/css/dist/components/appbar.css";
const GLASS_APPBAR = "/packages/css/dist/glass/appbar.css";
const url = (name: string): string => `/packages/styles/dist/${name}.css`;
const markup = (design: string, inner = SURFACES.map((s) => s.html).join("")): string =>
  `<div data-design="${design}" id="region">${inner}<button type="button" class="btn btn-primary" id="button">Save</button></div>`;

/** Computed fill and shadow of the bar (a navbar) inside `selector`. */
const bar = (page: Page, selector: string): Promise<string> =>
  page
    .locator(`${selector} > .navbar`)
    .evaluate((el) => `${getComputedStyle(el).backgroundColor} | ${getComputedStyle(el).boxShadow}`);

for (const name of styles) {
  test.describe(`style ${name}`, () => {
    for (const theme of ["light", "dark"])
      test(`keeps text readable on every surface, ${theme}`, async ({ page }) => {
        await open(page, [CSS.standard, APPBAR, url(name)], markup(name));
        await page.locator("html").evaluate((html, t) => {
          html.setAttribute("data-theme", t);
        }, theme);
        for (const { role } of SURFACES) {
          const contrast = await page.locator(`#${role}`).evaluate((el) => window.probe.textContrast(el));
          // Over black and over white, so whatever is behind a see-through surface, its text stays readable.
          expect(Math.min(contrast.black, contrast.white), `${role} text`).toBeGreaterThanOrEqual(4.5);
        }
      });

    test("is opaque with reduced transparency, and has no backdrop in forced colors", async ({ page }) => {
      await open(page, [CSS.standard, APPBAR, url(name)], markup(name));
      await page.locator("#region").evaluate((el) => {
        el.setAttribute("data-transparency", "reduced");
      });
      for (const { role } of SURFACES) {
        const alpha = await page.locator(`#${role}`).evaluate((el) => window.probe.textContrast(el).alpha);
        expect(alpha, `${role} fill`).toBe(1);
      }
      await page.emulateMedia({ forcedColors: "active" });
      for (const role of ["overlay", "bar"]) {
        const filter = await page.locator(`#${role}`).evaluate((el) => getComputedStyle(el).backdropFilter);
        expect(filter, `${role} backdrop`).toBe("none");
      }
    });

    test("shows where the focus is, on a text field and a button", async ({ page }) => {
      await open(page, [CSS.standard, APPBAR, url(name)], markup(name));
      for (const id of ["well", "button"]) {
        const ring = (): Promise<string> =>
          page.locator(`#${id}`).evaluate((el) => {
            const s = getComputedStyle(el);
            return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor} | ${s.boxShadow}`;
          });
        const before = await ring();
        await page.locator(`#${id}`).focus();
        const after = await ring();
        expect(after, `${id} changes when it has the focus`).not.toBe(before);
        expect(after.startsWith("none") && after.endsWith("| none"), `${id} has a ring`).toBe(false);
      }
    });

    // Known limit (STYLES.md): a region of another style inside a style inherits no slot, but the style's own colors
    // and its patches still reach the components in it, as a patch selects them by their place inside the style.
    test("gives no slot to a Standard or Glass region inside it, and leaves the rest of the page alone", async ({
      page,
    }) => {
      const nav = `<nav class="navbar">Library</nav>`;
      const page_ =
        `<div id="glass" data-design="glass">${nav}</div><div id="standard">${nav}</div>` +
        `<div data-design="${name}">${nav}<div id="in-standard" data-design="standard">${nav}</div>` +
        `<div id="in-glass" data-design="glass">${nav}</div></div>`;
      await open(page, [CSS.all, APPBAR, GLASS_APPBAR], page_);
      const without = { standard: await bar(page, "#standard"), glass: await bar(page, "#glass") };
      await open(page, [CSS.all, APPBAR, GLASS_APPBAR, url(name)], page_);
      for (const id of ["in-standard", "in-glass"]) {
        const slots = await page
          .locator(`#${id}`)
          .evaluate(
            (el, names) => names.map((n) => getComputedStyle(el).getPropertyValue(n).trim()).filter(Boolean),
            SLOTS,
          );
        expect(slots, `${id} inherits no slot`).toEqual([]);
      }
      expect(await bar(page, "#standard"), "Standard elsewhere").toBe(without.standard);
      expect(await bar(page, "#glass"), "Glass elsewhere").toBe(without.glass);
    });
  });
}
