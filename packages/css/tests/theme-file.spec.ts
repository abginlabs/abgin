import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { buildCss } from "../scripts/build.ts";
import {
  contrast,
  formatHex,
  formatOklch,
  inGamut,
  oklchToSrgb,
  parseColor,
  readColor,
  toOklch,
  writeColor,
  writeCssColors,
} from "../src/color.ts";
import {
  checkThemeFile,
  COLOR_KEYS,
  LIMITS,
  LINE_KEYS,
  modesOf,
  remOf,
  resolveThemeFile,
  STYLES,
  themeFileCss,
  themeFileIn,
  writeThemeFile,
  type ThemeFile,
} from "../src/theme-file.ts";
import { ROLES, type TokenData } from "../src/theme.ts";

let data: TokenData;
beforeAll(() => {
  data = JSON.parse(buildCss().files.get("tokens.json") ?? "") as TokenData;
});

const SCHEMA = JSON.parse(readFileSync(join(import.meta.dirname, "..", "theme.schema.json"), "utf8")) as {
  properties: Record<string, unknown>;
  $defs: Record<string, { properties?: Record<string, { minimum?: number; maximum?: number; description?: string }> }>;
};

/** The declarations of the first block whose selector list is exactly `selector`. */
function block(css: string, selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no block ${selector}`);
  const body = css.slice(start + selector.length + 2, css.indexOf("}", start));
  return new Map([...body.matchAll(/([\w-]+):\s*([^;]+);/g)].map((m): [string, string] => [m[1] ?? "", m[2] ?? ""]));
}

/** A color as the theme writes it when it keeps it exactly. */
const exact = (hex: string): string => {
  const color = parseColor(hex);
  if (!color) throw new Error(hex);
  return formatOklch(color);
};

const rgbOf = (color: string): readonly [number, number, number] => {
  const parsed = readColor(color);
  if (!parsed) throw new Error(`no color: ${color}`);
  return oklchToSrgb(parsed).rgb;
};

const problemsOf = (input: unknown): string[] => checkThemeFile(input).problems.map((p) => `${p.path}: ${p.message}`);

describe("the theme file and its schema", () => {
  it("has the same keys in the schema as in the checker", () => {
    expect(Object.keys(SCHEMA.properties).sort()).toEqual(
      [
        "$schema",
        "name",
        "label",
        "native",
        "description",
        "version",
        "default",
        "extends",
        "scheme",
        "light",
        "dark",
        "primaries",
        "styles",
        "radius",
        "size",
        "border",
        "depth",
        "noise",
        "font",
        "motion",
        "glass",
        "field",
      ].sort(),
    );
    expect(Object.keys(SCHEMA.$defs["mode"]?.properties ?? {}).sort()).toEqual(
      [...COLOR_KEYS, ...LINE_KEYS, "ink"].sort(),
    );
    expect(Object.keys((SCHEMA.properties["styles"] as { properties: object }).properties).sort()).toEqual(
      [...STYLES].sort(),
    );
  });

  it("states the same limits in the schema as the checker holds", () => {
    const defs = SCHEMA.$defs;
    expect([defs["depth"]?.["minimum" as never], defs["depth"]?.["maximum" as never]]).toEqual([...LIMITS.depth]);
    expect([defs["noise"]?.["minimum" as never], defs["noise"]?.["maximum" as never]]).toEqual([...LIMITS.noise]);
    const speed = defs["motion"]?.properties?.["speed"];
    expect([speed?.minimum, speed?.maximum]).toEqual([...LIMITS.speed]);
    for (const [group, keys] of [
      ["radius", ["small", "control", "box"]],
      ["size", ["small", "control", "space"]],
    ] as const)
      for (const key of keys) {
        const [min, max] = (LIMITS[group] as Record<string, readonly [number, number]>)[key] ?? [];
        expect(defs[group]?.properties?.[key]?.description, `${group}.${key}`).toContain(
          `From ${String(min)}rem to ${String(max)}rem`,
        );
      }
  });

  it("takes a file with a name and one color", () => {
    expect(problemsOf({ name: "ocean", light: { primary: "oklch(62.425% 0.20558 255.49)" } })).toEqual([]);
    expect(problemsOf({ name: "ocean", extends: "zarin" })).toEqual([]);
    expect(problemsOf({ name: "ocean", dark: { primary: "oklch(70% 0.15 250)" }, light: false })).toEqual([]);
    for (const color of ["oklch(62% 0.19 255)", "oklch(0.62 0.19 255)", "OKLCH(62% 0.19 255 / 0.5)"])
      expect(problemsOf({ name: "ocean", light: { primary: color } }), color).toEqual([]);
  });

  it("takes a color as oklch(), hex or rgb(), and works with it as oklch()", () => {
    // A person's theme may come in any of the three forms (the owner, 2026-12-24).
    for (const color of ["#0a84ff", "#0af", "#0a84ff80", "#0af8", "rgb(10 132 255)", "rgb(10, 132, 255)"])
      expect(problemsOf({ name: "ocean", light: { primary: color } }), color).toEqual([]);
    for (const color of ["rgba(10, 132, 255, 0.5)", "rgb(10 132 255 / 50%)", "rgb(4% 52% 100%)"])
      expect(problemsOf({ name: "ocean", light: { primary: color } }), color).toEqual([]);
    expect(problemsOf({ name: "ocean", light: { primary: "oklch(62% 0.19 255)", separator: "#ccc" } })).toEqual([]);
    // Each form gives the same theme: the CSS is oklch() whichever one it came in.
    const css = (primary: string): string => themeFileCss({ name: "ocean", light: { primary }, dark: false }, data);
    expect(css("rgb(10, 132, 255)")).toBe(css("#0a84ff"));
    expect(css("#0af")).toBe(css("rgb(0 170 255)"));
    expect(css("#0a84ff")).toContain(`--ab-color-primary: ${exact("#0a84ff")};`);
    expect(css("#0a84ff")).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/);
    // A line given as hex is written as oklch() too.
    const line = themeFileCss({ name: "ocean", light: { separator: "#cccccc" }, dark: false }, data);
    expect(line).toContain(
      `--ab-color-separator: ${formatOklch(parseColor("#cccccc") ?? { l: 0, c: 0, h: 0, alpha: 1 })};`,
    );
    // The same color: every pixel comes back as it was.
    const same: Record<string, string> = {
      "#0af": "#00aaff",
      "#00aaff": "#00aaff",
      "#1853c6": "#1853c6",
      "#04d0e7": "#04d0e7",
      "#ffffff": "#ffffff",
      "#000000": "#000000",
    };
    for (const [hex, back] of Object.entries(same))
      expect(formatHex(parseColor(toOklch(hex) ?? "") ?? { l: 0, c: 0, h: 0, alpha: 1 }), hex).toBe(back);
  });

  it("says what is wrong, where, and what is allowed", () => {
    expect(problemsOf("ocean")[0]).toMatch(/^: a theme file is one JSON object/);
    expect(problemsOf({ light: { primary: "oklch(0% 0 0)" } })).toContain(
      'name: is missing: lowercase letters, digits and -, starting with a letter, such as "ocean"',
    );
    expect(problemsOf({ name: "dark", light: { primary: "oklch(0% 0 0)" } })[0]).toMatch(/^name: "dark" is taken/);
    expect(problemsOf({ name: "a-dark", light: { primary: "oklch(0% 0 0)" } })[0]).toMatch(/^name: "a-dark" is taken/);
    expect(problemsOf({ name: "a", light: { primary: "blu" } })).toEqual([
      'light.primary: "blu" is not a color: write it as oklch(), such as "oklch(62% 0.19 255)", as hex, such as "#3b82f6", or as rgb(), such as "rgb(59 130 246)"',
    ]);
    expect(problemsOf({ name: "a", light: { primary: "oklch(0% 0 0)", page: "oklch(100% 0 0)" } })[0]).toMatch(
      /^light\.page: is not a color of a theme: base-100, /,
    );
    expect(problemsOf({ name: "a", light: { primary: "oklch(0% 0 0)", ink: { primary: 2 } } })).toEqual([
      "light.ink.primary: 2 is not a share: a number from 0 to 1",
    ]);
    expect(problemsOf({ name: "a", light: { primary: "oklch(0% 0 0)", separator: "nope 13%" } })[0]).toMatch(
      /^light\.separator: "nope 13%" is not a line: .* such as "primary 13%"/,
    );
    expect(problemsOf({ name: "a", light: {} })).toEqual([
      "light: needs a primary color, or the file names a theme it extends: a theme starts from one of the two",
    ]);
    expect(problemsOf({ name: "a", extends: "zarin", light: false, dark: false })).toContain(
      "light: and dark can't both be false: a theme has at least one mode",
    );
    expect(problemsOf({ name: "a", extends: "zarin", dark: false, scheme: "auto" })).toEqual([
      "scheme: is auto, which needs both modes; this theme has one",
    ]);
    expect(problemsOf({ name: "a", extends: "zarin", colour: "oklch(100% 0 0)" })[0]).toMatch(
      /^colour: is not a key of a theme file; the keys are name, label/,
    );
  });

  it("holds every dial to its range", () => {
    const at = (dials: object): string[] => problemsOf({ name: "a", extends: "zarin", ...dials });
    expect(at({ radius: { control: "9rem" } })).toEqual(['radius.control: "9rem" is out of range: from 0rem to 2rem']);
    expect(at({ radius: { control: "12px", box: 0, small: "0" } })).toEqual([]);
    expect(at({ radius: { round: "1rem" } })).toEqual(["radius.round: is not part of radius: small, control, box"]);
    expect(at({ size: { control: "2.5rem" } })).toEqual([
      'size.control: "2.5rem" is out of range: from 0.2rem to 0.35rem',
    ]);
    expect(at({ size: { space: "big" } })[0]).toMatch(/^size\.space: "big" is not a length: a number with rem or px/);
    expect(at({ border: { width: "0px" } })).toEqual(['border.width: "0px" is out of range: from 1px to 4px']);
    expect(at({ border: { width: "2px", strong: "3px" } })).toEqual([]);
    expect(at({ depth: 3 })).toEqual(["depth: 3 is out of range: a number from 0 to 2, from flat to deep"]);
    expect(at({ noise: -1 })[0]).toMatch(/^noise: -1 is out of range/);
    expect(at({ motion: { speed: 0.5 } })[0]).toMatch(/^motion\.speed: 0\.5 is out of range: a number from 0\.8 to 2/);
    expect(at({ glass: { opacity: 0.55, blur: "12px", saturation: 1.8 } })).toEqual([]);
    expect(at({ glass: { blur: "80px" } })).toEqual(['glass.blur: "80px" is out of range: from 0px to 40px']);
    expect(at({ font: { text: "rounded", title: "Fraunces, serif", code: "mono" } })).toEqual([]);
    expect(at({ font: { "title-weight": 50 } })[0]).toMatch(/^font\.title-weight: 50 is out of range/);
    expect(at({ font: { text: "a;b" } })[0]).toMatch(/^font\.text: "a;b" is not a font/);
    expect(at({ styles: { clay: { depth: 0.2, light: { primary: "oklch(53.076% 0.2178 29.23)" } } } })).toEqual([]);
    expect(at({ styles: { paper: {} } })).toEqual([
      "styles.paper: is not a style: standard, glass, neumorphism, clay, jelly, skeuo",
    ]);
    expect(at({ styles: { clay: { name: "x" } } })[0]).toMatch(
      /^styles\.clay\.name: is not something a style can change/,
    );
    expect(remOf("8px")).toBe(0.5);
  });
});

describe("a theme from a file", () => {
  const css = (file: object, options = {}): string => themeFileCss(file as ThemeFile, data, options);
  const read = (fill: string, text: string): number => {
    const [a, b] = [parseColor(fill), parseColor(text)];
    if (!a || !b) throw new Error("not a color");
    return contrast(oklchToSrgb(a).rgb, oklchToSrgb(b).rgb);
  };

  it("keeps an exact color where its text reads, and works out the rest", () => {
    const theme = resolveThemeFile({ name: "ocean", light: { primary: "oklch(48.046% 0.18931 261.92)" } }, data);
    const light = theme.modes.light;
    expect(light?.values.get("--ab-color-primary")).toBe(exact("oklch(48.046% 0.18931 261.92)"));
    expect(
      read(light?.values.get("--ab-color-primary") ?? "", light?.values.get("--ab-color-primary-content") ?? ""),
    ).toBeGreaterThanOrEqual(4.5);
    expect([...(theme.given.light ?? [])]).toEqual(["primary"]);
    // The dark mode is worked out: lifted to the lightness of the built-in dark colors.
    expect(
      Number(/oklch\(([\d.]+)%/.exec(theme.modes.dark?.values.get("--ab-color-primary") ?? "")?.[1]),
    ).toBeGreaterThanOrEqual(72);
    expect(theme.problems).toEqual([]);
  });

  it("aims higher with a grain, by what the grain takes, and only then", () => {
    const at = (noise: number) =>
      resolveThemeFile({ name: "g", light: { primary: "oklch(55.358% 0.17179 256.36)" }, noise }, data);
    const ratio = (theme: ReturnType<typeof at>, mode: "light" | "dark", role: string): number => {
      const values = theme.modes[mode]?.values;
      return read(values?.get(`--ab-color-${role}`) ?? "", values?.get(`--ab-color-${role}-content`) ?? "");
    };
    // At noise 0 the primary stays as given, a little under 4.84:1.
    expect(at(0).modes.light?.values.get("--ab-color-primary")).toBe(exact("oklch(55.358% 0.17179 256.36)"));
    expect(ratio(at(0), "light", "primary")).toBeLessThan(4.84);
    for (const mode of ["light", "dark"] as const)
      for (const role of ROLES) {
        // Every color, the built-in ones too, keeps 4.5:1 after the grain takes its 7% at noise 1, and 3.5% at 0.5.
        expect(ratio(at(1), mode, role) * (1 - 0.07), `${mode} ${role}`).toBeGreaterThanOrEqual(4.5);
        expect(ratio(at(0.5), mode, role) * (1 - 0.035), `${mode} ${role}`).toBeGreaterThanOrEqual(4.5);
      }
  });

  it("makes readable themes from hard colors", () => {
    for (const primary of [
      "oklch(88.491% 0.18051 94.78)",
      "oklch(100% 0 0)",
      "oklch(26.489% 0.11384 260.91)",
      "oklch(62.796% 0.25768 29.23)",
      "oklch(73.032% 0.19438 147.44)",
    ]) {
      const theme = resolveThemeFile(
        { name: "t", light: { primary, "base-100": "oklch(97.676% 0.01264 86.83)" } },
        data,
      );
      expect(theme.problems, primary).toEqual([]);
      for (const mode of ["light", "dark"] as const) {
        const values = theme.modes[mode]?.values;
        for (const role of ROLES)
          expect(
            read(values?.get(`--ab-color-${role}`) ?? "", values?.get(`--ab-color-${role}-content`) ?? ""),
            `${primary} ${mode} ${role}`,
          ).toBeGreaterThanOrEqual(4.5);
        expect(
          read(values?.get("--ab-color-base-100") ?? "", values?.get("--ab-color-base-content") ?? ""),
        ).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it("leaves what it doesn't set exactly as built in", () => {
    const plain = css({ name: "plain", extends: "light" });
    const light = block(plain, '[data-theme="plain-light"]');
    for (const [key, value] of Object.entries(data.themes.light.tokens)) expect(light.get(key), key).toBe(value);
    expect([...light.keys()].filter((key) => key.startsWith("--ab-private-shading-"))).toEqual([]);
    const one = block(
      css({ name: "one", light: { primary: "oklch(48.046% 0.18931 261.92)" } }),
      '[data-theme="one-light"]',
    );
    for (const role of ROLES.filter((r) => r !== "primary"))
      expect(one.get(`--ab-color-${role}`), role).toBe(data.themes.light.tokens[`--ab-color-${role}`]);
    expect(plain).not.toMatch(/--ab-theme-|--ab-border-width|--ab-motion-scale|::after/);
  });

  it("names its modes, and a one-mode theme writes only that mode", () => {
    // Both modes: the name follows the system, as the built-in themes do, unless the file names a mode.
    const both = css({ name: "ocean", light: { primary: "oklch(48.046% 0.18931 261.92)" } });
    expect(block(both, '[data-theme="ocean"]').get("color-scheme")).toBe("light");
    expect(both).toContain(
      '  @media (prefers-color-scheme: dark) {\n    [data-theme="ocean"] {\n      color-scheme: dark;',
    );
    expect(block(both, '[data-theme="ocean-dark"]').get("color-scheme")).toBe("dark");
    expect(block(both, '[data-theme="ocean-dark"]').get("--ab-private-theme-light")).toBe("ocean-light");
    const light = css({ name: "ocean", scheme: "light", light: { primary: "oklch(48.046% 0.18931 261.92)" } });
    expect(block(light, '[data-theme="ocean-light"], [data-theme="ocean"]').get("color-scheme")).toBe("light");
    expect(light).not.toContain("@media (prefers-color-scheme: dark)");
    expect(block(light, '[data-theme="ocean-dark"]').get("--ab-private-theme-light")).toBe("ocean");
    const paper = css({ name: "paper", dark: false, light: { primary: "oklch(25.196% 0 0)" } });
    expect(paper).not.toContain("color-scheme: dark");
    const only = block(paper, '[data-theme="paper-light"], [data-theme="paper-dark"], [data-theme="paper"]');
    expect([
      only.get("color-scheme"),
      only.get("--ab-private-theme-light"),
      only.get("--ab-private-theme-dark"),
    ]).toEqual(["light", "paper", "none"]);
    expect(modesOf({ name: "paper", dark: false })).toEqual(["light"]);
    const night = css({ name: "night", light: false, dark: { primary: "oklch(72.315% 0.1429 265.38)" } });
    expect(night).not.toContain("color-scheme: light");
    expect(
      block(night, '[data-theme="night-light"], [data-theme="night-dark"], [data-theme="night"]').get(
        "--ab-private-theme-light",
      ),
    ).toBe("none");
  });

  it("follows the system for scheme auto, and takes the place of the built-in themes as the default", () => {
    const auto = css({ name: "brand", scheme: "auto", light: { primary: "oklch(53.13% 0.20153 5.62)" } });
    expect(auto).toContain('  @media (prefers-color-scheme: dark) {\n    [data-theme="brand"] {');
    // As the default it takes the built-in names too: a page with no theme, and "auto", follow the system.
    const def = css({ name: "brand", default: true, light: { primary: "oklch(53.13% 0.20153 5.62)" } });
    expect(def).toContain(
      '  @media (prefers-color-scheme: dark) {\n    [data-theme="brand"], :root:not([data-theme]), [data-theme="auto"] {',
    );
    expect(block(def, '[data-theme="brand-light"], [data-theme="light"]').get("color-scheme")).toBe("light");
    expect(block(def, '[data-theme="brand-dark"], [data-theme="dark"]').get("color-scheme")).toBe("dark");
    // A default that starts light keeps "auto" following the system.
    const light = css({
      name: "brand",
      default: true,
      scheme: "light",
      light: { primary: "oklch(53.13% 0.20153 5.62)" },
    });
    expect(light).toContain('  @media (prefers-color-scheme: dark) {\n    [data-theme="auto"] {');
  });

  it("starts from the theme it extends, and says when it can't", () => {
    const themes = {
      warm: {
        name: "warm",
        light: { primary: "oklch(58.718% 0.13029 56.77)", "base-100": "oklch(98.209% 0.01407 74.43)" },
        radius: { box: "2rem" },
      } as ThemeFile,
    };
    const theme = resolveThemeFile(
      { name: "warmer", extends: "warm", light: { accent: "oklch(63.042% 0.10131 183.03)" } },
      data,
      { themes },
    );
    expect([...(theme.given.light ?? [])].sort()).toEqual(["accent", "base-100", "primary"]);
    expect(theme.file.radius?.box).toBe("2rem");
    expect(theme.file.label).toBeUndefined();
    expect(() => resolveThemeFile({ name: "a", extends: "nope" }, data, { themes })).toThrow(
      /"nope" is not a theme here/,
    );
    const loop = { b: { name: "b", extends: "c" } as ThemeFile, c: { name: "c", extends: "b" } as ThemeFile };
    expect(() => resolveThemeFile({ name: "a", extends: "b" }, data, { themes: loop })).toThrow(/goes in a circle/);
  });

  it("writes its dials once for both modes", () => {
    const out = css({
      name: "dials",
      light: { primary: "oklch(48.046% 0.18931 261.92)" },
      radius: { small: "2px", control: "0.75rem", box: "1.5rem" },
      size: { small: "0.3rem", control: "0.275rem", space: "0.3rem" },
      border: { width: "2px", strong: "3px" },
      depth: 1.5,
      noise: 0.4,
      font: {
        text: "rounded",
        title: "serif",
        code: "Fira Code, monospace",
        "small-title": "text",
        "title-weight": 400,
      },
      motion: { speed: 1.25 },
      glass: { opacity: 0.7, blur: "20px", saturation: 1.4 },
    });
    const dials = block(out, '[data-theme="dials-light"], [data-theme="dials-dark"], [data-theme="dials"]');
    expect(Object.fromEntries(dials)).toMatchObject({
      "--ab-theme-radius-small": "0.125rem",
      "--ab-theme-radius-control": "0.75rem",
      "--ab-theme-radius-box": "1.5rem",
      "--ab-theme-size-small": "0.3rem",
      "--ab-theme-size-control": "0.275rem",
      "--ab-theme-space": "0.3rem",
      "--ab-border-width": "2px",
      "--ab-border-width-strong": "3px",
      "--ab-theme-depth": "1.5",
      "--ab-theme-noise": "0.4",
      "--ab-theme-font-code": "Fira Code, monospace",
      "--ab-theme-font-small-title": "var(--ab-theme-font-text, inherit)",
      "--ab-theme-weight-title": "400",
    });
    // The weight is the title font's: small titles with a font of their own keep their weight, others take it too.
    expect(dials.has("--ab-theme-weight-small-title")).toBe(false);
    expect(css({ name: "one", light: {}, font: { "title-weight": 300 } })).toContain(
      "--ab-theme-weight-small-title: 300",
    );
    expect(dials.get("--ab-theme-font-text")).toMatch(/^"Abgin Nunito", Nunito, ui-rounded/);
    // Standard's shadows with the depth: each color half as strong again.
    expect(block(out, '[data-theme="dials-light"]').get("--ab-elevation-1")).toBe(
      "0px 1px 2px 0px oklch(20% 0.02 255 / 0.12)",
    );
    expect(out).toContain("--ab-motion-scale: 0.8;");
    expect(out).toMatch(
      /@supports \(backdrop-filter: blur\(1px\)\)[^@]*--ab-material-opacity: 0\.7;\s*--ab-material-blur: 20px;\s*--ab-material-saturation: 1\.4;/,
    );
    expect(out).toMatch(/@media not \(forced-colors: active\) \{\s*:root\[data-theme="dials-light"\]::after/);
    // Another theme inside drops all of it.
    expect(block(out, ':where([data-theme]:not([data-theme="tint"]))').get("--ab-theme-radius-control")).toBe(
      "initial",
    );
  });

  it("picks the look of the fields: the values a field-* class gives, and each style's own material", () => {
    const out = css({
      name: "line",
      light: { primary: "oklch(55% 0.2 262)" },
      field: "underline",
      styles: { neumorphism: { field: "filled" } },
    });
    const scope = block(out, '[data-theme="line-light"], [data-theme="line-dark"], [data-theme="line"]');
    expect(scope.get("--ab-field-line")).toBe("1");
    expect(scope.get("--ab-field-fill")).toBe("transparent");
    const clay = [...out.matchAll(/\[data-style="clay"\][^{]*\{([^}]*)\}/g)].map((m) => m[1]).join("");
    expect(clay).toContain("--ab-field-groove: linear-gradient(var(--ab-field-rule) 0 1.5px, var(--cl-groove) 3px");
    // Neumorphism wears a look of its own: the whole of it, from the block every look starts from.
    const neu = [...out.matchAll(/\[data-style="neumorphism"\][^{]*\{([^}]*)\}/g)].map((m) => m[1]).join("");
    expect(neu).toContain("--ab-field-fill: var(--nm-bottom);");
    expect(neu).toContain("--ab-field-share: 0;");
    // Another theme inside starts from the box again.
    expect(block(out, ':where([data-theme]:not([data-theme="tint"]))').get("--ab-field-line")).toBe("initial");
    // Left out, or box, it writes nothing about fields.
    const plain = { name: "plain", light: { primary: "oklch(55% 0.2 262)" } };
    expect(css(plain)).not.toContain("--ab-field-");
    expect(css({ ...plain, field: "box" })).toBe(css(plain));
    expect(problemsOf({ name: "a", light: { primary: "oklch(55% 0.2 262)" }, field: "round" })).toEqual([
      'field: "round" is not a look of the fields: box, filled, outline, underline, ghost, solo, solo-filled, solo-inverted',
    ]);
    expect(
      problemsOf({ name: "a", light: { primary: "oklch(55% 0.2 262)" }, styles: { glass: { field: "line" } } })[0],
    ).toMatch(/^styles\.glass\.field: "line" is not a look of the fields/);
  });

  it("keeps the looks of the fields as the stylesheets of field.css and the styles say", () => {
    expect(() =>
      execFileSync(process.execPath, ["tools/field-looks.ts"], { cwd: join(import.meta.dirname, "../../..") }),
    ).not.toThrow();
  });

  it("dresses one style differently, and leaves out a style that carries the theme itself", () => {
    const file = {
      name: "duo",
      light: { primary: "oklch(48.046% 0.18931 261.92)" },
      styles: { clay: { light: { primary: "oklch(48.155% 0.20193 285.26)" }, radius: { box: "2rem" } } },
    };
    const out = css(file);
    const clay = block(
      out,
      '[data-style="clay"][data-theme="duo-light"], [data-style="clay"] [data-theme="duo-light"]:not(:where([data-style])), [data-theme="duo-light"] [data-style="clay"]',
    );
    expect(clay.get("--ab-color-primary")).toBe(exact("oklch(48.155% 0.20193 285.26)"));
    expect(clay.has("--ab-color-secondary")).toBe(false);
    // The theme's own name follows the system: Clay's light colors only while the system is light.
    expect(out).toContain(
      '  @media not (prefers-color-scheme: dark) {\n    [data-style="clay"][data-theme="duo"], [data-style="clay"] [data-theme="duo"]:not(:where([data-style])), [data-theme="duo"] [data-style="clay"] {\n      --ab-color-primary: ' +
        exact("oklch(48.155% 0.20193 285.26)"),
    );
    expect(out).toContain('  @media (prefers-color-scheme: dark) {\n    [data-style="clay"][data-theme="duo"]');
    expect(out).toContain("--ab-theme-radius-box: 2rem;");
    expect(css(file, { skipStyles: ["clay"] })).not.toContain('[data-style="clay"]');
  });
});

describe("the styles keep their own floors", () => {
  const style = (name: string): string =>
    readFileSync(join(import.meta.dirname, "..", "..", "styles", "src", name, `${name}.css`), "utf8");

  it("keeps Clay and Jelly from going square, and Neumorphism and Clay from going flat", () => {
    for (const name of ["clay", "jelly"]) expect(style(name), name).toContain("--ab-style-radius-floor: 0.5;");
    expect(style("neumorphism")).toContain("--nm-strength: clamp(0.4, var(--ab-theme-depth, 1), 2);");
    expect(style("clay")).toContain("--cl-strength: clamp(0.4, var(--ab-theme-depth, 1), 2);");
    const tokens = buildCss().files.get("tokens.css") ?? "";
    expect(tokens).toContain(
      "--ab-radius-control: calc(max(var(--ab-theme-radius-control, .5rem), .5rem * var(--ab-style-radius-floor, 0)) * var(--ab-roundness, 1));",
    );
  });
});

describe("the ready-made themes", () => {
  const dir = join(import.meta.dirname, "..", "themes");
  const files = readdirSync(dir).filter((name) => name.endsWith(".theme.json"));

  it("are theme files the checker takes, each with both modes complete", () => {
    expect(files.length).toBe(19);
    for (const name of files) {
      const { file, problems } = checkThemeFile(JSON.parse(readFileSync(join(dir, name), "utf8")));
      expect(problems, name).toEqual([]);
      for (const mode of ["light", "dark"] as const) {
        const colors = file?.[mode];
        expect(
          Object.keys(colors || {}).filter((key) => (COLOR_KEYS as readonly string[]).includes(key)).length,
          `${name} ${mode}`,
        ).toBe(24);
      }
    }
  });

  it("are a start for a theme of your own", () => {
    const themes = Object.fromEntries(
      files.map((name) => [
        name.slice(0, -".theme.json".length),
        JSON.parse(readFileSync(join(dir, name), "utf8")) as ThemeFile,
      ]),
    );
    const theme = resolveThemeFile({ name: "my-sadaf", extends: "sadaf", radius: { box: "1.5rem" } }, data, { themes });
    expect(theme.problems).toEqual([]);
    expect(theme.styles.clay?.light?.values.get("--ab-color-primary")).toBeDefined();
    expect(themeFileCss({ name: "my-sadaf", extends: "sadaf" }, data, { themes, skipStyles: ["clay"] })).not.toContain(
      '[data-style="clay"]',
    );
  });
});

describe("colors in and out as oklch(), hex or rgb()", () => {
  it("reads each form, and refuses what is not one, or out of its range", () => {
    const same = (a: string, b: string): void => {
      expect(formatOklch(readColor(a) ?? { l: 0, c: 0, h: 0, alpha: 0 }), a).toBe(
        formatOklch(readColor(b) ?? { l: 1, c: 0, h: 0, alpha: 0 }),
      );
    };
    same("#0af", "#00aaff");
    same("#0af8", "#00aaff88");
    same("rgb(0, 170, 255)", "#00aaff");
    same("rgba(0, 170, 255, 0.5)", "rgb(0 170 255 / 50%)");
    same("rgb(0% 66.667% 100%)", "#00aaff");
    same("RGB(0 170 255)", "#00AAFF");
    same("oklch(0.62 0.19 255deg / 0.5)", "oklch(62% 0.19 255 / 0.5)");
    for (const wrong of [
      "red",
      "#12345",
      "#ggg",
      "hsl(0 0% 0%)",
      "rgb(256 0 0)",
      "rgb(10 20)",
      "rgb(10% 20 30)",
      "rgb(10 20 30 / 2)",
      "rgb(10, 20 30)",
      "oklch(120% 0.1 20)",
      "oklch(62%, 0.19, 255)",
      "",
    ])
      expect(readColor(wrong), wrong).toBeNull();
  });

  it("goes from hex to oklch() and back to the same hex, every byte, alpha included", () => {
    for (const hex of [
      "#000000",
      "#ffffff",
      "#0a84ff",
      "#ff0000",
      "#00ff00",
      "#0000ff",
      "#ffff00",
      "#808080",
      "#123456",
    ]) {
      const there = readColor(toOklch(hex) ?? "");
      expect(there && writeColor(there, "hex"), hex).toEqual({ text: hex, moved: false });
    }
    // Every grey, and a sweep of colors: none moves.
    for (let v = 0; v < 256; v += 5) {
      const hex = `#${v.toString(16).padStart(2, "0").repeat(3)}`;
      expect(writeColor(readColor(toOklch(hex) ?? "") ?? { l: 0, c: 0, h: 0, alpha: 1 }, "hex").text, hex).toBe(hex);
    }
    expect(writeColor(readColor("#0a84ff80") ?? { l: 0, c: 0, h: 0, alpha: 1 }, "hex").text).toBe("#0a84ff80");
    expect(writeColor(readColor("rgb(10 132 255 / 0.25)") ?? { l: 0, c: 0, h: 0, alpha: 1 }, "rgb").text).toBe(
      "rgb(10 132 255 / 0.25)",
    );
    expect(writeColor(readColor("oklch(62% 0.19 255 / 0.5)") ?? { l: 0, c: 0, h: 0, alpha: 1 }, "oklch").text).toBe(
      "oklch(62% 0.19 255 / 0.5)",
    );
  });

  it("brings a color outside sRGB in by its chroma, at the same lightness and hue, and says so", () => {
    for (const wide of ["oklch(70% 0.35 145)", "oklch(60% 0.3 30)", "oklch(90% 0.25 100)", "oklch(45% 0.33 265)"]) {
      const color = readColor(wide) ?? { l: 0, c: 0, h: 0, alpha: 1 };
      expect(inGamut(color), wide).toBe(false);
      const written = writeColor(color, "rgb");
      expect(written.moved, wide).toBe(true);
      const back = readColor(written.text) ?? { l: 0, c: 0, h: 0, alpha: 1 };
      // Lightness and hue stay, within what 8 bits a channel can say; only chroma goes.
      expect(Math.abs(back.l - color.l), wide).toBeLessThan(0.01);
      expect(Math.abs(((back.h - color.h + 540) % 360) - 180), wide).toBeLessThan(2.5);
      expect(back.c, wide).toBeLessThan(color.c);
    }
    // The edges: black, white, and a color already at the gamut's edge stay where they are.
    for (const edge of ["oklch(0% 0 0)", "oklch(100% 0 0)", toOklch("#ff0000") ?? ""])
      expect(writeColor(readColor(edge) ?? { l: 0, c: 0, h: 0, alpha: 1 }, "hex").moved, edge).toBe(false);
  });

  it("writes a whole stylesheet in a form, keeps formulas, notes what moved, and checks the text on each color", () => {
    const css = `:root {
  --ab-color-primary: oklch(70% 0.35 145);
  --ab-color-primary-content: oklch(98% 0.01 145);
  --ab-color-secondary: oklch(62.425% 0.20558 255.49);
  --ab-shadow: 0 1px 2px oklch(20% 0 0 / 0.2);
  --ab-line: color-mix(in oklch, var(--ab-color-primary) 13%, transparent);
  --ab-from: oklch(from var(--ab-color-primary) l c h / 0.5);
}
`;
    const hex = writeCssColors(css, "hex");
    expect(hex.css).not.toMatch(/oklch\((?!from)/);
    expect(hex.css).toContain("--ab-color-secondary: #0a84ff;");
    expect(hex.css).toContain("--ab-shadow: 0 1px 2px #16161633;");
    expect(hex.css).toContain("--ab-line: color-mix(in oklch, var(--ab-color-primary) 13%, transparent);");
    expect(hex.css).toContain("--ab-from: oklch(from var(--ab-color-primary) l c h / 0.5);");
    expect(hex.moved.map((note) => [note.at, note.from, note.to.charAt(0)])).toEqual([
      ["--ab-color-primary", "oklch(70% 0.35 145)", "#"],
    ]);
    expect(hex.formulas).toEqual(["--ab-line", "--ab-from"]);
    for (const note of hex.unreadable) expect(note.ratio).toBeLessThan(4.5);
    const kept = writeCssColors(css, "oklch");
    expect([kept.css, kept.moved]).toEqual([css, []]);
    expect(writeCssColors(css, "rgb").css).toContain("--ab-color-secondary: rgb(10 132 255);");
  });

  it("keeps the page colors inside sRGB, and leaves a wide brand color as it is", () => {
    const css = themeFileCss(
      {
        name: "berry",
        light: {
          "base-100": "oklch(98.2% 0.02 12)",
          "base-200": "oklch(95% 0.034 12)",
          primary: "oklch(70% 0.35 145)",
        },
      },
      data,
    );
    for (const key of ["base-100", "base-200", "base-300"]) {
      const color = readColor(new RegExp(`--ab-color-${key}: ([^;]+);`).exec(css)?.[1] ?? "");
      expect(color && inGamut(color), key).toBe(true);
    }
    expect(css).toContain("--ab-color-primary: oklch(70% 0.35 145);");
  });

  it("gives a part of the page another main color, checked in both modes, and says when a name or a color is wrong", () => {
    const file: ThemeFile = {
      name: "shop",
      light: { primary: "oklch(50% 0.2 260)" },
      primaries: { amber: "#f5b301", moss: { light: "oklch(48% 0.12 140)", dark: "oklch(80% 0.17 135)" } },
    };
    const css = themeFileCss(file, data);
    const amber = block(css, '[data-primary="amber"]');
    const sides = (value = ""): string[] => value.match(/oklch\([^)]*\)/g) ?? [];
    const [fill] = sides(amber.get("--ab-color-primary"));
    const texts = sides(amber.get("--ab-color-primary-content"));
    expect(texts).toHaveLength(2);
    for (const text of texts)
      expect(contrast(rgbOf(text), rgbOf(fill ?? "")), `${text} on ${fill ?? ""}`).toBeGreaterThanOrEqual(4.5);
    expect(block(css, '[data-primary="moss"]').get("--ab-color-primary")).toBe(
      "light-dark(oklch(48% 0.12 140), oklch(80% 0.17 135))",
    );
    // As text it takes as much of the ink as a theme with this main color does.
    const whole = resolveThemeFile({ name: "amber", light: { primary: "#f5b301" } }, data).modes.light;
    expect(amber.get("--ab-private-ink-primary")).toContain(whole?.values.get("--ab-private-ink-primary") ?? "none");
    expect(problemsOf({ ...file, primaries: { Amber: "red" } })).toHaveLength(2);
    expect(problemsOf({ ...file, primaries: { amber: { night: "#f5b301" } } })[0]).toContain("primaries.amber.night");
  });

  it("keeps the focus ring apart from the red of a mistake when the main color is red", () => {
    const focus = (primary: string): number =>
      readColor(
        block(themeFileCss({ name: "a", light: { primary } }, data), '[data-theme="a-light"]').get(
          "--ab-color-focus",
        ) ?? "",
      )?.c ?? 1;
    expect(focus("oklch(57% 0.195 29)")).toBeLessThan(0.02);
    expect(focus("oklch(57% 0.195 60)")).toBeGreaterThan(0.05);
  });

  it("gives a field in use a soft gray frame when the main color is near black", () => {
    const frame = (primary: string) =>
      readColor(
        block(themeFileCss({ name: "a", light: { primary } }, data), '[data-theme="a-light"]').get(
          "--ab-private-theme-field-focus",
        ) ?? "",
      );
    expect(frame("oklch(20% 0.01 280)")?.l).toBeGreaterThan(0.55);
    expect(frame("oklch(57% 0.195 262)")).toBeFalsy();
  });

  it("writes a theme file's CSS, and the file itself, in a form", () => {
    const file: ThemeFile = { name: "ocean", light: { primary: "#0a84ff", accent: "oklch(70% 0.35 145)" } };
    const written = writeThemeFile(file, data, { format: "hex" });
    expect(written.css).toBe(themeFileCss(file, data, { format: "hex" }));
    expect(written.css).not.toMatch(/oklch\((?!from)/);
    expect(written.moved.map((note) => note.from)).toContain("oklch(70% 0.35 145)");
    expect(themeFileCss(file, data)).not.toMatch(/#[0-9a-f]{3,8}\b/);
    const asRgb = themeFileIn(file, "rgb");
    const light = asRgb.file.light || {};
    expect([light.primary, light.accent?.slice(0, 4)]).toEqual(["rgb(10 132 255)", "rgb("]);
    expect(asRgb.moved.map((note) => [note.at, note.from, note.to.slice(0, 4)])).toEqual([
      ["light.accent", "oklch(70% 0.35 145)", "rgb("],
    ]);
    expect(checkThemeFile(asRgb.file).problems).toEqual([]);
    const asOklch = themeFileIn({ ...file, light: { ...file.light, separator: "primary 13%" } }, "oklch");
    const kept = asOklch.file.light || {};
    expect([kept.primary, kept.separator]).toEqual([exact("#0a84ff"), "primary 13%"]);
  });
});
