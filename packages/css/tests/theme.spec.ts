import { transform } from "lightningcss";
import { beforeAll, describe, expect, it } from "vitest";
import { buildCss } from "../scripts/build.ts";
import { withGlass, type WithGlass } from "./with-glass.ts";
import { contrast, formatHex, formatOklch, oklchToSrgb, parseColor } from "../src/color.ts";
import { createTheme, deriveTheme, ROLES, themeCss, type TokenData, type Theme } from "../src/theme.ts";

let out: WithGlass;
let data: TokenData;
beforeAll(() => {
  out = withGlass(buildCss());
  data = JSON.parse(out.files.get("tokens.json") ?? "") as TokenData;
});
const file = (name: string): string => {
  const code = out.files.get(name);
  if (code === undefined) throw new Error(`missing ${name}`);
  return code;
};

/** The declarations of the first block whose selector is exactly `selector`, by name. */
function block(css: string, selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no block ${selector}`);
  const body = css.slice(start + selector.length + 2, css.indexOf("}", start));
  return new Map(
    [...body.matchAll(/(--[\w-]+|color-scheme):\s*([^;]+);/g)].map((m): [string, string] => [m[1] ?? "", m[2] ?? ""]),
  );
}

/**
 * Every declaration the built-in light or dark theme makes, across the token, glass, and vivid stylesheets. Not the
 * second copy of what a style changes (src/kept.ts), which a made theme writes in a block of its own.
 */
function builtIn(selector: string): Map<string, string> {
  return new Map(
    ["tokens.css", "glass/base.css", "glass/vivid.css"]
      .flatMap((name) => [...block(file(name), selector)])
      .filter(([name]) => !name.startsWith("--ab-private-theme-")),
  );
}

const LIGHT = ':root, [data-theme="light"], [data-theme="auto"]';
const DARK = '[data-theme="dark"]';

/** Colors people pick for a brand, the hard ones included: very light, very dark, gray, and out of gamut. */
const PICKS = [
  "oklch(62.425% 0.20558 255.49)",
  "oklch(88.491% 0.18051 94.78)",
  "oklch(78.862% 0.12245 230.83)",
  "oklch(26.489% 0.11384 260.91)",
  "oklch(62.796% 0.25768 29.23)",
  "oklch(59.987% 0 0)",
  "oklch(73.032% 0.19438 147.44)",
  "oklch(61.489% 0.21292 312.41)",
  "oklch(76.524% 0.17521 62.57)",
  "oklch(100% 0 0)",
  "oklch(0% 0 0)",
  "oklch(70% 0.3 140)",
];

describe("colors as text (src/color.ts)", () => {
  it("reads the color forms a theme is written in, and nothing else", () => {
    expect(formatHex(parseColor("#0A84FF")!)).toBe("#0a84ff");
    expect(formatHex(parseColor("#fa0")!)).toBe("#ffaa00");
    expect(parseColor("#0a84ff80")?.alpha).toBeCloseTo(0.5, 2);
    expect(formatHex(parseColor("rgb(10 132 255)")!)).toBe("#0a84ff");
    expect(formatHex(parseColor("rgba(10, 132, 255, 1)")!)).toBe("#0a84ff");
    expect(formatOklch(parseColor("oklch(48% 0.19 262)")!)).toBe("oklch(48% 0.19 262)");
    for (const bad of ["", "blue", "#12", "#ggg", "hsl(0 0% 0%)", "rgb()"]) expect(parseColor(bad)).toBeNull();
  });

  it("round-trips every built-in theme color", () => {
    for (const scheme of ["light", "dark"] as const)
      for (const [name, value] of Object.entries(data.themes[scheme].tokens)) {
        if (!value.startsWith("oklch(")) continue;
        const color = parseColor(value);
        expect(color, `${scheme} ${name}`).not.toBeNull();
        expect(formatOklch(color!), `${scheme} ${name}`).toBe(value);
      }
  });
});

describe("theme maker (@abgin/css/theme)", () => {
  it("derives the same floors as the token build, which uses it for the built-in themes", () => {
    for (const scheme of ["light", "dark"] as const) {
      const theme = createTheme({}, data)[scheme];
      const stored = (data.themes[scheme] as unknown as { floors: unknown }).floors;
      expect(theme.derived.floors, scheme).toEqual(stored);
      expect(theme.derived.problems, scheme).toEqual([]);
    }
  });

  it("with no choices, writes exactly what the built-in themes declare", () => {
    const css = themeCss(createTheme({}, data), { complete: true });
    for (const selector of [LIGHT, DARK]) {
      const made = block(css, selector);
      const built = builtIn(selector);
      expect([...made.keys()].sort(), selector).toEqual([...built.keys()].sort());
      for (const [name, value] of made) {
        const expected = built.get(name) ?? "";
        // The stylesheets are minified: ".6" for "0.6".
        expect(value.replace(/(^|[^\d])0\./g, "$1."), name).toBe(expected);
      }
    }
  });

  it("writes only what changes when the theme takes the place of the built-in ones, and everything for a named theme", () => {
    expect(themeCss(createTheme({}, data))).toBe(
      "/* An Abgin theme with nothing changed yet: it looks like the built-in themes. */\n",
    );
    const theme = createTheme({ primary: "oklch(73.032% 0.19438 147.44)" }, data);
    const light = block(themeCss(theme), LIGHT);
    expect(light.get("--ab-color-primary")).toBe(theme.light.tokens["--ab-color-primary"]);
    expect(light.has("--ab-color-base-100")).toBe(false);
    expect(light.has("color-scheme")).toBe(false);
    // The dark block of a system in dark mode says the same as [data-theme="dark"].
    const css = themeCss(theme);
    expect(block(css, ':root:not([data-theme]), [data-theme="auto"]')).toEqual(block(css, DARK));
    // A named theme says everything a built-in one does, and how much light and shade the color it changes still takes
    // (readable.ts), as a ready-made theme does.
    // Its name follows the device, and -light and -dark hold a mode.
    const brand = themeCss(theme, { name: "brand" });
    const named = block(brand, '[data-theme="brand"], [data-theme="brand-light"]');
    expect(block(brand, '[data-theme="brand"]')).toEqual(block(brand, '[data-theme="brand-dark"]'));
    expect(brand).toContain('  @media (prefers-color-scheme: dark) {\n    [data-theme="brand"] {');
    const shading = [...named.keys()].filter((key) => key.startsWith("--ab-private-shading-"));
    expect(shading).toEqual(["--ab-private-shading-primary"]);
    expect([...named.keys()].filter((key) => !shading.includes(key)).sort()).toEqual([...builtIn(LIGHT).keys()].sort());
  });

  it("writes what a style changes a second time, in both schemes, and drops it where another theme starts", () => {
    const COPY = "--ab-private-theme-";
    const after = (css: string): string => css.slice(css.indexOf("The same values again"));
    const theme = createTheme({ primary: "oklch(62.425% 0.20558 255.49)", roundness: 1.5 }, data);
    const css = themeCss(theme);
    // Only what the theme changes. The share of the text color differs in light only, and dark says its own as well.
    const light = block(after(css), LIGHT);
    const dark = block(after(css), DARK);
    expect([...light.keys()]).toEqual([`${COPY}color-primary`, `${COPY}color-primary-content`, `${COPY}ink-primary`]);
    expect([...dark.keys()]).toEqual([...light.keys()]);
    expect(light.get(`${COPY}color-primary`)).toBe(theme.light.tokens["--ab-color-primary"]);
    expect(light.get(`${COPY}ink-primary`)).toBe("32%");
    expect(dark.get(`${COPY}ink-primary`)).toBe("0%");
    expect(block(after(css), ":where([data-theme])")).toEqual(
      new Map([...light.keys()].map((key) => [key, "initial"])),
    );
    expect(css).toContain(`${COPY}roundness: 1.5;`);
    // A named theme can sit inside any other, so it writes them all.
    const named = block(
      after(themeCss(createTheme({}, data), { name: "brand" })),
      '[data-theme="brand"], [data-theme="brand-light"]',
    );
    expect(named.get(`${COPY}color-base-100`)).toBe(theme.light.tokens["--ab-color-base-100"]);
    expect(named.has(`${COPY}elevation-4`)).toBe(true);
  });

  it("makes a theme that passes every contrast check from any brand color, in light and dark", () => {
    for (const primary of PICKS)
      for (const grays of ["cool", "neutral", "warm", "brand"] as const) {
        const theme = createTheme({ primary, secondary: PICKS.at(-PICKS.indexOf(primary) - 1) ?? "", grays }, data);
        expect(theme.problems, `${primary} ${grays}`).toEqual([]);
        for (const scheme of [theme.light, theme.dark]) {
          const fill = oklchToSrgb(scheme.colors.primary);
          expect(fill.inGamut, `${primary} ${scheme.scheme}`).toBe(true);
          expect(
            contrast(oklchToSrgb(scheme.colors["primary-content"]).rgb, fill.rgb),
            `${primary} ${scheme.scheme} button text`,
          ).toBeGreaterThanOrEqual(4.5);
          expect(scheme.derived.checks.length).toBeGreaterThan(ROLES.length);
        }
      }
  });

  it("keeps the picked color in light, as long as its text can read on it", () => {
    const theme = createTheme({ primary: "oklch(88.491% 0.18051 94.78)" }, data);
    expect(formatHex(theme.light.colors.primary)).toBe("#ffd60a");
    // Dark text on yellow, as on iOS.
    expect(theme.light.colors["primary-content"].l).toBeLessThan(0.5);
    // Pure red can't hold white text at 4.5:1, so it darkens just enough.
    const red = createTheme({ primary: "oklch(62.796% 0.25768 29.23)" }, data).light.colors.primary;
    expect(red.l).toBeLessThan(parseColor("#ff0000")!.l);
    expect(red.l).toBeGreaterThan(0.5);
  });

  it("says when a picked color is too close to the page to stand out", () => {
    expect(createTheme({ primary: "oklch(100% 0 0)" }, data).hints).toEqual([
      expect.stringMatching(/^light: primary is close to the page color .*stand out\.$/),
    ]);
    expect(createTheme({ primary: "oklch(62.425% 0.20558 255.49)" }, data).hints).toEqual([]);
  });

  it("moves the grays to the chosen hue and keeps their lightness", () => {
    const base = (theme: Theme): ReturnType<typeof parseColor> => theme.light.colors["base-100"];
    const cool = base(createTheme({}, data))!;
    const warm = base(createTheme({ grays: "warm" }, data))!;
    const neutral = base(createTheme({ grays: "neutral" }, data))!;
    const brand = base(createTheme({ primary: "oklch(61.489% 0.21292 312.41)", grays: "brand" }, data))!;
    expect(warm.l).toBe(cool.l);
    expect(warm.h).toBe(70);
    expect(neutral.c).toBe(0);
    expect(brand.h).toBeCloseTo(parseColor("#af52de")!.h, 1);
  });

  it("scales corners, spacing, and control sizes, and copies the glass preset", () => {
    const theme = createTheme({ roundness: 1.5, density: "compact", glass: "frosted" }, data);
    expect(theme.globals).toEqual({ "--ab-roundness": "1.5", "--ab-density": "-1" });
    expect(theme.material["--ab-material-opacity"]).toBe(data.material["presets.frosted.opacity"]);
    expect(theme.material["--ab-optics-blur"]).toBe(data.material["presets.frosted.optics.blur"]);
    const plain = createTheme({}, data);
    expect(plain.globals).toEqual({});
    expect(plain.material).toEqual({});
  });

  it("writes CSS that parses, keeps reduced motion and missing blur in charge, and can name the theme", () => {
    const css = themeCss(
      createTheme({ primary: "oklch(73.032% 0.19438 147.44)", glass: "clear", motion: "quick" }, data),
    );
    const { warnings } = transform({ filename: "theme.css", code: Buffer.from(css), errorRecovery: false });
    expect(warnings).toEqual([]);
    expect(css).toMatch(/^\/\*[^*]+\*\/\n@layer abgin\.tokens \{/);
    expect(css).toContain(
      '@media (prefers-reduced-motion: no-preference) {\n    :root:not([data-motion="reduced"]) { --ab-motion-scale: 0.8; }',
    );
    expect(css).toMatch(
      /@supports \(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\) \{\n {4}:root \{\n {6}--ab-material-opacity/,
    );
    expect(themeCss(createTheme({}, data))).not.toContain("--ab-motion-scale");

    const named = themeCss(createTheme({ primary: "oklch(73.032% 0.19438 147.44)" }, data), { name: 'my "brand"' });
    expect(named).toContain('[data-theme="mybrand"] {');
    expect(named).toContain('[data-theme="mybrand-dark"] {\n    color-scheme: dark;');
    expect(named).not.toContain(":root, [data-theme");
  });

  it("refuses a color it can't read, naming the field", () => {
    expect(() => createTheme({ accent: "tomato" }, data)).toThrow(/accent: "tomato" is not a color/);
  });

  it("checks a theme the same way however it was made", () => {
    const colors = createTheme({}, data).light.colors;
    const failing = deriveTheme(
      { ...colors, "base-content": colors["base-200"] },
      {
        minContrast: 4.5,
        textContrast: 7,
        hoverMix: 0.08,
        softMix: 0.16,
        narrow: {},
      },
    );
    expect(failing.problems).toContain(failing.problems.find((p) => p.startsWith("text on base-100:")));
    expect(failing.checks.find((c) => c.what === "text on base-100")?.ratio).toBeLessThan(4.5);
  });
});
