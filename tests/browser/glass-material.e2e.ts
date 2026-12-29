// Phase 05 material and adaptivity (D-75) in real browsers: the presets `regular`, `clear`, `frosted`, and a
// custom preset defined in CSS; the override hierarchy (defaults, theme, preset, subtree, component); standard
// ignoring material; themes; measured label contrast of the CSS material (screenshots) and of the GPU material
// (layer pixels) for every preset, theme, and semantic color; backdrop adaptation of tint, dimming, edge lighting,
// and scattering; smoothing for continuous sources; material changes without uploads; direction; preferences;
// safeguards a custom material cannot disable; the object-fit crop edge case of scattering; and the CSS fallback.

import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";
import { CSS, open } from "./helpers.ts";

type Scheme = "light" | "dark";
const tokens = JSON.parse(readFileSync(new URL("../../packages/css/dist/tokens.json", import.meta.url), "utf8")) as {
  material: Record<string, string>;
  themes: Record<Scheme, { floors: { neutral: number; color: number; roles: Record<string, number> } }>;
};
const value = (key: string): number => Number.parseFloat(tokens.material[key] ?? "NaN");

const BUILT_IN = ["regular", "clear", "frosted"] as const;
const PRESETS = [...BUILT_IN, "brand"] as const;
/** A custom preset defined by the application; tokens it does not set keep the surrounding values. */
const BRAND = `[data-material="brand"] { --ab-material-opacity: 0.35; --ab-material-blur: 8px; --ab-material-saturation: 1.5; --ab-material-dim: 0.15; --ab-optics-blur: 4px; --ab-optics-specular: 0.9; }`;
const BRAND_VALUES: Record<string, number> = {
  opacity: 0.35,
  blur: 8,
  saturation: 1.5,
  brightness: value("presets.regular.brightness"),
  dim: 0.15,
  "optics.blur": 4,
  "optics.specular": 0.9,
  "optics.rim-light": value("presets.regular.optics.rim-light"),
};
const preset = (name: string, key: string): number =>
  name === "brand" ? (BRAND_VALUES[key] ?? Number.NaN) : value(`presets.${name}.${key}`);
const THICKNESS = value("material.control-thickness");
/**
 * Pure glass (D-132): a neutral surface in `clear` has no fill floor. Its words keep 4.5:1 through a soft shade behind
 * the letters, which a face without words cannot show: tests/browser/clear-letters.e2e.ts measures real letters.
 */
const PURE: ReadonlySet<string> = new Set(["clear"]);
/** Pure glass has no dimming of its own; the adaptation test gives it this one. */
const DIM = 0.35;
/** The fill alpha of a neutral control of a preset. */
const neutralAlpha = (p: string, floor: number): number =>
  PURE.has(p)
    ? Math.min(1, preset(p, "opacity") * THICKNESS)
    : Math.max(Math.min(1, preset(p, "opacity") * THICKNESS), floor);
const VARIANTS = ["", "btn-primary", "btn-warning"] as const;

// These tests load the GPU and read many pixels: they run in file order in one worker per browser, so at most one of
// them shares the GPU with the rest of the suite per browser (the machine has one GPU for every parallel browser).
test.describe.configure({ mode: "default" });

function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

/** Waits for the transitions a configuration change starts (button colors) to finish. */
async function transitionsDone(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await Promise.all(document.getAnimations().map((a) => a.finished));
  });
}

/** Computed CSS material of every button: backdrop filter terms, fill alpha, contrast over black and white. */
async function cssMaterial(page: Page) {
  return page.evaluate(async () => {
    const { readOptics } = await import("glass-internal/optics");
    return [...document.querySelectorAll<HTMLElement>("button")].map((el) => {
      const style = getComputedStyle(el);
      const filter = /blur\(([\d.]+)px\) saturate\(([\d.]+)\) brightness\(([\d.]+)\)/.exec(style.backdropFilter);
      const o = readOptics(style);
      return {
        id: el.id,
        backdrop: style.backdropFilter,
        blur: Number(filter?.[1] ?? Number.NaN),
        saturate: Number(filter?.[2] ?? Number.NaN),
        brightness: Number(filter?.[3] ?? Number.NaN),
        shadow: style.boxShadow,
        contrast: window.probe.textContrast(el),
        optics: { blur: o.blur, specular: o.specular, rimLight: o.rimLight, dim: o.dim, minContrast: o.minContrast },
      };
    });
  });
}

test("presets: regular, clear, frosted, and a custom preset set the CSS material and the optical tokens in both themes", async ({
  page,
}) => {
  const group = (scheme: Scheme) =>
    `<div data-theme="${scheme}" data-style="glass">${PRESETS.map((p) =>
      VARIANTS.map(
        (v) =>
          `<button type="button" class="btn${v ? ` ${v}` : ""}" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${scheme}-${p}-${v || "neutral"}">Save</button>`,
      ).join(""),
    ).join("")}
      <div data-material="clear"><button type="button" class="btn" id="${scheme}-undefined-in-clear" data-material="undefined-name">Save</button></div></div>`;
  await open(page, [CSS.all], `<style>${BRAND}</style>${group("light")}${group("dark")}`);
  const states = new Map((await cssMaterial(page)).map((s) => [s.id, s]));
  expect(states.size).toBe(2 * (PRESETS.length * VARIANTS.length + 1));
  for (const scheme of ["light", "dark"] as const) {
    const floors = tokens.themes[scheme].floors;
    for (const p of PRESETS) {
      for (const v of VARIANTS) {
        const id = `${scheme}-${p}-${v || "neutral"}`;
        const s = states.get(id)!;
        expect(s.blur, id).toBeCloseTo(preset(p, "blur") * THICKNESS, 3);
        expect(s.saturate, id).toBeCloseTo(preset(p, "saturation"), 3);
        // The dimming layer: brightness(brightness x (1 - dim)).
        expect(s.brightness, id).toBeCloseTo(preset(p, "brightness") * (1 - preset(p, "dim")), 3);
        const alpha = v
          ? Math.max(value("material.color-opacity"), floors.roles[v.slice(4)] ?? Number.NaN)
          : neutralAlpha(p, floors.neutral);
        expect(Math.abs(s.contrast.alpha - alpha), `${id} alpha ${s.contrast.alpha}`).toBeLessThanOrEqual(0.01);
        if (v || !PURE.has(p)) {
          expect(s.contrast.black, `${id} over black`).toBeGreaterThanOrEqual(4.5);
          expect(s.contrast.white, `${id} over white`).toBeGreaterThanOrEqual(4.5);
        }
        // The GPU tiers read the preset's optical tokens from the same element.
        expect(s.optics.blur, id).toBeCloseTo(preset(p, "optics.blur"), 3);
        expect(s.optics.specular, id).toBeCloseTo(preset(p, "optics.specular"), 3);
        expect(s.optics.rimLight, id).toBeCloseTo(preset(p, "optics.rim-light"), 3);
        expect(s.optics.dim, id).toBeCloseTo(preset(p, "dim"), 3);
        expect(s.optics.minContrast, id).toBe(4.5);
      }
    }
    // An undefined name behaves like the surrounding material.
    const undefinedName = states.get(`${scheme}-undefined-in-clear`)!;
    const clear = states.get(`${scheme}-clear-neutral`)!;
    expect({ ...undefinedName, id: "" }).toEqual({ ...clear, id: "" });
  }
});

test("override hierarchy: defaults, theme, global preset, subtree, and component overrides by attribute and by token", async ({
  page,
}) => {
  await open(
    page,
    [CSS.all],
    `<div data-theme="light" data-style="glass">
       <button type="button" class="btn" id="default">A</button>
       <div data-theme="dark"><button type="button" class="btn" id="theme">A</button></div>
       <div data-material="frosted" id="global">
         <button type="button" class="btn" id="preset">A</button>
         <section data-material="clear">
           <button type="button" class="btn" id="subtree">A</button>
           <button type="button" class="btn" id="component-attr" data-material="regular">A</button>
           <button type="button" class="btn" id="component-token" style="--ab-material-opacity: 0.95; --ab-material-blur: 30px; --ab-optics-specular: 0">A</button>
         </section>
         <section style="--ab-material-blur: 4px; --ab-material-dim: 0.5"><button type="button" class="btn" id="subtree-token">A</button></section>
       </div>
     </div>`,
  );
  const s = new Map((await cssMaterial(page)).map((x) => [x.id, x]));
  const blur = (p: string) => preset(p, "blur") * THICKNESS;
  const alpha = (opacity: number, scheme: Scheme = "light") =>
    Math.max(Math.min(1, opacity * THICKNESS), tokens.themes[scheme].floors.neutral);
  // Framework default: regular.
  expect(s.get("default")?.blur).toBeCloseTo(blur("regular"), 3);
  expect(s.get("default")?.contrast.alpha).toBeCloseTo(alpha(preset("regular", "opacity")), 2);
  // Theme: the floors and tint change, the preset does not.
  expect(s.get("theme")?.blur).toBeCloseTo(blur("regular"), 3);
  expect(s.get("theme")?.contrast.alpha).toBeCloseTo(alpha(preset("regular", "opacity"), "dark"), 2);
  // Preset on an ancestor, a nested subtree preset, and a component preset: the nearest wins.
  expect(s.get("preset")?.blur).toBeCloseTo(blur("frosted"), 3);
  expect(s.get("preset")?.contrast.alpha).toBeCloseTo(alpha(preset("frosted", "opacity")), 2);
  expect(s.get("subtree")?.blur).toBeCloseTo(blur("clear"), 3);
  expect(s.get("subtree")?.brightness).toBeCloseTo(preset("clear", "brightness") * (1 - preset("clear", "dim")), 3);
  expect(s.get("component-attr")?.blur).toBeCloseTo(blur("regular"), 3);
  expect(s.get("component-attr")?.optics.specular).toBeCloseTo(preset("regular", "optics.specular"), 3);
  // Token overrides on the component itself reach its own fill, filter, and optics (surfaces redeclare the
  // derived tokens, D-75); the other tokens keep the subtree's preset.
  expect(s.get("component-token")?.contrast.alpha).toBeCloseTo(alpha(0.95), 2);
  expect(s.get("component-token")?.blur).toBeCloseTo(30 * THICKNESS, 3);
  expect(s.get("component-token")?.optics.specular).toBe(0);
  expect(s.get("component-token")?.saturate).toBeCloseTo(preset("clear", "saturation"), 3);
  // Token overrides on a subtree.
  expect(s.get("subtree-token")?.blur).toBeCloseTo(4 * THICKNESS, 3);
  expect(s.get("subtree-token")?.brightness).toBeCloseTo(0.5, 3);
  expect(s.get("subtree-token")?.saturate).toBeCloseTo(preset("frosted", "saturation"), 3);
  for (const [id, x] of s) {
    // A neutral face in pure glass: its letters are measured in clear-letters.e2e.ts.
    if (id === "subtree") continue;
    expect(x.contrast.black, id).toBeGreaterThanOrEqual(4.5);
    expect(x.contrast.white, id).toBeGreaterThanOrEqual(4.5);
  }
  // Global configuration through @abgin/core writes the root attribute.
  const global = await page.evaluate(async () => {
    const { configure } = await import("@abgin/core");
    configure({ material: "clear" });
    const value = getComputedStyle(document.getElementById("default")!).backdropFilter;
    configure({ material: null });
    return { value, attribute: document.documentElement.getAttribute("data-material") };
  });
  expect(global.value).toContain(`blur(${String(Math.round(blur("clear") * 1000) / 1000)}px)`);
  expect(global.attribute).toBeNull();
});

test("standard ignores every material setting; glass uses the same markup", async ({ page }) => {
  const markup = (design: string) =>
    `<div data-theme="light" data-style="${design}">
       <button type="button" class="btn" id="plain">A</button>
       ${PRESETS.map((p) => `<button type="button" class="btn" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${p}">A</button>`).join("")}
       <button type="button" class="btn" id="tokens" style="--ab-material-opacity: 0.1; --ab-material-blur: 40px; --ab-material-dim: 0.9">A</button>
     </div>`;
  const props = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("button")].map((el) => {
        const style = getComputedStyle(el);
        return {
          id: el.id,
          className: el.className,
          values: ["background-color", "color", "backdrop-filter", "box-shadow", "border-top-color"].map((p) =>
            style.getPropertyValue(p),
          ),
        };
      }),
    );
  await open(page, [CSS.all], `<style>${BRAND}</style>${markup("standard")}`);
  const standard = await props();
  const reference = standard[0]!.values;
  for (const s of standard) expect(s.values, s.id).toEqual(reference);
  expect(reference[2]).toBe("none");
  await open(page, [CSS.all], `<style>${BRAND}</style>${markup("glass")}`);
  const glass = await props();
  expect(glass.map((s) => [s.id, s.className])).toEqual(standard.map((s) => [s.id, s.className]));
  for (const s of glass) expect(s.values[2], s.id).toMatch(/blur\(/);
  expect(new Set(glass.map((s) => s.values[2])).size).toBeGreaterThanOrEqual(4);
});

test("themes: auto follows the color scheme for every preset", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<style>${BRAND}</style><div data-theme="auto" data-style="glass">${PRESETS.map((p) => `<button type="button" class="btn" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${p}">Save</button><button type="button" class="btn btn-primary" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${p}-primary">Save</button>`).join("")}</div>`,
  );
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await transitionsDone(page);
    const s = new Map((await cssMaterial(page)).map((x) => [x.id, x]));
    const floors = tokens.themes[scheme].floors;
    for (const p of PRESETS) {
      const neutral = s.get(p)!;
      const primary = s.get(`${p}-primary`)!;
      expect(neutral.contrast.alpha, `${scheme} ${p}`).toBeCloseTo(neutralAlpha(p, floors.neutral), 2);
      expect(primary.contrast.alpha, `${scheme} ${p}`).toBeCloseTo(
        Math.max(value("material.color-opacity"), floors.roles["primary"] ?? Number.NaN),
        2,
      );
      for (const x of PURE.has(p) ? [primary] : [neutral, primary]) {
        expect(x.contrast.black, `${scheme} ${x.id}`).toBeGreaterThanOrEqual(4.5);
        expect(x.contrast.white, `${scheme} ${x.id}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});

/** Backdrops a glass button's label must read over: plain white and black, fine stripes, and a bright picture. */
const BACKDROPS: Record<string, string> = {
  white: "#fff",
  black: "#000",
  stripes: "repeating-linear-gradient(90deg, #000 0 3px, #fff 3px 6px)",
  bright: "linear-gradient(135deg, rgb(255, 230, 120), rgb(120, 220, 255), rgb(255, 160, 200))",
};

/**
 * Puts each backdrop behind every `.backdrop` inside `#shot`, takes a picture, and reads the contrast of each
 * button's label color with every pixel inside it. `probe` names a frosted button whose stripes show whether the
 * picture holds the backdrop filter at all.
 */
async function labelContrast(page: Page, probe: string) {
  const results: Record<string, { min: number; samples: number; below: number }> = {};
  let capture: { stripes: number; underFrosted: number } | null = null;
  for (const [name, background] of Object.entries(BACKDROPS)) {
    await page.evaluate((background) => {
      for (const el of document.querySelectorAll<HTMLElement>(".backdrop")) el.style.background = background;
    }, background);
    const png = (await page.locator("#shot").screenshot({ animations: "disabled" })).toString("base64");
    const measured = await page.evaluate(
      async ({ png, name, probe }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
        const context = canvas.getContext("2d", { willReadFrequently: true })!;
        context.drawImage(img, 0, 0);
        const data = context.getImageData(0, 0, img.width, img.height).data;
        const origin = document.getElementById("shot")!.getBoundingClientRect();
        const scale = img.width / origin.width;
        const lum = (k: number) => window.probe.luminance([data[k]!, data[k + 1]!, data[k + 2]!]);
        const out: Record<string, { min: number; samples: number; below: number }> = {};
        const deviation = (values: number[]) => {
          const mean = values.reduce((a, v) => a + v, 0) / values.length;
          return Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
        };
        let underFrosted = Number.NaN;
        for (const el of document.querySelectorAll<HTMLElement>("button")) {
          const r = el.getBoundingClientRect();
          const label = window.probe.rgba(getComputedStyle(el).color);
          const lumLabel = window.probe.luminance(label);
          // Inset past the radius and the edge highlight; labels never sit there.
          const inset = 8;
          let min = Infinity;
          let samples = 0;
          let below = 0;
          const values: number[] = [];
          for (
            let y = Math.ceil((r.top - origin.top + inset) * scale);
            y < (r.bottom - origin.top - inset) * scale;
            y++
          ) {
            for (
              let x = Math.ceil((r.left - origin.left + inset) * scale);
              x < (r.right - origin.left - inset) * scale;
              x++
            ) {
              const k = (y * img.width + x) * 4;
              const l = lum(k);
              values.push(l);
              const c = (Math.max(l, lumLabel) + 0.05) / (Math.min(l, lumLabel) + 0.05);
              min = Math.min(min, c);
              samples++;
              if (c < 4.5) below++;
            }
          }
          out[`${name}/${el.id}`] = { min: Math.round(min * 100) / 100, samples, below };
          if (el.id === probe) underFrosted = deviation(values);
        }
        // The backdrop itself, between the two groups: raw stripes for comparison.
        const raw: number[] = [];
        const first = document.querySelector<HTMLElement>(".backdrop")!.getBoundingClientRect();
        for (
          let x = Math.ceil((first.left - origin.left + 2) * scale);
          x < (first.left - origin.left + 11) * scale;
          x++
        )
          raw.push(lum((Math.round((first.top - origin.top + 40) * scale) * img.width + x) * 4));
        return { out, underFrosted, stripes: deviation(raw) };
      },
      { png, name, probe },
    );
    Object.assign(results, measured.out);
    if (name === "stripes") capture = { stripes: measured.stripes, underFrosted: measured.underFrosted };
  }
  return { results, capture };
}

test("CSS material: rendered label contrast of every preset, theme, and semantic color over white, black, stripes, and a bright gradient", async ({
  page,
}) => {
  // Buttons without text: the label color is the computed `color`, and every interior pixel is material.
  await open(
    page,
    [CSS.all],
    `<style>${BRAND}</style><div id="shot" style="display: flex; gap: 8px; padding: 8px; width: fit-content">${(
      ["light", "dark"] as const
    )
      .map(
        (scheme) =>
          `<div class="backdrop" data-theme="${scheme}" data-style="glass" style="padding: 12px; display: grid; grid-template-columns: repeat(3, 120px); gap: 12px">${PRESETS.map(
            (p) =>
              VARIANTS.map(
                (v) =>
                  `<button type="button" class="btn${v ? ` ${v}` : ""}" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${scheme}-${p}-${v || "neutral"}" style="width: 120px; height: 48px" aria-label="Save"></button>`,
              ).join(""),
          ).join("")}</div>`,
      )
      .join("")}</div>`,
  );
  const { results, capture } = await labelContrast(page, "light-frosted-neutral");
  test.info().annotations.push({ type: "css-material-contrast", description: JSON.stringify({ capture, results }) });
  // The measurement needs screenshots that include the backdrop-filter output. Firefox headless element
  // screenshots do not (the stripes under a frosted button stay unblurred), so there the result is Not run.
  test.skip(
    capture === null || capture.underFrosted > 0.25 * capture.stripes,
    `screenshots omit backdrop-filter here (stripes ${capture?.stripes.toFixed(3)}, under frosted ${capture?.underFrosted.toFixed(3)})`,
  );
  expect(Object.keys(results)).toHaveLength(4 * 2 * PRESETS.length * VARIANTS.length);
  for (const [id, r] of Object.entries(results)) {
    expect(r.samples, id).toBeGreaterThan(1000);
    // A neutral face in pure glass: its letters are measured in clear-letters.e2e.ts.
    if (/-clear-neutral$/.test(id)) continue;
    expect(r.below, `${id} min ${r.min}`).toBe(0);
  }
});

test("glass tint (D-134): a tinted part keeps the words of an overlay at the text target and a button's label at 4.5:1, over black and white, in both themes", async ({
  page,
}) => {
  // The names of the theme, and a loud color of an app's own at full strength.
  const TINTS = ["", "primary", "secondary", "accent", "info", "success", "warning", "error", "neutral", "own"];
  const OWN = 'style="--ab-glass-tint-color: oklch(70% 0.3 145); --ab-glass-tint-strength: 100%"';
  await open(
    page,
    [CSS.all],
    (["light", "dark"] as const)
      .map(
        (scheme) =>
          `<div data-theme="${scheme}" data-style="glass">${TINTS.map(
            (tint) =>
              `<section${tint === "own" ? ` data-glass-tint ${OWN}` : tint ? ` data-glass-tint="${tint}"` : ""}><article class="card" data-surface="overlay" id="${scheme}-${tint || "none"}"><p>Words</p></article><button type="button" class="btn" id="${scheme}-${tint || "none"}-button">Save</button></section>`,
          ).join("")}</div>`,
      )
      .join(""),
  );
  const results = await page.evaluate(() => {
    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!probe) throw new Error("no 2d canvas");
    const rgba = (color: string): number[] => {
      probe.clearRect(0, 0, 1, 1);
      probe.fillStyle = "oklch(0% 0 0 / 0)";
      probe.fillStyle = color;
      probe.fillRect(0, 0, 1, 1);
      return [...probe.getImageData(0, 0, 1, 1).data].map((v) => v / 255);
    };
    const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const lum = (c: number[]): number =>
      0.2126 * linear(c[0] ?? 0) + 0.7152 * linear(c[1] ?? 0) + 0.0722 * linear(c[2] ?? 0);
    const over = (top: number[], under: number[]): number[] =>
      [0, 1, 2].map((i) => (top[i] ?? 0) * (top[3] ?? 0) + (under[i] ?? 0) * (1 - (top[3] ?? 0)));
    const ratio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    return [...document.querySelectorAll<HTMLElement>(".card, .btn")].map((card) => {
      const fill = rgba(getComputedStyle(card).backgroundColor);
      const ink = rgba(getComputedStyle(card.querySelector("p") ?? card).color);
      const worst = Math.min(
        ...[
          [0, 0, 0],
          [1, 1, 1],
        ].map((under) => ratio(lum(over(fill, under)), lum(over(ink, over(fill, under))))),
      );
      return { id: card.id, worst, tint: getComputedStyle(card).getPropertyValue("--ab-material-tint") };
    });
  });
  expect(results).toHaveLength(2 * 2 * TINTS.length);
  // A pane for running text keeps the text target; a button keeps 4.5:1 for its label.
  const target = value("material.text-contrast");
  for (const r of results) expect(r.worst, r.id).toBeGreaterThanOrEqual(r.id.endsWith("-button") ? 4.5 : target);
  // The tint reaches the surface: a named color gives another tint than the page's own.
  for (const scheme of ["light", "dark"])
    expect(results.find((r) => r.id === `${scheme}-primary`)?.tint).not.toBe(
      results.find((r) => r.id === `${scheme}-none`)?.tint,
    );
});

test("glass tint auto (D-134): the color of the part, or the main color of its picture, in oklch", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<div data-style="glass"><section id="wall" data-glass-tint="auto" style="background-color: oklch(62.8% 0.258 29.2)"></section><section id="photo" data-glass-tint="auto"><img alt="" width="8" height="8"></section></div>`,
  );
  const colors = await page.evaluate(async () => {
    // A picture that is two thirds green and one third blue: its color is the green.
    const canvas = document.createElement("canvas");
    canvas.width = 3;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2d canvas");
    context.fillStyle = "oklch(86.6% 0.295 142.5)";
    context.fillRect(0, 0, 2, 1);
    context.fillStyle = "oklch(45.2% 0.313 264.1)";
    context.fillRect(2, 0, 1, 1);
    const img = document.querySelector("img");
    if (!img) throw new Error("no picture");
    img.src = canvas.toDataURL();
    await img.decode();
    const { glassTint } = await import("@abgin/ui/glass-tint");
    for (const part of document.querySelectorAll<HTMLElement>("[data-glass-tint]")) glassTint.mount(part);
    const read = (id: string): string =>
      document.getElementById(id)?.style.getPropertyValue("--ab-glass-tint-color") ?? "";
    await new Promise((done) => setTimeout(done, 100));
    return { wall: read("wall"), photo: read("photo") };
  });
  expect(colors.wall).toBe("oklch(62.8% 0.258 29.2)");
  const [, hue] = /oklch\([\d.]+% [\d.]+ ([\d.]+)\)/.exec(colors.photo) ?? [];
  expect(Math.abs(Number(hue) - 142.5), colors.photo).toBeLessThan(3);
});

/** The theme files of @abgin/css, light and dark, each with the stylesheet it comes in. */
const NAMED_THEMES = (
  JSON.parse(readFileSync(new URL("../../packages/css/dist/themes.json", import.meta.url), "utf8")) as {
    themes: { light: string; dark: string; css: string }[];
  }
).themes.flatMap((f) => [f.light, f.dark].map((name) => ({ name, css: `/packages/css/dist/${f.css}` })));
/** The colors a theme file sets for itself, beside the neutral button. */
const THEME_VARIANTS = ["", "btn-primary", "btn-secondary", "btn-accent", "btn-warning"] as const;

test("CSS material in the theme files: every preset and color keeps its label at 4.5:1 over white, black, stripes, and a bright gradient", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await open(
    page,
    [CSS.all, ...new Set(NAMED_THEMES.map((theme) => theme.css))],
    `<div id="shot" style="display: flex; flex-wrap: wrap; gap: 8px; padding: 8px; width: 1500px">${NAMED_THEMES.map(
      ({ name }) =>
        `<div class="backdrop" data-theme="${name}" data-style="glass" style="padding: 10px; display: grid; grid-template-columns: repeat(5, 76px); gap: 8px">${BUILT_IN.map(
          (p) =>
            THEME_VARIANTS.map(
              (v) =>
                `<button type="button" class="btn${v ? ` ${v}` : ""}" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${name}-${p}-${v || "neutral"}" style="width: 76px; height: 40px" aria-label="Save"></button>`,
            ).join(""),
        ).join("")}</div>`,
    ).join("")}</div>`,
  );
  const { results, capture } = await labelContrast(page, `${NAMED_THEMES[0]!.name}-frosted-neutral`);
  test.info().annotations.push({ type: "css-material-contrast", description: JSON.stringify({ capture, results }) });
  test.skip(
    capture === null || capture.underFrosted > 0.25 * capture.stripes,
    `screenshots omit backdrop-filter here (stripes ${capture?.stripes.toFixed(3)}, under frosted ${capture?.underFrosted.toFixed(3)})`,
  );
  expect(Object.keys(results)).toHaveLength(4 * NAMED_THEMES.length * BUILT_IN.length * THEME_VARIANTS.length);
  const low = Object.entries(results)
    .filter(([id, r]) => r.samples <= 300 || (r.below > 0 && !/-clear-neutral$/.test(id)))
    .map(([id, r]) => `${id} min ${String(r.min)}`);
  expect(low).toEqual([]);
});

/** Two 520 x 300 stages (light and dark), each with an image source and 12 glass buttons: 4 presets x 3 colors. */
const GPU_STAGES = (body = "") =>
  `<style>${BRAND}</style>${(["light", "dark"] as const)
    .map(
      (scheme) => `
  <div class="stage" data-theme="${scheme}" style="position: relative; width: 520px; height: 300px; margin: 8px">
    <img class="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 520px; height: 300px; object-fit: none; object-position: 0 0">
    <div class="region" data-style="glass" style="position: absolute; left: 12px; top: 10px; display: grid; grid-template-columns: repeat(3, 150px); gap: 10px 16px">
      ${PRESETS.map((p) =>
        VARIANTS.map(
          (v) =>
            `<button type="button" class="btn${v ? ` ${v}` : ""}" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${scheme}-${p}-${v || "neutral"}" style="width: 150px; height: 62px">Label</button>`,
        ).join(""),
      ).join("")}
    </div>
  </div>`,
    )
    .join("")}${body}`;

test("GPU material: interior pixels keep 4.5:1 for every preset, theme, and semantic color over white, black, stripes, and a bright gradient", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, GPU_STAGES());
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const images = [...document.querySelectorAll<HTMLImageElement>("img.src")];
    const surfaces = [...document.querySelectorAll<HTMLElement>("button")];
    const backdrops: Record<string, string> = {
      white: await h.painted(520, 300, () => {}, "#fff"),
      black: await h.painted(520, 300, () => {}, "#000"),
      stripes: await h.painted(520, 300, (x) => {
        x.fillStyle = "#000";
        for (let i = 0; i < 520; i += 6) x.fillRect(i, 0, 3, 300);
      }),
      bright: await h.painted(520, 300, (x) => {
        const g = x.createLinearGradient(0, 0, 520, 300);
        g.addColorStop(0, "rgb(255, 230, 120)");
        g.addColorStop(0.5, "rgb(120, 220, 255)");
        g.addColorStop(1, "rgb(255, 160, 200)");
        x.fillStyle = g;
        x.fillRect(0, 0, 520, 300);
      }),
    };
    for (const img of images) img.src = backdrops["white"]!;
    await Promise.all(images.map((img) => img.decode()));
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const out: Record<string, import("glass-harness").LayerContrast> = {};
    const adapted: Record<string, number> = {};
    for (const [name, url] of Object.entries(backdrops)) {
      for (const img of images) if (img.src !== url) img.src = url;
      await h.settled(controller, state, surfaces, 8000);
      for (const s of surfaces) {
        out[`${name}/${s.id}`] = await h.layerContrast(s);
        adapted[`${name}/${s.id}`] = Math.round((state.backend?.adaptation(s)?.baseAlpha ?? Number.NaN) * 1000) / 1000;
      }
    }
    const stats = state.backend?.stats();
    controller.stop();
    return { out, adapted, contexts: stats?.contexts, textures: stats?.textures, reads: stats?.backdropReads };
  });
  test.info().annotations.push({ type: "gpu-material-contrast", description: JSON.stringify(r) });
  expect(Object.keys(r.out)).toHaveLength(4 * 2 * PRESETS.length * VARIANTS.length);
  for (const [id, v] of Object.entries(r.out)) {
    expect(v.samples, id).toBeGreaterThan(5000);
    expect(v.below, `${id} min ${v.min}`).toBe(0);
    expect(v.min, id).toBeGreaterThanOrEqual(4.5);
  }
  // One context and one texture per source for all 24 surfaces and four presets.
  expect(r.contexts).toBe(1);
  expect(r.textures).toBe(2);
  expect(errors).toEqual([]);
});

test("GPU presets: each preset reaches the shader; clear scatters least and frosted most; one context for all presets", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, GPU_STAGES());
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const images = [...document.querySelectorAll<HTMLImageElement>("img.src")];
    const surfaces = [...document.querySelectorAll<HTMLElement>("button")];
    const neutral = (p: string) => document.getElementById(`light-${p}-neutral`)!;
    // Wide stripes: scattering lowers their contrast in proportion to the blur.
    const url = await h.painted(520, 300, (x) => {
      x.fillStyle = "#000";
      for (let i = 0; i < 520; i += 32) x.fillRect(i, 0, 16, 300);
    });
    for (const img of images) img.src = url;
    await Promise.all(images.map((img) => img.decode()));
    const measure = async (output: "backdrop" | "material") => {
      const { descriptor, state } = await h.webgl({ output });
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      await h.settled(controller, state, surfaces, 8000);
      const result: Record<string, { deviation: number; mean: number; hash: number }> = {};
      for (const p of ["regular", "clear", "frosted", "brand"]) {
        const s = neutral(p);
        const l = await h.layerLuminance(s, 16);
        const layer = h.layerPixels(s)!;
        let hash = 0;
        for (let i = 0; i < layer.data.length; i++) hash = (hash * 31 + layer.data[i]!) | 0;
        result[p] = { deviation: Math.round(l.deviation * 1000) / 1000, mean: Math.round(l.mean * 1000) / 1000, hash };
      }
      const stats = state.backend?.stats();
      const contexts = h.counts().contexts;
      controller.stop();
      return { result, contexts: stats?.contexts, created: contexts.filter((c) => c === "webgl2").length };
    };
    return { backdrop: await measure("backdrop"), material: await measure("material") };
  });
  test.info().annotations.push({ type: "gpu-presets", description: JSON.stringify(r) });
  const b = r.backdrop.result;
  // Scattering (blur) order of the presets: clear 2px < brand 4px < regular 6px < frosted 16px.
  expect(b["clear"]!.deviation).toBeGreaterThan(b["brand"]!.deviation);
  expect(b["brand"]!.deviation).toBeGreaterThan(b["regular"]!.deviation);
  expect(b["regular"]!.deviation).toBeGreaterThan(b["frosted"]!.deviation * 1.2);
  // The material output differs per preset.
  const hashes = new Set(Object.values(r.material.result).map((v) => v.hash));
  expect(hashes.size).toBe(4);
  // One context per backend instance, never one per preset or surface.
  expect(r.backdrop.contexts).toBe(1);
  expect(r.material.contexts).toBe(1);
  expect(r.material.created).toBe(2);
  expect(errors).toEqual([]);
});

/** One 240 x 100 neutral glass button over a 400 x 200 image source. */
const ADAPT_STAGE = (extra = "") => `<style>${BRAND}</style>
  <div id="stage" data-theme="light" style="position: relative; width: 400px; height: 200px; margin: 20px">
    <img id="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 400px; height: 200px; object-fit: none; object-position: 0 0">
    <div id="region" data-style="glass" style="position: absolute; left: 80px; top: 50px; ${extra}">
      <button type="button" class="btn" id="s1" style="width: 240px; height: 100px; padding: 0">Label</button>
    </div>
  </div>`;

test("adaptation follows the backdrop: tint, dimming, edge lighting, and scattering; adaptivity 0 keeps the preset", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, ADAPT_STAGE());
  const r = await page.evaluate(async (dim) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    const region = document.getElementById("region")!;
    const stage = document.getElementById("stage")!;
    const surface = document.getElementById("s1")!;
    const backdrops: Record<string, string> = {
      white: await h.painted(400, 200, () => {}, "#fff"),
      black: await h.painted(400, 200, () => {}, "#000"),
      gray: await h.painted(400, 200, () => {}, "rgb(128, 128, 128)"),
      // Structure is seen at the readback resolution (here 4 source px per cell): 16 px stripes.
      stripes: await h.painted(400, 200, (x) => {
        x.fillStyle = "#000";
        for (let i = 0; i < 400; i += 32) x.fillRect(i, 0, 16, 200);
      }),
      // Left half black, right half mid gray: the surface straddles both.
      halves: await h.painted(400, 200, (x) => {
        x.fillStyle = "#000";
        x.fillRect(0, 0, 200, 200);
        x.fillStyle = "rgb(110, 110, 110)";
        x.fillRect(200, 0, 200, 200);
      }),
    };
    img.src = backdrops["white"]!;
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const show = async (name: string) => {
      const expected = backdrops[name]!;
      if (img.src !== expected) img.src = expected;
      try {
        await h.waitFor(() => {
          const rendered = h.lastRegion(state, surface);
          const source = controller.sources().find((record) => record.id === rendered?.sourceId);
          const layer = surface.querySelector<HTMLCanvasElement>(":scope > [data-abgin-layer]");
          return (
            controller.inspect(surface)?.path === "layer" &&
            layer?.width &&
            layer.style.visibility !== "hidden" &&
            source?.url === expected &&
            source.state === "ready" &&
            source.version === rendered?.version
          );
        }, 6000);
      } catch (error) {
        throw new Error(`The ${stage.dataset["theme"]}/${region.dataset["material"]}/${name} layer did not commit.`, {
          cause: error,
        });
      }
    };
    const round = (v: number) => Math.round(v * 1000) / 1000;
    const read = () => {
      const a = state.backend!.adaptation(surface)!;
      return {
        baseAlpha: round(a.baseAlpha),
        designAlpha: round(a.designAlpha),
        dim: round(a.dim),
        lightScale: round(a.lightScale),
        blurScale: round(a.blurScale),
        mean: round(a.mean),
        deviation: round(a.deviation),
        cells: a.cells,
      };
    };
    const out: Record<string, ReturnType<typeof read> & { contrast?: number }> = {};
    let versions = 0;
    // Pure glass (D-132) has no dimming of its own: the test gives clear the dimming it shows adaptation with.
    for (const material of ["regular", "clear"]) {
      region.dataset["material"] = material;
      region.style.setProperty("--ab-material-dim", material === "clear" ? String(dim) : "");
      for (const theme of ["light", "dark"]) {
        stage.dataset["theme"] = theme;
        for (const name of ["white", "black", "gray", "stripes"]) {
          if (img.src !== backdrops[name]) versions++;
          await show(name);
          out[`${material}/${theme}/${name}`] = { ...read(), contrast: (await h.layerContrast(surface)).min };
        }
      }
    }
    const reads = state.backend!.stats().backdropReads;
    const uploads = state.backend!.stats().uploads;
    const asyncReads = state.backend!.stats().asyncBackdropReads;
    // Adaptivity 0: the preset values.
    region.dataset["material"] = "clear";
    region.style.setProperty("--ab-material-dim", String(dim));
    stage.dataset["theme"] = "light";
    await show("black");
    await h.rerender(state, () => {
      region.style.setProperty("--ab-material-adaptivity", "0");
    });
    const off = read();
    // Rendered effect of adaptation: clear over mid gray in the dark theme dims less with adaptivity 1.
    stage.dataset["theme"] = "dark";
    await show("gray");
    const grayOff = await h.layerLuminance(surface, 16);
    await h.rerender(state, () => region.style.removeProperty("--ab-material-adaptivity"));
    const grayOn = await h.layerLuminance(surface, 16);
    const grayContrast = (await h.layerContrast(surface)).min;
    // Tint uniformity over two flat halves (regular, light theme): the tint alpha is inferred per half from
    // result = backdrop + (fill - backdrop) x alpha, away from the boundary and the rim.
    region.dataset["material"] = "regular";
    stage.dataset["theme"] = "light";
    await show("halves");
    const fill = h.rgb(getComputedStyle(surface).getPropertyValue("--ab-private-glass-fill"));
    const inferred = () => {
      const tint = (box: number[], backdrop: number) => {
        const values = [0, 1, 2]
          .filter((c) => Math.abs(fill[c]! - backdrop) > 60)
          .map((c) => (box[c]! - backdrop) / (fill[c]! - backdrop));
        return values.reduce((a, v) => a + v, 0) / values.length;
      };
      const left = tint(h.layerMean(surface, 0.12, 0.35, 0.22, 0.65), 0);
      const right = tint(h.layerMean(surface, 0.78, 0.35, 0.88, 0.65), 110);
      return { left: round(left), right: round(right), spread: round(Math.abs(left - right)) };
    };
    const uniformOn = inferred();
    const halvesOn = read();
    await h.rerender(state, () => {
      region.style.setProperty("--ab-material-adaptivity", "0");
    });
    const uniformOff = inferred();
    controller.stop();
    return {
      out,
      reads,
      uploads,
      asyncReads,
      versions,
      off,
      gray: { off: round(grayOff.mean), on: round(grayOn.mean), contrast: grayContrast },
      uniform: { on: uniformOn, off: uniformOff, halves: halvesOn },
      fill,
    };
  }, DIM);
  test.info().annotations.push({ type: "adaptation", description: JSON.stringify(r) });
  const o = r.out;
  for (const [id, v] of Object.entries(o)) {
    expect(v.cells, id).toBeGreaterThan(0);
    expect(v.cells, id).toBeLessThanOrEqual(256);
    expect(v.baseAlpha, id).toBeGreaterThanOrEqual(v.designAlpha);
    expect(v.baseAlpha, id).toBeLessThanOrEqual(1);
    expect(v.contrast, id).toBeGreaterThanOrEqual(4.5);
  }
  for (const m of ["regular", "clear"]) {
    for (const t of ["light", "dark"]) {
      const k = `${m}/${t}`;
      expect(o[`${k}/white`]!.mean, k).toBeGreaterThan(0.95);
      expect(o[`${k}/black`]!.mean, k).toBeLessThan(0.01);
      expect(Math.abs(o[`${k}/gray`]!.mean - 0.216), k).toBeLessThan(0.02);
      // Edge lighting: stronger over dark backdrops, subtler over bright ones.
      expect(o[`${k}/black`]!.lightScale, k).toBeCloseTo(1.25, 2);
      expect(o[`${k}/white`]!.lightScale, k).toBeCloseTo(0.75, 2);
      // Scattering: more over a busy backdrop, unchanged over uniform ones.
      expect(o[`${k}/stripes`]!.blurScale, k).toBeGreaterThan(1.4);
      for (const b of ["white", "black", "gray"]) expect(o[`${k}/${b}`]!.blurScale, `${k}/${b}`).toBe(1);
    }
  }
  // Dimming: kept over bright backdrops, removed over dark ones.
  expect(o["clear/light/white"]!.dim).toBeCloseTo(DIM, 3);
  expect(o["clear/light/black"]!.dim).toBe(0);
  // Tint: raised where the label needs it (dark label over black, light label over white), not elsewhere.
  expect(o["regular/light/black"]!.baseAlpha).toBeGreaterThan(o["regular/light/black"]!.designAlpha + 0.05);
  expect(o["regular/light/white"]!.baseAlpha).toBe(o["regular/light/white"]!.designAlpha);
  expect(o["regular/dark/white"]!.baseAlpha).toBeGreaterThan(o["regular/dark/white"]!.designAlpha + 0.05);
  expect(o["regular/dark/black"]!.baseAlpha).toBe(o["regular/dark/black"]!.designAlpha);
  // At most one backdrop read per uploaded content, read synchronously (static images); material and theme
  // changes read nothing (uploads can exceed versions when a texture is released and uploaded again).
  expect(r.reads).toBeLessThanOrEqual(r.uploads);
  expect(r.asyncReads).toBe(0);
  // Adaptivity 0 keeps the preset values.
  expect(r.off).toMatchObject({ dim: DIM, lightScale: 1, blurScale: 1 });
  expect(r.off.baseAlpha).toBe(r.off.designAlpha);
  // Less dimming over mid gray shows as a brighter material, still legible.
  expect(r.gray.on).toBeGreaterThan(r.gray.off + 0.005);
  expect(r.gray.contrast).toBeGreaterThanOrEqual(4.5);
  // With adaptation the tint is the same over both halves; without it, only the half that needs it gets more.
  expect(r.uniform.off.spread).toBeGreaterThan(0.05);
  expect(r.uniform.on.spread).toBeLessThan(0.02);
  expect(r.uniform.on.spread).toBeLessThan(r.uniform.off.spread / 3);
  expect(errors).toEqual([]);
});

test("adaptation over continuously changing content moves gradually (no flicker); static content applies at once", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    ADAPT_STAGE().replace(
      '<img id="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 400px; height: 200px; object-fit: none; object-position: 0 0">',
      '<canvas id="src" data-backdrop-source width="400" height="200" style="position: absolute; left: 0; top: 0; width: 400px; height: 200px"></canvas><img id="img" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 400px; height: 200px; object-fit: none; object-position: 0 0; visibility: hidden">',
    ),
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const canvas = document.getElementById("src") as HTMLCanvasElement;
    const img = document.getElementById("img") as HTMLImageElement;
    const surface = document.getElementById("s1")!;
    const paint = (color: string) => {
      const x = canvas.getContext("2d")!;
      x.fillStyle = color;
      x.fillRect(0, 0, 400, 200);
    };
    paint("#fff");
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.settled(controller, state, [surface]);
    // An animation redrawn every frame for 2 s that switches between black and white every 150 ms: the reads
    // (every 200 ms) see both, so the adaptation target keeps jumping by the full range. The worst case for flicker.
    const series: { lightScale: number; baseAlpha: number; t: number }[] = [];
    const reads0 = state.backend!.stats().backdropReads;
    const async0 = state.backend!.stats().asyncBackdropReads;
    const started = performance.now();
    while (performance.now() - started < 2000) {
      paint(Math.floor((performance.now() - started) / 150) % 2 ? "#000" : "#fff");
      controller.invalidateSource(canvas);
      const a = state.backend!.adaptation(surface)!;
      series.push({ lightScale: a.lightScale, baseAlpha: a.baseAlpha, t: performance.now() - started });
      await h.frame();
    }
    paint("#000");
    controller.invalidateSource(canvas);
    const elapsed = performance.now() - started;
    const reads = state.backend!.stats().backdropReads - reads0;
    const asyncReads = state.backend!.stats().asyncBackdropReads - async0;
    // The animation stops on black: the backend collects the last read and settles the material without further
    // invalidations, then renders nothing.
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const settledLight = state.backend!.adaptation(surface)!.lightScale;
    const r0 = state.backend!.renders;
    await new Promise((resolve) => setTimeout(resolve, 400));
    const afterSettle = state.backend!.renders - r0;
    // Smoothing applies to content that changes faster than every 300 ms; a frame that arrives later (a stall of
    // the page) counts as new static content and applies at once by design, so only closer steps are judged.
    const pairs = series.slice(1).map((s, i) => ({ s, p: series[i]! }));
    const steps = pairs
      .filter(({ s, p }) => s.t - p.t < 250)
      .map(({ s, p }) => ({
        light: Math.abs(s.lightScale - p.lightScale),
        alpha: Math.abs(s.baseAlpha - p.baseAlpha),
      }));
    const gaps = pairs.length - steps.length;
    // Static content: a static image replaced once applies the new values in its first render.
    canvas.removeAttribute("data-backdrop-source");
    canvas.style.visibility = "hidden";
    img.style.visibility = "visible";
    img.src = await h.painted(400, 200, () => {}, "#000");
    await h.settled(controller, state, [surface]);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const before = state.backend!.adaptation(surface)!.lightScale;
    img.src = await h.painted(400, 200, () => {}, "#fff");
    await h.settled(controller, state, [surface]);
    const after = state.backend!.adaptation(surface)!.lightScale;
    controller.stop();
    return {
      maxLight: Math.max(...steps.map((s) => s.light)),
      maxAlpha: Math.max(...steps.map((s) => s.alpha)),
      meanLight: steps.reduce((a, s) => a + s.light, 0) / steps.length,
      reads,
      asyncReads,
      gaps,
      settledLight,
      afterSettle,
      elapsed,
      range: [Math.min(...series.map((s) => s.lightScale)), Math.max(...series.map((s) => s.lightScale))],
      staticJump: Math.abs(after - before),
    };
  });
  test.info().annotations.push({ type: "adaptation-smoothing", description: JSON.stringify(r) });
  // The adaptation followed the content (the target moved between 0.75 and 1.25) ...
  expect(r.range[1]! - r.range[0]!).toBeGreaterThan(0.1);
  expect(r.gaps).toBeLessThan(5);
  // ... but without smoothing each flip would move the edge lighting by 0.5; with it, a step is a small fraction.
  expect(r.maxLight).toBeLessThanOrEqual(0.12);
  expect(r.meanLight).toBeLessThanOrEqual(0.05);
  expect(r.maxAlpha).toBeLessThanOrEqual(0.12);
  // Backdrop reads of a continuous source are throttled to one per 200 ms (plus the first).
  expect(r.reads).toBeLessThanOrEqual(Math.ceil(r.elapsed / 200) + 1);
  // Reads of a continuous source never wait for the GPU: they are asynchronous after the first one.
  expect(r.asyncReads).toBeGreaterThan(0);
  expect(r.asyncReads).toBeGreaterThanOrEqual(r.reads - 1);
  expect(Math.abs(r.settledLight - 1.25)).toBeLessThan(0.01);
  expect(r.afterSettle).toBe(0);
  expect(r.staticJump).toBeGreaterThan(0.45);
  expect(errors).toEqual([]);
});

test("material changes while the source updates: uploads follow the source only, the last preset applies, and the result stays legible", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    ADAPT_STAGE().replace(
      '<img id="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 400px; height: 200px; object-fit: none; object-position: 0 0">',
      '<canvas id="src" data-backdrop-source width="400" height="200" style="position: absolute; left: 0; top: 0; width: 400px; height: 200px"></canvas>',
    ),
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const canvas = document.getElementById("src") as HTMLCanvasElement;
    const region = document.getElementById("region")!;
    const surface = document.getElementById("s1")!;
    const paint = (t: number) => {
      const x = canvas.getContext("2d")!;
      const g = x.createLinearGradient(0, 0, 400, 0);
      g.addColorStop(0, `hsl(${(t / 10) % 360} 70% 30%)`);
      g.addColorStop(1, `hsl(${(t / 10 + 120) % 360} 70% 75%)`);
      x.fillStyle = g;
      x.fillRect(0, 0, 400, 200);
      x.fillStyle = "#fff";
      for (let i = (t / 20) % 24; i < 400; i += 24) x.fillRect(i, 0, 6, 200);
    };
    paint(0);
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.settled(controller, state, [surface]);
    const u0 = state.backend!.stats().uploads;
    let invalidations = 0;
    const presets = ["clear", "frosted", "brand", "regular", "clear", "frosted"];
    const started = performance.now();
    let applied = 0;
    while (performance.now() - started < 1800) {
      const t = performance.now() - started;
      const step = Math.floor(t / 300);
      if (step < presets.length && step >= applied) {
        region.dataset["material"] = presets[step]!;
        applied = step + 1;
      }
      paint(t);
      controller.invalidateSource(canvas);
      invalidations++;
      await h.frame();
    }
    const uploads = state.backend!.stats().uploads - u0;
    // The animation stops; the last preset is frosted.
    await h.settled(controller, state, [surface]);
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await h.quiet(state);
    const source = controller.sources()[0]!;
    const last = h.lastRegion(state, surface);
    const a = state.backend!.adaptation(surface)!;
    const contrast = await h.layerContrast(surface);
    const path = controller.inspect(surface)?.path;
    controller.stop();
    return {
      invalidations,
      uploads,
      applied,
      path,
      current: last?.version === source.version,
      designAlpha: a.designAlpha,
      dim: a.dim,
      contrast,
    };
  });
  test.info().annotations.push({ type: "material-while-updating", description: JSON.stringify(r) });
  expect(r.applied).toBe(6);
  // One upload per source change at most; preset changes add none.
  expect(r.uploads).toBeLessThanOrEqual(r.invalidations);
  expect(r.uploads).toBeGreaterThan(r.invalidations / 2);
  expect(r.path).toBe("layer");
  expect(r.current).toBe(true);
  // frosted: opacity 0.8 x control thickness 0.8.
  expect(r.designAlpha).toBeCloseTo(value("presets.frosted.opacity") * THICKNESS, 2);
  expect(r.dim).toBe(0);
  expect(r.contrast.below).toBe(0);
  expect(r.contrast.min).toBeGreaterThanOrEqual(4.5);
  expect(errors).toEqual([]);
});

test("material changes re-render without uploads or backdrop reads; nothing renders while idle; stop() frees every resource", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, ADAPT_STAGE());
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    const region = document.getElementById("region")!;
    const stage = document.getElementById("stage")!;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("rgb(40, 120, 200)", "rgb(240, 200, 60)", 400, 200);
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.settled(controller, state, [surface]);
    const backend = state.backend!;
    const start = backend.stats();
    const hashes: number[] = [];
    const hash = () => {
      const layer = h.layerPixels(surface)!;
      let v = 0;
      for (let i = 0; i < layer.data.length; i++) v = (v * 31 + layer.data[i]!) | 0;
      return v;
    };
    hashes.push(hash());
    const renderMs: number[] = [];
    const changes: [string, () => void][] = [
      ["clear", () => (region.dataset["material"] = "clear")],
      ["frosted", () => (region.dataset["material"] = "frosted")],
      ["brand", () => (region.dataset["material"] = "brand")],
      [
        "token",
        () => {
          region.style.setProperty("--ab-material-opacity", "0.9");
        },
      ],
      ["theme", () => (stage.dataset["theme"] = "dark")],
      ["regular", () => (region.dataset["material"] = "regular")],
    ];
    for (const [, change] of changes) {
      await h.rerender(state, change);
      hashes.push(hash());
      renderMs.push(backend.stats().lastRenderMs);
    }
    const end = backend.stats();
    // Idle: nothing renders without a change.
    const idleStart = backend.renders;
    await new Promise((resolve) => setTimeout(resolve, 600));
    const idle = backend.renders - idleStart;
    const contexts = h.counts().contexts.filter((c) => c === "webgl2").length;
    controller.stop();
    return {
      uploads: end.uploads - start.uploads,
      reads: end.backdropReads - start.backdropReads,
      renders: end.renders - start.renders,
      textures: end.textures,
      contexts,
      distinct: new Set(hashes).size,
      changes: changes.length,
      renderMs,
      idle,
      stopped: { contexts: backend.stats().contexts, textures: backend.stats().textures, resources: backend.resources },
      layers: document.querySelectorAll("[data-abgin-layer]").length,
    };
  });
  test.info().annotations.push({ type: "material-switching", description: JSON.stringify(r) });
  expect(r.uploads).toBe(0);
  expect(r.reads).toBe(0);
  expect(r.renders).toBeGreaterThanOrEqual(r.changes);
  expect(r.distinct).toBe(r.changes + 1);
  expect(r.textures).toBe(1);
  expect(r.contexts).toBe(1);
  expect(r.idle).toBe(0);
  expect(r.stopped).toEqual({ contexts: 0, textures: 0, resources: 0 });
  expect(r.layers).toBe(0);
  expect(errors).toEqual([]);
});

test("direction: adaptation uses the mirrored region in RTL; edge lighting is physical and identical in both directions", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    ADAPT_STAGE().replace(
      'style="position: absolute; left: 80px; top: 50px; "',
      'style="position: absolute; inset-inline-start: 20px; top: 50px; "',
    ),
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    const stage = document.getElementById("stage")!;
    const surface = document.getElementById("s1")!;
    surface.style.width = "150px";
    surface.style.height = "80px";
    // Left half black, right half white.
    img.src = await h.image("#000", "#fff", 400, 200);
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const hash = () => {
      const layer = h.layerPixels(surface)!;
      let v = 0;
      for (let i = 0; i < layer.data.length; i++) v = (v * 31 + layer.data[i]!) | 0;
      return v;
    };
    await h.settled(controller, state, [surface]);
    const ltr = { mean: state.backend!.adaptation(surface)!.mean, contrast: (await h.layerContrast(surface)).min };
    stage.dir = "rtl";
    await h.settled(controller, state, [surface]);
    await h.quiet(state);
    const rtl = { mean: state.backend!.adaptation(surface)!.mean, contrast: (await h.layerContrast(surface)).min };
    // A uniform backdrop: the same pixels in both directions (the light angle is physical).
    img.src = await h.image("rgb(90, 140, 200)", "rgb(90, 140, 200)", 400, 200);
    await h.settled(controller, state, [surface]);
    const rtlHash = hash();
    stage.dir = "ltr";
    await h.settled(controller, state, [surface]);
    await h.quiet(state);
    const ltrHash = hash();
    controller.stop();
    return { ltr, rtl, same: rtlHash === ltrHash };
  });
  test.info().annotations.push({ type: "direction", description: JSON.stringify(r) });
  expect(r.ltr.mean).toBeLessThan(0.05);
  expect(r.rtl.mean).toBeGreaterThan(0.9);
  expect(r.ltr.contrast).toBeGreaterThanOrEqual(4.5);
  expect(r.rtl.contrast).toBeGreaterThanOrEqual(4.5);
  expect(r.same).toBe(true);
  expect(errors).toEqual([]);
});

test("preferences for every preset: reduced transparency, increased contrast, and forced colors keep their safeguards", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const markup = (attrs = "") =>
    `<style>${BRAND}</style><div data-theme="light" data-style="glass" id="region" ${attrs}>${PRESETS.map((p) => `<button type="button" class="btn" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${p}">Save</button><button type="button" class="btn btn-primary" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${p}-primary">Save</button>`).join("")}</div>`;
  // Each preference is set before the page loads: Firefox reports a prefers-contrast change made after load in
  // matchMedia but does not apply it to the cascade under Playwright emulation (observed in Phase 05).
  await open(page, [CSS.all], markup('data-transparency="reduced"'));
  for (const s of await cssMaterial(page)) {
    expect(s.backdrop, `reduced ${s.id}`).toBe("none");
    expect(s.contrast.alpha, `reduced ${s.id}`).toBe(1);
  }
  await page.emulateMedia({ contrast: "more" });
  await open(page, [CSS.all], markup());
  if (await page.evaluate(() => matchMedia("(prefers-contrast: more)").matches)) {
    for (const s of await cssMaterial(page)) {
      expect(s.backdrop, `contrast ${s.id}`).toBe("none");
      expect(s.contrast.alpha, `contrast ${s.id}`).toBe(1);
    }
  } else test.info().annotations.push({ type: "not-run", description: "prefers-contrast emulation unsupported" });
  await page.emulateMedia({ contrast: "no-preference", forcedColors: "active" });
  await open(page, [CSS.all], markup());
  if (await page.evaluate(() => matchMedia("(forced-colors: active)").matches)) {
    for (const s of await cssMaterial(page)) {
      expect(s.backdrop, `forced ${s.id}`).toBe("none");
      expect(s.shadow, `forced ${s.id}`).toBe("none");
    }
  } else test.info().annotations.push({ type: "not-run", description: "forced-colors emulation unsupported" });
  await page.emulateMedia({ forcedColors: "none" });
  // The GPU tiers leave every preset to the CSS fallback under these preferences, and reduced motion renders the
  // same pixels.
  await glassPage(
    page,
    `<style>${BRAND}</style><div id="stage" style="position: relative; width: 600px; height: 200px">
      <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 200px; object-fit: none; object-position: 0 0">
      <div id="region" data-style="glass" data-theme="light" style="position: absolute; left: 10px; top: 20px; display: flex; gap: 10px">${PRESETS.map((p) => `<button type="button" class="btn" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${p}">Save</button>`).join("")}</div></div>`,
  );
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.image("rgb(40, 120, 200)", "rgb(240, 240, 240)", 600, 200);
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.settled(controller, state, [...document.querySelectorAll("button")]);
  });
  const paths = () =>
    page.evaluate(async () => {
      const h = await import("glass-harness");
      await h.frames(3);
      const controller = (document as unknown as Record<symbol, import("@abgin/glass").GlassController | undefined>)[
        Symbol.for("abgin.glass")
      ]!;
      return [...document.querySelectorAll("button")].map((b) => {
        const layer = h.layerPixels(b);
        let hash = 0;
        if (layer) for (let i = 0; i < layer.data.length; i++) hash = (hash * 31 + layer.data[i]!) | 0;
        return { id: b.id, path: controller.inspect(b)?.path, hash };
      });
    });
  const base = await paths();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(300);
  const motion = await paths();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => (document.getElementById("region")!.dataset["transparency"] = "reduced"));
  await page.waitForTimeout(300);
  const reduced = await paths();
  await page.evaluate(() => delete document.getElementById("region")!.dataset["transparency"]);
  await page.emulateMedia({ forcedColors: "active" });
  await page.waitForTimeout(300);
  const forced = await paths();
  await page.emulateMedia({ forcedColors: "none" });
  test.info().annotations.push({
    type: "material-preferences",
    description: JSON.stringify({ base, motion, reduced, forced }),
  });
  for (const s of base) expect(s.path, s.id).toBe("layer");
  expect(motion).toEqual(base);
  for (const s of reduced) expect(s.path, `reduced ${s.id}`).toBe("css");
  for (const s of forced) expect(s.path, `forced ${s.id}`).toBe("css");
  expect(errors).toEqual([]);
});

test("safeguards: a custom material cannot lower the contrast target or the legibility floors", async ({ page }) => {
  const errors = pageErrors(page);
  const UNSAFE = `[data-material="unsafe"] { --ab-material-opacity: 0; --ab-material-dim: 1; --ab-material-brightness: 3; --ab-material-saturation: 0; --ab-material-min-contrast: 1; --ab-material-legibility-floor: 0; --ab-material-legibility-floor-color: 0; --ab-material-legibility-floor-primary: 0; --ab-material-legibility-floor-warning: 0; --ab-optics-tint: 0; }`;
  const RAISE = `[data-material="raise"] { --ab-material-legibility-floor: 0.9; --ab-material-min-contrast: 7; }`;
  await open(
    page,
    [CSS.all],
    `<style>${UNSAFE}${RAISE}</style>${(["light", "dark"] as const)
      .map(
        (scheme) =>
          `<div data-theme="${scheme}" data-style="glass">${VARIANTS.map((v) => `<button type="button" class="btn${v ? ` ${v}` : ""}" data-material="unsafe" id="${scheme}-${v || "neutral"}">Save</button>`).join("")}<button type="button" class="btn" data-material="raise" id="${scheme}-raise">Save</button></div>`,
      )
      .join("")}`,
  );
  const s = new Map((await cssMaterial(page)).map((x) => [x.id, x]));
  for (const scheme of ["light", "dark"] as const) {
    const floors = tokens.themes[scheme].floors;
    for (const v of VARIANTS) {
      const x = s.get(`${scheme}-${v || "neutral"}`)!;
      const floor = v ? Math.max(value("material.color-opacity"), floors.roles[v.slice(4)] ?? 1) : floors.neutral;
      expect(x.contrast.alpha, x.id).toBeGreaterThanOrEqual(floor - 0.01);
      expect(x.contrast.black, x.id).toBeGreaterThanOrEqual(4.5);
      expect(x.contrast.white, x.id).toBeGreaterThanOrEqual(4.5);
      expect(x.optics.minContrast, x.id).toBe(4.5);
    }
    // Raising works.
    const raise = s.get(`${scheme}-raise`)!;
    expect(raise.contrast.alpha).toBeCloseTo(0.9, 2);
    expect(raise.optics.minContrast).toBe(7);
  }
  // The GPU material with the same custom material: every interior pixel keeps 4.5:1; the raised target holds 7:1.
  await glassPage(
    page,
    GPU_STAGES()
      .replace(`<style>${BRAND}</style>`, `<style>${UNSAFE}${RAISE}</style>`)
      .replaceAll(/data-material="(regular|clear|frosted)"/g, 'data-material="unsafe"')
      .replaceAll('data-material="brand"', 'data-material="raise"'),
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { contrast, luminance, readRadii, roundedRectField } = await import("glass-internal/optics");
    const images = [...document.querySelectorAll<HTMLImageElement>("img.src")];
    const surfaces = [...document.querySelectorAll<HTMLElement>("button")];
    const backdrops = [
      await h.painted(520, 300, () => {}, "#fff"),
      await h.painted(520, 300, () => {}, "#000"),
      await h.painted(520, 300, (x) => {
        x.fillStyle = "#000";
        for (let i = 0; i < 520; i += 6) x.fillRect(i, 0, 3, 300);
      }),
    ];
    for (const img of images) img.src = backdrops[0]!;
    await Promise.all(images.map((img) => img.decode()));
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const out: Record<string, import("glass-harness").LayerContrast> = {};
    let raisedMin = Infinity;
    for (const [i, url] of backdrops.entries()) {
      for (const img of images) img.src = url;
      await h.settled(controller, state, surfaces, 8000);
      for (const s of surfaces) {
        out[`${i}/${s.id}`] = await h.layerContrast(s);
        // The raised target holds where the fill color can reach it: the neutral tint (semantic colors reach what
        // their theme colors allow; DESIGN_TOKENS.md).
        if (s.dataset["material"] !== "raise" || s.classList.length > 1) continue;
        // The raised target: interior pixels away from the rim keep 7:1 (with the same rim exemption).
        const layer = h.layerPixels(s)!;
        const style = getComputedStyle(s);
        const rect = s.getBoundingClientRect();
        const radii = readRadii(style, rect.width, rect.height).map((v) => v * devicePixelRatio) as [
          number,
          number,
          number,
          number,
        ];
        const label = h.rgb(style.color);
        const lumLabel = luminance(label[0]! / 255, label[1]! / 255, label[2]! / 255);
        for (let y = 0; y < layer.height; y++)
          for (let x = 0; x < layer.width; x++) {
            if (-roundedRectField(x + 0.5, y + 0.5, layer.width, layer.height, radii).d <= 3 * devicePixelRatio)
              continue;
            const k = (y * layer.width + x) * 4;
            raisedMin = Math.min(
              raisedMin,
              contrast(luminance(layer.data[k]! / 255, layer.data[k + 1]! / 255, layer.data[k + 2]! / 255), lumLabel),
            );
          }
      }
    }
    controller.stop();
    return { out, raisedMin };
  });
  test.info().annotations.push({ type: "safeguards", description: JSON.stringify(r) });
  for (const [id, v] of Object.entries(r.out)) {
    expect(v.samples, id).toBeGreaterThan(5000);
    expect(v.below, `${id} min ${v.min}`).toBe(0);
  }
  expect(r.raisedMin).toBeGreaterThanOrEqual(7);
  expect(errors).toEqual([]);
});

test("object-fit crop: scattering and adaptation never use the cropped part of the image", async ({ page }) => {
  const errors = pageErrors(page);
  // A 400 x 400 image shown with object-fit: cover in a 400 x 240 box: rows 0-79 and 320-399 are cropped. They are
  // magenta; the visible part is gray. Two surfaces touch the visible top and bottom edges.
  await glassPage(
    page,
    `<div id="stage" style="position: relative; width: 400px; height: 240px; margin: 20px">
      <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 400px; height: 240px; object-fit: cover">
      <div id="region" data-style="glass" data-theme="light" style="--ab-optics-blur: 24px">
        <button type="button" class="btn" id="top" style="position: absolute; left: 40px; top: 2px; width: 200px; height: 60px">Top</button>
        <button type="button" class="btn" id="bottom" style="position: absolute; left: 140px; bottom: 2px; width: 200px; height: 60px">Bottom</button>
      </div>
    </div>`,
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { luminance } = await import("glass-internal/optics");
    const img = document.getElementById("src") as HTMLImageElement;
    const surfaces = [document.getElementById("top")!, document.getElementById("bottom")!];
    img.src = await h.painted(
      400,
      400,
      (x) => {
        x.fillStyle = "rgb(128, 128, 128)";
        x.fillRect(0, 80, 400, 240);
      },
      "rgb(255, 0, 255)",
    );
    await img.decode();
    const out: Record<string, unknown> = {};
    for (const output of ["backdrop", "material"] as const) {
      const { descriptor, state } = await h.webgl({ output });
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      await h.settled(controller, state, surfaces);
      for (const s of surfaces) {
        const layer = h.layerPixels(s)!;
        let leak = 0;
        for (let i = 0; i < layer.data.length; i += 4) {
          if (layer.data[i + 3] !== 255) continue;
          leak = Math.max(leak, (layer.data[i]! + layer.data[i + 2]!) / 2 - layer.data[i + 1]!);
        }
        const a = state.backend!.adaptation(s)!;
        out[`${output}/${s.id}`] = {
          leak,
          mean: Math.round(a.mean * 1000) / 1000,
          deviation: Math.round(a.deviation * 1000) / 1000,
          region: h.lastRegion(state, s),
        };
      }
      controller.stop();
    }
    return { out, gray: luminance(128 / 255, 128 / 255, 128 / 255) };
  });
  test.info().annotations.push({ type: "object-fit-crop", description: JSON.stringify(r) });
  for (const [id, v] of Object.entries(r.out) as [string, { leak: number; mean: number; deviation: number }][]) {
    // Gray has equal channels; any magenta raises red and blue above green.
    expect(v.leak, id).toBeLessThanOrEqual(2);
    expect(Math.abs(v.mean - r.gray), id).toBeLessThan(0.01);
    expect(v.deviation, id).toBeLessThan(0.01);
  }
  expect(errors).toEqual([]);
});

test("GPU unavailable: every preset keeps its CSS material without errors", async ({ page }) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    `<style>${BRAND}</style><div id="stage" style="position: relative; width: 600px; height: 200px">
      <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 200px">
      <div data-style="glass" style="position: absolute; left: 10px; top: 20px; display: flex; gap: 10px">${PRESETS.map((p) => `<button type="button" class="btn" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${p}">Save</button>`).join("")}</div></div>`,
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { webglBackend } = await import("@abgin/glass/webgl");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red", "blue", 600, 200);
    const proto = HTMLCanvasElement.prototype;
    const getContext = Reflect.get(proto, "getContext") as (this: HTMLCanvasElement, ...a: unknown[]) => unknown;
    Reflect.set(proto, "getContext", function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type === "webgl2") return null;
      return getContext.call(this, type, ...rest);
    });
    const controller = await startGlass({ surfaces: await h.manifest(), backend: webglBackend });
    await h.waitFor(() => controller.stats().backend.state === "failed", 5000);
    await h.frames(3);
    const out = [...document.querySelectorAll("button")].map((b) => ({
      id: b.id,
      path: controller.inspect(b)?.path,
      filter: getComputedStyle(b).backdropFilter,
    }));
    const layers = document.querySelectorAll("[data-abgin-layer]").length;
    controller.stop();
    Reflect.set(proto, "getContext", getContext);
    return { out, layers };
  });
  expect(r.layers).toBe(0);
  for (const s of r.out) {
    expect(s.path, s.id).toBe("css");
    expect(Number(/blur\(([\d.]+)px\)/.exec(s.filter)?.[1]), s.id).toBeCloseTo(preset(s.id, "blur") * THICKNESS, 3);
  }
  expect(errors).toEqual([]);
});

test("focus: the ring and halo keep 9:1 and do not change with the preset, in both themes", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<style>${BRAND}</style>${(["light", "dark"] as const)
      .map(
        (scheme) =>
          `<div data-theme="${scheme}" data-style="glass">${PRESETS.map((p) => `<button type="button" class="btn btn-primary" data-material="${p}"${p === "clear" ? " data-glass-legible" : ""} id="${scheme}-${p}">Save</button>`).join("")}</div>`,
      )
      .join("")}`,
  );
  const rings: Record<string, { focused: boolean; outline: string; width: string; color: number[]; ratio: number }> =
    {};
  for (let i = 0; i < 2 * PRESETS.length; i++) {
    await page.keyboard.press("Tab");
    const ring = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      // The ring fades in over 120 ms; the contrast is measured once it is there.
      for (const animation of el.getAnimations()) animation.finish();
      const style = getComputedStyle(el);
      const halo = style.getPropertyValue("--ab-focus-halo");
      return {
        id: el.id,
        focused: el.matches(":focus-visible"),
        outline: style.outlineStyle,
        width: style.outlineWidth,
        shadow: style.boxShadow,
        color: window.probe.rgba(style.outlineColor),
        ratio: window.probe.ratio(window.probe.rgba(style.outlineColor), window.probe.rgba(halo)),
      };
    });
    expect(ring.shadow, ring.id).not.toBe("none");
    rings[ring.id] = ring;
  }
  expect(Object.keys(rings)).toHaveLength(2 * PRESETS.length);
  for (const scheme of ["light", "dark"] as const) {
    const reference = rings[`${scheme}-regular`]!;
    for (const p of PRESETS) {
      const ring = rings[`${scheme}-${p}`]!;
      expect(ring.focused, `${scheme}-${p}`).toBe(true);
      expect(ring.outline).toBe("solid");
      expect(ring.width).toBe("2px");
      expect(ring.ratio).toBeGreaterThanOrEqual(9);
      expect(ring.color).toEqual(reference.color);
    }
  }
});

test("material comparison page (apps/playground/material.html): every preset renders through WebGL 2 and the controls change it", async ({
  page,
}) => {
  const errors = pageErrors(page);
  // `?software` lets machines without a GPU (CI) run the page; locally the hardware renderer is used.
  // Every scene in the viewport, so no surface is left to the CSS material as offscreen.
  await page.setViewportSize({ width: 1280, height: 2000 });
  await page.goto("/apps/playground/dist/material.html?software");
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  const status = page.locator("#status");
  const diagnostics = page.locator("#diagnostics");
  await expect(status).toContainText("webgl2 ready", { timeout: 10000 });
  for (const scene of ["image", "video", "canvas"])
    for (const preset of ["regular", "clear", "frosted", "brand"])
      await expect(diagnostics).toContainText(new RegExp(String.raw`${scene}/${preset}/neutral\s+layer\s+layer\s+\d`), {
        timeout: 8000,
      });
  const passes = () =>
    page.evaluate(
      () =>
        (document as unknown as Record<symbol, import("@abgin/glass").GlassController | undefined>)[
          Symbol.for("abgin.glass")
        ]?.stats().passes ?? 0,
    );
  const brandTint = () =>
    page.evaluate(() =>
      getComputedStyle(document.querySelector('[data-material="brand"]')!).getPropertyValue("--ab-material-opacity"),
    );
  // A custom preset control sets the token on the preset's elements; the engine re-renders.
  const before = await passes();
  await page.locator('input[name="ab-material-opacity"]').fill("0.9");
  expect(Number.parseFloat(await brandTint())).toBeCloseTo(0.9, 3);
  await expect.poll(passes).toBeGreaterThan(before);
  // Adaptation off: the diagnostics show the design tint as the tint.
  await page.locator('input[name="ab-material-adaptivity"]').fill("0");
  await expect(diagnostics).toContainText(
    /image\/regular\/neutral\s+layer\s+layer\s+(\d\.\d\d) \(\1\)\s+0\.00\s+1\.00\s+1\.00/,
  );
  await page.getByRole("radio", { name: "dark", exact: true }).check();
  await page.getByRole("radio", { name: "rtl", exact: true }).check();
  await expect(diagnostics).toContainText(/canvas\/clear\/primary\s+layer\s+layer/, { timeout: 8000 });
  await page.getByRole("radio", { name: "CSS material only", exact: true }).check();
  await expect(status).toContainText("CSS material only");
  await expect.poll(() => page.evaluate(() => document.querySelectorAll("[data-abgin-layer]").length)).toBe(0);
  await page.getByRole("radio", { name: "WebGL 2", exact: true }).check();
  await expect(diagnostics).toContainText(/image\/frosted\/warning\s+layer\s+layer/, { timeout: 8000 });
  await page.getByRole("radio", { name: "standard", exact: true }).check();
  await expect(diagnostics).toContainText(/image\/regular\/neutral\s+not registered/);
  expect(errors).toEqual([]);
});

test("loading the glass stylesheet leaves a theme file's own word colors alone outside glass", async ({ page }) => {
  const themes = (
    JSON.parse(readFileSync(new URL("../../packages/css/dist/themes.json", import.meta.url), "utf8")) as {
      themes: { light: string; dark: string; css: string }[];
    }
  ).themes;
  const words = `<span class="badge badge-soft badge-secondary">A</span><span class="badge badge-soft badge-success">B</span><a class="link link-accent" href="#x">C</a>`;
  const colors = async (sheets: string[]): Promise<string[]> => {
    await open(
      page,
      [...sheets, ...new Set(themes.map((t) => `/packages/css/dist/${t.css}`))],
      themes
        .flatMap((t) => [t.light, t.dark])
        .map((name) => `<div data-theme="${name}"><div data-style="standard">${words}</div></div>`)
        .join(""),
    );
    return page.evaluate(() => [...document.querySelectorAll(".badge, .link")].map((el) => getComputedStyle(el).color));
  };
  const without = await colors([CSS.standard]);
  expect(await colors([CSS.all])).toEqual(without);
});
