// Design packs (D-113): the conformance test every pack passes, run here on the test packs in tests/packs/. A pack is
// one stylesheet and a JSON manifest. It sets the surface slots on [data-design="<name>"], resets them on every other
// design, selects no component, and keeps text readable on each of its surfaces in light and dark. Several packs can be
// loaded at once: each resets the slots with no specificity of its own, so it never wins over another pack's region. Glass is a pack too,
// but it sets its slots on each surface (DESIGN_TOKENS.md "Surface slots"), so its own tests cover it.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const PACKS = join(ROOT, "tests", "packs");

/** The slots components read (DESIGN_TOKENS.md "Surface slots"). A pack sets every one, if only to nothing. */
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

/** One surface of each role, and the stylesheet it needs besides the standard one. */
const SURFACES = [
  { role: "overlay", html: `<div class="popover" popover="manual" id="overlay">Saved to Photos</div>` },
  { role: "bar", html: `<nav class="navbar" id="bar">Library</nav>` },
  { role: "container", html: `<div class="card" id="container">Card</div>` },
  {
    role: "control",
    html: `<header class="appbar"><button type="button" class="btn btn-soft btn-pill" id="control">Done</button></header>`,
  },
  { role: "well", html: `<input class="input" id="well" value="Sara" aria-label="Name">` },
];
const APPBAR = "/packages/css/dist/components/appbar.css";
const GLASS_APPBAR = "/packages/css/dist/glass/appbar.css";

interface Pack {
  readonly name: string;
  readonly css: string;
  readonly url: string;
  readonly text: string;
}

const packs: Pack[] = readdirSync(PACKS).map((dir) => {
  const manifest = JSON.parse(readFileSync(join(PACKS, dir, `${dir}.json`), "utf8")) as { name: string; css: string };
  const text = readFileSync(join(PACKS, dir, manifest.css), "utf8");
  return { name: manifest.name, css: manifest.css, url: `/tests/packs/${dir}/${manifest.css}`, text };
});

const markup = (design: string, inner = SURFACES.map((s) => s.html).join("")): string =>
  `<div data-design="${design}" id="region">${inner}</div>`;

/** Computed fill of the bar (a navbar) inside `selector`. */
const barFill = (page: Page, selector: string): Promise<string> =>
  page
    .locator(`${selector} .navbar`)
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);

for (const pack of packs) {
  test.describe(`pack ${pack.name}`, () => {
    test("is one stylesheet in the design layer that selects no component", () => {
      const css = pack.text.replace(/\/\*[\s\S]*?\*\//g, "");
      expect(css.trim().startsWith("@layer abgin.design {"), "the whole pack sits in @layer abgin.design").toBe(true);
      const selectors = [...css.matchAll(/([^{};]+)\{/g)]
        .map((m) => (m[1] ?? "").trim())
        .filter((s) => !s.startsWith("@"));
      for (const selector of selectors) {
        const rest = selector
          .replaceAll(`:where([data-design]:not([data-design="${pack.name}"]))`, "")
          .replaceAll(`[data-design="${pack.name}"]`, "")
          // A pack with transparency answers the reduced transparency setting, on its region or around it.
          .replaceAll(`[data-transparency="reduced"]`, "")
          .replace(/[\s,]/g, "");
        expect(rest, `"${selector}" selects something besides the pack's own region`).toBe("");
      }
    });

    test("sets every slot on its region and resets each one on any other design", () => {
      const block = (selector: string): string => {
        const start = pack.text.indexOf(`${selector} {`);
        return start < 0 ? "" : pack.text.slice(start, pack.text.indexOf("}", start));
      };
      const own = block(`[data-design="${pack.name}"]`);
      const reset = block(`:where([data-design]:not([data-design="${pack.name}"]))`);
      for (const slot of SLOTS) {
        expect(own, `sets ${slot}`).toContain(`${slot}:`);
        // An empty value would leave the component a shadow list that starts with a comma; `initial` adds nothing.
        expect(own, `${slot} is not empty`).not.toMatch(new RegExp(`${slot}:\\s*;`));
        expect(reset, `resets ${slot}`).toContain(`${slot}: initial;`);
      }
    });

    for (const theme of ["light", "dark"])
      test(`keeps text readable on every surface, ${theme}`, async ({ page }) => {
        await open(page, [CSS.standard, APPBAR, pack.url], markup(pack.name));
        await page.locator("html").evaluate((html, t) => {
          html.setAttribute("data-theme", t);
        }, theme);
        // Fields fade their colors to a new theme: read them once they are there.
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState === "finished"));
        for (const { role } of SURFACES) {
          const contrast = await page.locator(`#${role}`).evaluate((el) => window.probe.textContrast(el));
          expect(Math.min(contrast.black, contrast.white), `${role} text`).toBeGreaterThanOrEqual(4.5);
        }
      });

    test("keeps the focus halo of a text field", async ({ page }) => {
      await open(page, [CSS.standard, pack.url], markup(pack.name));
      await page.locator("#well").focus();
      const shadow = await page.locator("#well").evaluate((el) => getComputedStyle(el).boxShadow);
      expect(shadow, "halo and the well's own shadow").not.toBe("none");
    });

    test("is opaque with reduced transparency, and has no backdrop in forced colors", async ({ page }) => {
      await open(page, [CSS.standard, APPBAR, pack.url], markup(pack.name));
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

    test("leaves a Standard or Glass region inside it alone", async ({ page }) => {
      const nav = `<nav class="navbar">Library</nav>`;
      await open(
        page,
        [CSS.all, pack.url],
        `<div id="glass" data-design="glass">${nav}</div><div id="standard">${nav}</div>` +
          markup(
            pack.name,
            `${nav}<div id="in-standard" data-design="standard">${nav}</div><div id="in-glass" data-design="glass">${nav}</div>`,
          ),
      );
      for (const id of ["in-standard", "in-glass"]) {
        const slots = await page
          .locator(`#${id}`)
          .evaluate(
            (el, names) => names.map((n) => getComputedStyle(el).getPropertyValue(n).trim()).filter(Boolean),
            SLOTS,
          );
        expect(slots, `${id} inherits no slot`).toEqual([]);
      }
      expect(await barFill(page, "#in-standard")).toBe(await barFill(page, "#standard"));
      expect(await barFill(page, "#in-glass")).toBe(await barFill(page, "#glass"));
    });

    test("paints its surfaces the same with Glass loaded, on its own and inside a Glass page", async ({ page }) => {
      const looks = (): Promise<string[]> =>
        page.evaluate(
          (ids) =>
            ids.map((id) => {
              const s = getComputedStyle(document.getElementById(id)!);
              // Colors as sRGB bytes: Glass may mix a color in another space and get the same one.
              const rgb = (c: string): string => window.probe.rgba(c).join(" ");
              return `${id}: ${rgb(s.backgroundColor)} | ${rgb(s.borderBlockStartColor)} | ${s.boxShadow}`;
            }),
          SURFACES.map((s) => s.role),
        );
      await open(page, [CSS.standard, APPBAR, pack.url], markup(pack.name));
      const own = await looks();
      await open(
        page,
        [CSS.all, APPBAR, GLASS_APPBAR, pack.url],
        `<div data-design="glass">${markup(pack.name)}</div>`,
      );
      expect(await looks(), "inside Glass").toEqual(own);
      await page.locator("body > div").evaluate((el) => {
        el.removeAttribute("data-design");
      });
      expect(await looks(), "with Glass loaded").toEqual(own);
    });
  });
}

test("packs side by side each keep their own region", async ({ page }) => {
  const regions = packs.map((p) => markup(p.name, `<nav class="navbar">${p.name}</nav>`).replace(' id="region"', ""));
  await open(page, [CSS.standard, ...packs.map((p) => p.url)], regions.join(""));
  for (const pack of packs) {
    const fill = await page
      .locator(`[data-design="${pack.name}"]`)
      .evaluate((el) => getComputedStyle(el).getPropertyValue("--ab-surface-bar-fill").trim());
    expect(fill, `${pack.name} keeps its bar fill`).not.toBe("");
  }
});

test("there is a test pack", () => {
  expect(packs.map((p) => p.name)).toContain("legible");
});
