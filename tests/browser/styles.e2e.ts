// The styles of @abgin/styles (STYLES.md): what each one must show in the browser. A style may restyle components,
// unlike a pack (design-packs.e2e.ts), but in every style text stays readable on each surface in light and dark,
// surfaces turn opaque when people ask for less transparency and drop their backdrop in forced colors, focus stays
// visible, and a Standard or Glass region inside it, or anywhere else on the page, looks as it does without the
// style. What can be read from the files (the layer, the scope, the manifest, the size) is in
// packages/styles/tests/styles.spec.ts. Runs on the built package.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createTheme, themeCss, type TokenData } from "../../packages/css/src/theme.ts";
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

/** One of the common components, and the optional ones the styles change most. */
const KIT =
  `<button type="button" class="btn btn-primary">Save</button><button type="button" class="btn">Cancel</button>` +
  `<button type="button" class="btn btn-soft btn-warning">Later</button>` +
  `<input class="input" value="Sara" aria-label="Name"><input type="checkbox" class="toggle" checked aria-label="On">` +
  `<input type="range" class="range range-primary" aria-label="Volume"><span class="badge badge-success">New</span>` +
  `<div class="card"><div class="card-body"><p class="text-muted">Card</p></div></div>` +
  `<fieldset class="segmented"><legend class="visually-hidden">View</legend>` +
  `<label class="segmented-item"><input type="radio" name="v" checked>Grid</label>` +
  `<label class="segmented-item"><input type="radio" name="v">List</label></fieldset>` +
  `<button type="button" class="tile tile-primary">Music</button><span class="chip">Tag</span>`;
const EXTRA = ["segmented", "tile", "chip"].map((c) => `/packages/css/dist/components/${c}.css`);
/** What can be seen of each element in #look, and how it moves: everything a style may change. */
const PROPERTIES = [
  "color",
  "background-color",
  "background-image",
  "border-top-color",
  "border-top-width",
  "border-top-left-radius",
  "box-shadow",
  "text-shadow",
  "font-family",
  "font-weight",
  "transform",
  "transition-duration",
  "transition-timing-function",
  "filter",
];
async function looks(page: Page, css: readonly string[], html: string, theme = ""): Promise<string[]> {
  await open(page, css);
  // The theme first, then the components, so none of them is still fading to its colors.
  if (theme) await page.addStyleTag({ content: theme });
  await page.evaluate((text) => {
    document.body.innerHTML = text;
  }, html);
  return page.locator("#look").evaluate((look, names) => {
    const all = [look, ...look.querySelectorAll("*")];
    return all.flatMap((el) =>
      [null, "::before", "::after"].map((pseudo) => {
        const s = getComputedStyle(el, pseudo);
        return `${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""}${pseudo ?? ""} ${names.map((n) => s.getPropertyValue(n)).join(" | ")}`;
      }),
    );
  }, PROPERTIES);
}

/** A theme of someone's own, made with @abgin/css/theme: it changes every color, the shadows and the corners. */
const OWN = createTheme(
  { primary: "#c2410c", secondary: "#0f766e", accent: "#be185d", grays: "warm", roundness: 1.5 },
  JSON.parse(readFileSync(join(ROOT, "packages", "css", "dist", "tokens.json"), "utf8")) as TokenData,
);
/** Where that theme applies: in place of the built-in themes, by name, or by the system; and a built-in one inside. */
const THEMED = [
  { title: "in place of the light theme", css: themeCss(OWN), attribute: `data-theme="light"` },
  { title: "in place of the dark theme", css: themeCss(OWN), attribute: `data-theme="dark"` },
  { title: "in the system's dark mode", css: themeCss(OWN), attribute: `data-theme="auto"`, system: "dark" as const },
  { title: "by name", css: themeCss(OWN, { name: "ocean" }), attribute: `data-theme="ocean"` },
  { title: "by name, dark", css: themeCss(OWN, { name: "ocean" }), attribute: `data-theme="ocean-dark"` },
  {
    title: "by name, with the built-in dark theme inside",
    css: themeCss(OWN, { name: "ocean" }),
    around: `data-theme="ocean"`,
    attribute: `data-theme="dark"`,
  },
];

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

    for (const theme of ["light", "dark"])
      test(`a Standard region inside it looks and moves as it does on its own, ${theme}`, async ({ page }) => {
        const alone = await looks(
          page,
          [CSS.all, ...EXTRA],
          `<div data-theme="${theme}"><div data-design="standard" id="look">${KIT}</div></div>`,
        );
        const inside = await looks(
          page,
          [CSS.all, ...EXTRA, url(name)],
          `<div data-theme="${theme}"><div data-design="${name}"><div data-design="standard" id="look">${KIT}</div></div></div>`,
        );
        expect(inside).toEqual(alone);
      });

    // The theme and the style sit on one element here, as on <html>: the style's colors take the place of the theme's
    // there, and the region inside must still find the theme's.
    for (const { title, css, around = "", attribute, system } of THEMED)
      test(`a Standard region inside it keeps a theme of your own, ${title}`, async ({ page }) => {
        if (system) await page.emulateMedia({ colorScheme: system });
        const inner = `<div data-design="standard" id="look">${KIT}</div>`;
        const wrap = (design: string): string => `<div ${around}><div ${attribute}${design}>${inner}</div></div>`;
        const alone = await looks(page, [CSS.all, ...EXTRA], wrap(""), css);
        const inside = await looks(page, [CSS.all, ...EXTRA, url(name)], wrap(` data-design="${name}"`), css);
        expect(inside).toEqual(alone);
        // The theme does change what is compared.
        if (!around) expect(alone).not.toEqual(await looks(page, [CSS.all, ...EXTRA], wrap("")));
      });
  });
}

// The engines find what they move by the class prefix the CSS declares (--ab-prefix), as the components' behaviors do:
// with the prefixed CSS (the Tailwind plugin's prefix, or the prefix transform), a count still jiggles and a piece
// pressed from the keyboard still wobbles.
for (const prefix of ["", "ab-"])
  test(`the Jelly engine moves its pieces${prefix ? ", with a class prefix" : ""}`, async ({ page }) => {
    await open(
      page,
      prefix ? [CSS.prefixed, "/tests/browser/.generated/jelly.ab.css"] : [CSS.all, url("jelly")],
      `<div data-${prefix}design="jelly" id="region">
        <span class="${prefix}badge" id="badge">1</span><button class="${prefix}btn" id="press">Go</button>
      </div>`,
    );
    const moved = await page.evaluate(async () => {
      const { start } = await import("@abgin/styles/jelly/engine");
      const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
      start(byId("region"));
      byId("badge").textContent = "2";
      await new Promise((resolve) => setTimeout(resolve, 50));
      // A click with no pointer behind it comes from the keyboard.
      byId("press").click();
      const ids = (id: string): string[] =>
        byId(id)
          .getAnimations()
          .map((a) => a.id);
      return { badge: ids("badge"), press: ids("press") };
    });
    expect(moved).toEqual({ badge: ["jl-count"], press: ["jl-wobble"] });
  });
