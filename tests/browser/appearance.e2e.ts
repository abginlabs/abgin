// Design in real browsers: the reference button in standard and in the CSS-only glass `lite` material,
// design boundaries at any depth (COMPONENT_STANDARD.md section 4), reduced transparency, forced colors,
// material presets, prefixing, and focus. Text contrast is measured over black and white backdrops.

import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { CSS, near, open } from "./helpers.ts";

type Scheme = "light" | "dark";
const tokens = JSON.parse(readFileSync(new URL("../../packages/css/dist/tokens.json", import.meta.url), "utf8")) as {
  material: Record<string, string>;
  themes: Record<Scheme, { floors: { neutral: number; color: number; roles: Record<string, number> } }>;
};
const material = (key: string): number => Number.parseFloat(tokens.material[key] ?? "NaN");
const ROLES = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"];
const VARIANTS = ["", ...ROLES.map((r) => `btn-${r}`)];

/** Background alpha the lite material must produce (DESIGN_TOKENS.md, legibility floors). */
function expectedAlpha(variant: string, scheme: Scheme): number {
  const floors = tokens.themes[scheme].floors;
  if (!variant)
    return Math.max(
      Math.min(1, material("presets.regular.opacity") * material("material.control-thickness")),
      floors.neutral,
    );
  return Math.max(material("material.color-opacity"), floors.roles[variant.slice(4)] ?? Number.NaN);
}

interface ButtonState {
  id: string;
  backdrop: string;
  rgba: number[];
  shadow: string;
  contrast: { alpha: number; black: number; white: number };
}

function buttons(prefix = "", ids = ""): string {
  return VARIANTS.map(
    (v) =>
      `<button type="button" id="${ids}${v || "btn"}" class="${prefix}btn${v ? ` ${prefix}${v}` : ""}">Save changes</button>`,
  ).join("");
}

async function read(page: Page, selector: string): Promise<ButtonState[]> {
  return page.evaluate((selector) => {
    return [...document.querySelectorAll(selector)].map((el) => {
      const style = getComputedStyle(el);
      return {
        id: el.id,
        backdrop: style.backdropFilter,
        rgba: window.probe.rgba(style.backgroundColor),
        shadow: style.boxShadow,
        contrast: window.probe.textContrast(el),
      };
    });
  }, selector);
}

const PROPS = [
  "background-color",
  "color",
  "border-top-color",
  "border-top-width",
  "border-start-start-radius",
  "padding-inline-start",
  "padding-block-start",
  "min-block-size",
  "min-inline-size",
  "font-size",
  "font-weight",
  "line-height",
  "backdrop-filter",
  "box-shadow",
  "opacity",
  "display",
];

async function computed(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate((props) => {
    const out: Record<string, string[]> = {};
    for (const el of document.querySelectorAll("button")) {
      const style = getComputedStyle(el);
      out[`${el.closest("[data-theme]")?.getAttribute("data-theme") ?? "none"}:${el.className}`] = props.map((p) =>
        style.getPropertyValue(p),
      );
    }
    return out;
  }, PROPS);
}

const STANDARD_PAGE = `<div data-theme="light">${buttons()}<button type="button" class="btn btn-primary btn-sm">S</button><button type="button" class="btn btn-lg" disabled>L</button></div>
  <div data-theme="dark">${buttons("", "d-")}</div>`;

test("standard is the default and renders identically with and without the glass CSS", async ({ page }) => {
  await open(page, [CSS.standard], STANDARD_PAGE);
  const standardOnly = await computed(page);
  await open(page, [CSS.all], STANDARD_PAGE);
  const withGlass = await computed(page);
  await page.evaluate(() => {
    document.documentElement.setAttribute("data-design", "standard");
  });
  const explicit = await computed(page);
  expect(Object.keys(standardOnly)).toHaveLength(20);
  expect(withGlass).toEqual(standardOnly);
  expect(explicit).toEqual(standardOnly);
  for (const state of await read(page, "button")) {
    expect(state.backdrop, state.id).toBe("none");
    // The button reads the control shadow slot, which Standard leaves unset: a layer with no size (hidden under the
    // button, whatever its color) and the button's own clear shadow.
    expect(state.shadow.replace(/^\S+\([^)]*\)/, "any"), state.id).toBe(
      "any 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px",
    );
    expect(state.rgba[3], state.id).toBe(1);
  }
});

for (const scheme of ["light", "dark"] as const) {
  test(`glass lite material (${scheme}): backdrop filter, legibility floor, and measured text contrast`, async ({
    page,
  }) => {
    await open(page, [CSS.all], `<div data-theme="${scheme}" data-design="glass">${buttons()}</div>`);
    expect(
      await page.evaluate(() => matchMedia("(prefers-reduced-transparency: reduce)").matches),
      "reduced transparency must be off for this test",
    ).toBe(false);
    const states = await read(page, "button");
    expect(states).toHaveLength(VARIANTS.length);
    for (const [i, state] of states.entries()) {
      const variant = VARIANTS[i] ?? "";
      expect(state.backdrop, state.id).toMatch(/blur\(/);
      expect(
        Math.abs(state.contrast.alpha - expectedAlpha(variant, scheme)),
        `${state.id} alpha ${state.contrast.alpha}`,
      ).toBeLessThanOrEqual(0.01);
      expect(state.contrast.black, `${state.id} over black`).toBeGreaterThanOrEqual(4.5);
      expect(state.contrast.white, `${state.id} over white`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test(`standard (${scheme}): measured text contrast of every variant`, async ({ page }) => {
    await open(page, [CSS.all], `<div data-theme="${scheme}">${buttons()}</div>`);
    for (const state of await read(page, "button")) {
      expect(state.contrast.alpha, state.id).toBe(1);
      expect(state.contrast.white, state.id).toBeGreaterThanOrEqual(4.5);
    }
  });
}

/** Each case wraps a plain and a primary button; `kind` is what both must render as. */
const NESTING: { name: string; open: string; close: string; kind: "standard" | "glass" | "nested" }[] = [
  { name: "glass root", open: '<div data-design="glass">', close: "</div>", kind: "glass" },
  {
    name: "standard in glass",
    open: '<div data-design="glass"><div data-design="standard">',
    close: "</div></div>",
    kind: "standard",
  },
  {
    name: "glass in standard",
    open: '<div data-design="standard"><div data-design="glass">',
    close: "</div></div>",
    kind: "glass",
  },
  {
    name: "glass in standard in glass",
    open: '<div data-design="glass"><div data-design="standard"><div data-design="glass">',
    close: "</div></div></div>",
    kind: "glass",
  },
  {
    name: "control on a glass bar",
    open: '<div data-design="glass"><div data-surface="bar">',
    close: "</div></div>",
    kind: "nested",
  },
  {
    name: "control on a glass bar through wrappers",
    open: '<div data-design="glass"><div data-surface="bar"><div><section>',
    close: "</section></div></div></div>",
    kind: "nested",
  },
  {
    name: "redundant glass boundary inside a glass bar",
    open: '<div data-design="glass"><div data-surface="bar"><div data-design="glass">',
    close: "</div></div></div>",
    kind: "nested",
  },
  {
    name: "standard boundary inside a glass bar",
    open: '<div data-design="glass"><div data-surface="bar"><div data-design="standard">',
    close: "</div></div></div>",
    kind: "standard",
  },
  {
    name: "standard bar inside glass",
    open: '<div data-design="glass"><div data-surface="bar" data-design="standard">',
    close: "</div></div>",
    kind: "standard",
  },
  {
    name: "container role marks nothing",
    open: '<div data-design="glass"><div data-surface="container">',
    close: "</div></div>",
    kind: "glass",
  },
  { name: "bar in standard content", open: '<div data-surface="bar">', close: "</div>", kind: "standard" },
  {
    name: "control inside a glass button",
    open: '<div data-design="glass"><span class="btn">',
    close: "</span></div>",
    kind: "nested",
  },
];

for (const scheme of ["light", "dark"] as const) {
  test(`design boundaries at any depth (${scheme})`, async ({ page }) => {
    const markup = NESTING.map(
      (c, i) =>
        `${c.open}<button type="button" class="btn" id="c${i}-plain">A</button><button type="button" class="btn btn-primary" id="c${i}-primary">B</button>${c.close}`,
    ).join("");
    await open(
      page,
      [CSS.all],
      `<div data-theme="${scheme}"><button type="button" class="btn" id="ref-plain">A</button><button type="button" class="btn btn-primary" id="ref-primary">B</button>${markup}</div>`,
    );
    const states = new Map((await read(page, "button[id]")).map((s) => [s.id, s]));
    const ref = { plain: states.get("ref-plain")!, primary: states.get("ref-primary")! };
    const failures: string[] = [];
    NESTING.forEach((c, i) => {
      for (const variant of ["plain", "primary"] as const) {
        const s = states.get(`c${i}-${variant}`)!;
        const alpha = s.contrast.alpha;
        const ok =
          c.kind === "standard"
            ? s.backdrop === "none" && near(s.rgba, ref[variant].rgba)
            : c.kind === "glass"
              ? /blur\(/.test(s.backdrop) &&
                Math.abs(alpha - expectedAlpha(variant === "plain" ? "" : "btn-primary", scheme)) <= 0.01
              : s.backdrop === "none" &&
                (variant === "plain" ? alpha === 0 : Math.abs(alpha - expectedAlpha("btn-primary", scheme)) <= 0.01);
        if (!ok) failures.push(`${c.name} / ${variant}: expected ${c.kind}, backdrop=${s.backdrop} alpha=${alpha}`);
      }
    });
    expect(failures).toEqual([]);
  });
}

test("a top-layer overlay starts a new glass layer and its controls draw no second backdrop", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<div data-design="glass"><div data-surface="bar">
       <div id="overlay" data-surface="overlay" popover><button type="button" class="btn" id="inner">A</button></div>
     </div></div>`,
  );
  await page.evaluate(() => {
    (document.getElementById("overlay") as HTMLElement).showPopover();
  });
  const [inner] = await read(page, "#inner");
  expect(inner?.backdrop).toBe("none");
  expect(inner?.contrast.alpha).toBe(0);
});

test("reduced transparency is reduce-only and replaces glass with the opaque material", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<div data-theme="light"><button type="button" class="btn" id="ref">A</button><button type="button" class="btn btn-primary" id="ref-p">B</button></div>
     <div data-theme="light" data-design="glass" data-transparency="reduced">
       <button type="button" class="btn" id="reduced">A</button><button type="button" class="btn btn-primary" id="reduced-p">B</button>
       <div data-transparency="auto"><button type="button" class="btn" id="auto-in-reduced">A</button></div>
     </div>`,
  );
  const s = new Map((await read(page, "button")).map((x) => [x.id, x]));
  for (const id of ["reduced", "reduced-p", "auto-in-reduced"]) {
    expect(s.get(id)?.backdrop, id).toBe("none");
    expect(s.get(id)?.contrast.alpha, id).toBe(1);
  }
  expect(near(s.get("reduced")!.rgba, s.get("ref")!.rgba)).toBe(true);
  expect(near(s.get("reduced-p")!.rgba, s.get("ref-p")!.rgba)).toBe(true);
});

test("with less transparency an outline button in Glass gets a solid fill, and stays see-through in Standard", async ({
  page,
}) => {
  await open(
    page,
    [CSS.all],
    `<div data-theme="light" style="background: linear-gradient(90deg, #111, #eee)">
       <button type="button" class="btn btn-outline" id="standard">A</button>
       <div data-design="glass"><button type="button" class="btn btn-outline btn-primary" id="glass">B</button></div>
       <div data-design="glass" data-transparency="reduced">
         <button type="button" class="btn btn-outline" id="reduced">C</button>
         <button type="button" class="btn btn-outline btn-primary" id="reduced-p">D</button>
         <nav class="navbar"><button type="button" class="btn btn-outline" id="in-bar">E</button></nav>
       </div>
     </div>`,
  );
  const s = new Map((await read(page, "button")).map((x) => [x.id, x]));
  expect(s.get("standard")?.contrast.alpha).toBe(0);
  expect(s.get("glass")?.contrast.alpha).toBeLessThan(1);
  for (const id of ["reduced", "reduced-p"]) {
    const c = s.get(id)!.contrast;
    expect(c.alpha, id).toBe(1);
    expect(Math.min(c.black, c.white), id).toBeGreaterThanOrEqual(4.5);
  }
  // Inside a bar, the bar is the solid surface: no fill on a fill.
  expect(s.get("in-bar")?.contrast.alpha).toBe(0);
});

test("increased contrast preference replaces glass with the opaque material", async ({ page }) => {
  await page.emulateMedia({ contrast: "more" });
  await open(page, [CSS.all], `<div data-design="glass">${buttons()}</div>`);
  test.skip(
    !(await page.evaluate(() => matchMedia("(prefers-contrast: more)").matches)),
    "prefers-contrast emulation is not supported here",
  );
  for (const state of await read(page, "button")) {
    expect(state.backdrop, state.id).toBe("none");
    expect(state.contrast.alpha, state.id).toBe(1);
  }
});

test("forced colors: glass draws no material", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, [CSS.all], `<div data-design="glass">${buttons()}</div>`);
  test.skip(
    !(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)),
    "forced-colors emulation is not supported here",
  );
  for (const state of await read(page, "button")) {
    expect(state.backdrop, state.id).toBe("none");
    expect(state.shadow, state.id).toBe("none");
  }
});

test("material presets set the backdrop blur of the control role", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<div data-design="glass">${["regular", "clear", "frosted"].map((m) => `<div data-material="${m}"><button type="button" class="btn" id="${m}">A</button></div>`).join("")}</div>`,
  );
  const blur = Object.fromEntries(
    (await read(page, "button")).map((s) => [
      s.id,
      Number.parseFloat(/blur\(([\d.]+)px\)/.exec(s.backdrop)?.[1] ?? "NaN"),
    ]),
  );
  const thickness = material("material.control-thickness");
  for (const preset of ["regular", "clear", "frosted"]) {
    expect(blur[preset], preset).toBeCloseTo(
      Number.parseFloat(tokens.material[`presets.${preset}.blur`] ?? "NaN") * thickness,
      3,
    );
  }
});

test("prefixed CSS styles only prefixed classes and prefixed configuration attributes", async ({ page }) => {
  await open(
    page,
    [CSS.prefixed],
    `<div data-ab-theme="light"><button type="button" class="ab-btn ab-btn-primary" id="std">A</button></div>
     <div data-ab-theme="light" data-ab-design="glass"><button type="button" class="ab-btn ab-btn-primary" id="glass">A</button></div>
     <div data-ab-theme="light" data-design="glass"><button type="button" class="ab-btn ab-btn-primary" id="unprefixed-attr">A</button></div>
     <div data-ab-theme="light"><button type="button" class="btn btn-primary" id="unprefixed-class">A</button></div>`,
  );
  const s = new Map((await read(page, "button")).map((x) => [x.id, x]));
  expect(s.get("glass")?.backdrop).toMatch(/blur\(/);
  expect(s.get("unprefixed-attr")?.backdrop).toBe("none");
  expect(near(s.get("unprefixed-attr")!.rgba, s.get("std")!.rgba)).toBe(true);
  expect(near(s.get("unprefixed-class")!.rgba, s.get("std")!.rgba)).toBe(false);
});

for (const design of ["standard", "glass"]) {
  test(`keyboard focus shows the focus ring and halo (${design})`, async ({ page }) => {
    await open(
      page,
      [CSS.all],
      `<div data-theme="light" data-design="${design}"><button type="button" class="btn btn-primary">Save changes</button></div>`,
    );
    await page.keyboard.press("Tab");
    // The ring fades in: read it once it is all there, not halfway, which depends on the speed of the machine.
    await page.evaluate(() =>
      Promise.all(
        document
          .querySelector("button")!
          .getAnimations()
          .map((a) => a.finished),
      ),
    );
    const ring = await page.evaluate(() => {
      const el = document.querySelector("button")!;
      const style = getComputedStyle(el);
      const halo = getComputedStyle(el).getPropertyValue("--ab-focus-halo");
      return {
        focused: el.matches(":focus-visible"),
        outline: style.outlineStyle,
        width: style.outlineWidth,
        shadow: style.boxShadow,
        ratio: window.probe.ratio(window.probe.rgba(style.outlineColor), window.probe.rgba(halo)),
      };
    });
    expect(ring.focused).toBe(true);
    expect(ring.outline).toBe("solid");
    expect(ring.width).toBe("2px");
    expect(ring.shadow).not.toBe("none");
    expect(ring.ratio).toBeGreaterThanOrEqual(9);
  });
}
