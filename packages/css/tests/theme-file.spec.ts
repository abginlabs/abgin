import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { buildCss } from "../scripts/build.ts";
import { contrast, formatOklch, oklchToSrgb, parseColor } from "../src/color.ts";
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
        "styles",
        "radius",
        "size",
        "border",
        "depth",
        "noise",
        "font",
        "motion",
        "glass",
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
    expect(problemsOf({ name: "ocean", light: { primary: "#0a84ff" } })).toEqual([]);
    expect(problemsOf({ name: "ocean", extends: "zarin" })).toEqual([]);
    expect(problemsOf({ name: "ocean", dark: { primary: "oklch(70% 0.15 250)" }, light: false })).toEqual([]);
    for (const color of ["#0af", "#0af8", "#00aaff", "#00aaff80", "rgb(0 170 255)", "rgba(0, 170, 255, 0.5)"])
      expect(problemsOf({ name: "ocean", light: { primary: color } }), color).toEqual([]);
  });

  it("says what is wrong, where, and what is allowed", () => {
    expect(problemsOf("ocean")[0]).toMatch(/^: a theme file is one JSON object/);
    expect(problemsOf({ light: { primary: "#000" } })).toContain(
      'name: is missing: lowercase letters, digits and -, starting with a letter, such as "ocean"',
    );
    expect(problemsOf({ name: "dark", light: { primary: "#000" } })[0]).toMatch(/^name: "dark" is taken/);
    expect(problemsOf({ name: "a-dark", light: { primary: "#000" } })[0]).toMatch(/^name: "a-dark" is taken/);
    expect(problemsOf({ name: "a", light: { primary: "blu" } })).toEqual([
      'light.primary: "blu" is not a color: use hex (#0a84ff), rgb() or oklch()',
    ]);
    expect(problemsOf({ name: "a", light: { primary: "#000", page: "#fff" } })[0]).toMatch(
      /^light\.page: is not a color of a theme: base-100, /,
    );
    expect(problemsOf({ name: "a", light: { primary: "#000", ink: { primary: 2 } } })).toEqual([
      "light.ink.primary: 2 is not a share: a number from 0 to 1",
    ]);
    expect(problemsOf({ name: "a", light: { primary: "#000", separator: "nope 13%" } })[0]).toMatch(
      /^light\.separator: "nope 13%" is not a color: .* such as "primary 13%"/,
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
    expect(problemsOf({ name: "a", extends: "zarin", colour: "#fff" })[0]).toMatch(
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
    expect(at({ font: { text: "a;b" } })[0]).toMatch(/^font\.text: "a;b" is not a font/);
    expect(at({ styles: { clay: { depth: 0.2, light: { primary: "#c00" } } } })).toEqual([]);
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
    const theme = resolveThemeFile({ name: "ocean", light: { primary: "#1853c6" } }, data);
    const light = theme.modes.light;
    expect(light?.values.get("--ab-color-primary")).toBe(exact("#1853c6"));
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

  it("makes readable themes from hard colors", () => {
    for (const primary of ["#ffd60a", "#ffffff", "#001f5b", "#ff0000", "#34c759"]) {
      const theme = resolveThemeFile({ name: "t", light: { primary, "base-100": "#fbf7ee" } }, data);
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
    const one = block(css({ name: "one", light: { primary: "#1853c6" } }), '[data-theme="one-light"]');
    for (const role of ROLES.filter((r) => r !== "primary"))
      expect(one.get(`--ab-color-${role}`), role).toBe(data.themes.light.tokens[`--ab-color-${role}`]);
    expect(plain).not.toMatch(/--ab-theme-|--ab-border-width|--ab-motion-scale|::after/);
  });

  it("names its modes, and a one-mode theme writes only that mode", () => {
    // Both modes: the name follows the system, as the built-in themes do, unless the file names a mode.
    const both = css({ name: "ocean", light: { primary: "#1853c6" } });
    expect(block(both, '[data-theme="ocean"]').get("color-scheme")).toBe("light");
    expect(both).toContain(
      '  @media (prefers-color-scheme: dark) {\n    [data-theme="ocean"] {\n      color-scheme: dark;',
    );
    expect(block(both, '[data-theme="ocean-dark"]').get("color-scheme")).toBe("dark");
    expect(block(both, '[data-theme="ocean-dark"]').get("--ab-private-theme-light")).toBe("ocean-light");
    const light = css({ name: "ocean", scheme: "light", light: { primary: "#1853c6" } });
    expect(block(light, '[data-theme="ocean-light"], [data-theme="ocean"]').get("color-scheme")).toBe("light");
    expect(light).not.toContain("@media (prefers-color-scheme: dark)");
    expect(block(light, '[data-theme="ocean-dark"]').get("--ab-private-theme-light")).toBe("ocean");
    const paper = css({ name: "paper", dark: false, light: { primary: "#222222" } });
    expect(paper).not.toContain("color-scheme: dark");
    const only = block(paper, '[data-theme="paper-light"], [data-theme="paper-dark"], [data-theme="paper"]');
    expect([
      only.get("color-scheme"),
      only.get("--ab-private-theme-light"),
      only.get("--ab-private-theme-dark"),
    ]).toEqual(["light", "paper", "none"]);
    expect(modesOf({ name: "paper", dark: false })).toEqual(["light"]);
    const night = css({ name: "night", light: false, dark: { primary: "#7aa2ff" } });
    expect(night).not.toContain("color-scheme: light");
    expect(
      block(night, '[data-theme="night-light"], [data-theme="night-dark"], [data-theme="night"]').get(
        "--ab-private-theme-light",
      ),
    ).toBe("none");
  });

  it("follows the system for scheme auto, and takes the place of the built-in themes as the default", () => {
    const auto = css({ name: "brand", scheme: "auto", light: { primary: "#c2185b" } });
    expect(auto).toContain('  @media (prefers-color-scheme: dark) {\n    [data-theme="brand"] {');
    // As the default it takes the built-in names too: a page with no theme, and "auto", follow the system.
    const def = css({ name: "brand", default: true, light: { primary: "#c2185b" } });
    expect(def).toContain(
      '  @media (prefers-color-scheme: dark) {\n    [data-theme="brand"], :root:not([data-theme]), [data-theme="auto"] {',
    );
    expect(block(def, '[data-theme="brand-light"], [data-theme="light"]').get("color-scheme")).toBe("light");
    expect(block(def, '[data-theme="brand-dark"], [data-theme="dark"]').get("color-scheme")).toBe("dark");
    // A default that starts light keeps "auto" following the system.
    const light = css({ name: "brand", default: true, scheme: "light", light: { primary: "#c2185b" } });
    expect(light).toContain('  @media (prefers-color-scheme: dark) {\n    [data-theme="auto"] {');
  });

  it("starts from the theme it extends, and says when it can't", () => {
    const themes = {
      warm: {
        name: "warm",
        light: { primary: "#b5651d", "base-100": "#fff8ef" },
        radius: { box: "2rem" },
      } as ThemeFile,
    };
    const theme = resolveThemeFile({ name: "warmer", extends: "warm", light: { accent: "#2a9d8f" } }, data, { themes });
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
      light: { primary: "#1853c6" },
      radius: { small: "2px", control: "0.75rem", box: "1.5rem" },
      size: { small: "0.3rem", control: "0.275rem", space: "0.3rem" },
      border: { width: "2px", strong: "3px" },
      depth: 1.5,
      noise: 0.4,
      font: { text: "rounded", title: "serif", code: "Fira Code, monospace" },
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
    });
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
    expect(block(out, ":where([data-theme])").get("--ab-theme-radius-control")).toBe("initial");
  });

  it("dresses one style differently, and leaves out a style that carries the theme itself", () => {
    const file = {
      name: "duo",
      light: { primary: "#1853c6" },
      styles: { clay: { light: { primary: "#5a3ec8" }, radius: { box: "2rem" } } },
    };
    const out = css(file);
    const clay = block(
      out,
      '[data-style="clay"][data-theme="duo-light"], [data-style="clay"] [data-theme="duo-light"], [data-theme="duo-light"] [data-style="clay"]',
    );
    expect(clay.get("--ab-color-primary")).toBe(exact("#5a3ec8"));
    expect(clay.has("--ab-color-secondary")).toBe(false);
    // The theme's own name follows the system: Clay's light colors only while the system is light.
    expect(out).toContain(
      '  @media not (prefers-color-scheme: dark) {\n    [data-style="clay"][data-theme="duo"], [data-style="clay"] [data-theme="duo"], [data-theme="duo"] [data-style="clay"] {\n      --ab-color-primary: ' +
        exact("#5a3ec8"),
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

describe("the ways in", () => {
  it("builds a theme file from its path, and says what is wrong in one", async () => {
    const { buildTheme, ThemeFileError } = await import("../src/theme-build.ts");
    const dir = mkdtempSync(join(tmpdir(), "abgin-theme-"));
    const good = join(dir, "brand.theme.json");
    writeFileSync(good, JSON.stringify({ name: "brand", extends: "zarin", light: { accent: "#2a9d8f" } }));
    expect(buildTheme(good)).toMatch(/^\/\* brand: data-theme="brand", "brand-light" and "brand-dark"/);
    const bad = join(dir, "bad.theme.json");
    writeFileSync(bad, JSON.stringify({ name: "Brand", light: { primary: "blu" } }));
    expect(() => buildTheme(bad)).toThrow(ThemeFileError);
    expect(() => buildTheme(bad)).toThrow(
      /bad\.theme\.json has 2 problems:\n- name: .*\n- light\.primary: "blu" is not a color/,
    );
    writeFileSync(bad, "{ name: ");
    expect(() => buildTheme(bad)).toThrow(/is not JSON/);
    expect(() => buildTheme({ name: "a", extends: "nope" })).toThrow(/extends: "nope" is not a theme here/);
  });

  it("is a command", () => {
    const dir = mkdtempSync(join(tmpdir(), "abgin-theme-"));
    const file = join(dir, "brand.theme.json");
    writeFileSync(file, JSON.stringify({ name: "brand", light: { primary: "#1853c6" } }));
    const bin = join(import.meta.dirname, "..", "bin", "abgin-theme.js");
    const run = (...args: string[]) => spawnSync(process.execPath, [bin, ...args], { encoding: "utf8" });
    expect(run(file, "--check").stdout).toContain("good");
    expect(run(file, "-o", join(dir, "brand.css")).status).toBe(0);
    expect(readFileSync(join(dir, "brand.css"), "utf8")).toContain('[data-theme="brand-dark"]');
    writeFileSync(file, JSON.stringify({ name: "brand", depth: 9, extends: "zarin" }));
    const failed = run(file);
    expect([failed.status, failed.stderr]).toEqual([1, expect.stringContaining("depth: 9 is out of range")]);
  });
});
