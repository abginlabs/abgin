// Builds @abgin/css (BUILD_AND_DISTRIBUTION.md section 3): validates the token source, generates the CSS
// entry points and the surface manifest, and runs every file through Lightning CSS for the release targets.
// Usage: node scripts/build.ts (from packages/css). Fails on any token, contrast, gamut, or CSS error.

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import browserslist from "browserslist";
import { browserslistToTargets, transform } from "lightningcss";
import { oklchToSrgb, type Oklch } from "./color.ts";
import { classesOf, expand, isOwn, publish, SEMANTIC_ROLES, validate, type Component } from "./components.ts";
import type { ClassManifest } from "../src/select.ts";
import {
  BORDER_STRONG,
  DENSITY_STEP,
  deriveTheme,
  derivedDeclarations,
  glassDeclarations,
  INKED_ROLES,
  MUTED,
  narrowDeclarations,
  ROLES,
  type ColorName,
  type DerivedTheme,
  type ThemeColors,
  type ThemeRules,
} from "../src/theme.ts";
import { keptName } from "../src/kept.ts";
import {
  hostsMaterial,
  manifest,
  materialSurfaces,
  nestedSurfaceCss,
  type ComponentMeta,
  type SurfaceEntry,
  type SurfaceRole,
} from "./surfaces.ts";
import {
  cssName,
  cssValue,
  readTokenFile,
  resolveTokens,
  seconds,
  springEasing,
  type ColorValue,
  type Token,
  type TokenSet,
} from "./tokens.ts";
import { familyCss, readFamilies, type ThemeFamily } from "./themes.ts";
import { freeOf, pseudoUse } from "./pseudo.ts";

export const LAYERS = "@layer abgin.reset, abgin.tokens, abgin.base, abgin.components, abgin.design, abgin.utilities;";
/** Standard-design targets (D-24); the release date is added when a release is cut (Phase 13). */
export const TARGET_QUERY = "baseline widely available with downstream";
export const OPTIONAL_STYLESHEETS = ["prose.css", "type.css", "background.css", "third-party/tinymce.css"] as const;
export { SEMANTIC_ROLES } from "./components.ts";
const THEMES = ["light", "dark"] as const;
const PRESET_PARAMS = ["opacity", "blur", "saturation", "brightness", "dim", "contrast", "edge-strength"] as const;
/** Presets whose floors are derived over the backdrop range their own filter leaves (the vivid material). */
export const NARROW_PRESETS = ["vivid"] as const;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const TOKENS = join(ROOT, "tokens");

/** A built-in theme: its tokens, and the floors and text shares derived from its colors (src/theme.ts). */
export interface ThemeTokens extends DerivedTheme {
  name: string;
  tokens: TokenSet;
}

export interface TokenModel {
  system: TokenSet;
  material: TokenSet;
  themes: ThemeTokens[];
  /** The other themes, light with dark (scripts/themes.ts). */
  families: ThemeFamily[];
  /** What the themes are checked and derived with (src/theme.ts). */
  rules: ThemeRules;
}

function oklch(token: Token): Oklch {
  const v = token.value as ColorValue;
  return { l: v.components[0], c: v.components[1], h: v.components[2], alpha: v.alpha ?? 1 };
}
/** The colors a theme is checked with, by their names in src/theme.ts. */
function colorsOf(tokens: TokenSet): ThemeColors {
  const paths: Record<ColorName, string> = {
    ...(Object.fromEntries(
      ROLES.flatMap((role) => [
        [role, `color.${role}`],
        [`${role}-content`, `color.${role}-content`],
      ]),
    ) as Record<
      Exclude<ColorName, "base-100" | "base-200" | "base-300" | "base-content" | "tint" | "focus" | "halo">,
      string
    >),
    "base-100": "color.base-100",
    "base-200": "color.base-200",
    "base-300": "color.base-300",
    "base-content": "color.base-content",
    tint: "material.tint",
    focus: "color.focus",
    halo: "focus.halo",
  };
  return Object.fromEntries(
    Object.entries(paths).map(([name, path]) => [name, oklch(get(tokens, path))]),
  ) as ThemeColors;
}
function get(set: TokenSet, path: string): Token {
  const token = set.get(path);
  if (!token) throw new Error(`missing token ${path}`);
  return token;
}

/** Loads and validates every token file; throws with every problem found. */
export function loadTokens(): TokenModel {
  const reference = readTokenFile(join(TOKENS, "reference.tokens.json"));
  const system = resolveTokens({
    "system.tokens.json": readTokenFile(join(TOKENS, "system.tokens.json")),
    "reference.tokens.json": reference,
  });
  const material = resolveTokens({ "material.tokens.json": readTokenFile(join(TOKENS, "material.tokens.json")) });
  const number = (set: TokenSet, path: string): number => get(set, path).value as number;
  const rules: ThemeRules = {
    minContrast: number(material, "material.min-contrast"),
    textContrast: number(material, "material.text-contrast"),
    hoverMix: number(system, "state.hover-mix"),
    softMix: number(system, "state.soft-mix"),
    narrow: Object.fromEntries(
      NARROW_PRESETS.map((preset) => [
        preset,
        {
          brightness: number(material, `presets.${preset}.brightness`),
          dim: number(material, `presets.${preset}.dim`),
          contrast: number(material, `presets.${preset}.contrast`),
        },
      ]),
    ),
  };
  const problems: string[] = [];
  if (ROLES.join() !== SEMANTIC_ROLES.join()) problems.push("src/theme.ts lists the semantic colors differently");
  const themes = THEMES.map((name) => {
    const all = resolveTokens({
      [`themes/${name}.tokens.json`]: readTokenFile(join(TOKENS, "themes", `${name}.tokens.json`)),
      "reference.tokens.json": reference,
    });
    const tokens: TokenSet = new Map([...all].filter(([path]) => !path.startsWith("palette.")));
    for (const token of tokens.values()) {
      if (token.type === "color" && !oklchToSrgb(oklch(token)).inGamut)
        problems.push(`${name}: ${token.path} is outside the sRGB gamut`);
    }
    const derived = deriveTheme(colorsOf(tokens), rules);
    problems.push(...derived.problems.map((problem) => `${name}: ${problem}`));
    return { name, tokens, ...derived };
  });
  // Theme rule 4: every theme declares the complete set.
  const [first, ...rest] = themes;
  if (first) {
    for (const other of rest) {
      const a = [...first.tokens.keys()].sort().join(",");
      const b = [...other.tokens.keys()].sort().join(",");
      if (a !== b) problems.push(`themes ${first.name} and ${other.name} declare different token sets`);
    }
  }
  const presets = new Set([...material.keys()].filter((p) => p.startsWith("presets.")).map((p) => p.split(".")[1]));
  // Every preset declares the same optical tokens, so a nested preset always resets the outer one's (D-75).
  const opticsOf = (preset: string | undefined): string =>
    [...material.keys()]
      .filter((p) => p.startsWith(`presets.${preset ?? ""}.optics.`))
      .map((p) => p.split(".")[3])
      .sort()
      .join(",");
  const referenceOptics = opticsOf("regular");
  for (const preset of presets) {
    for (const param of PRESET_PARAMS)
      if (!material.has(`presets.${preset}.${param}`)) problems.push(`preset ${preset} lacks ${param}`);
    if (opticsOf(preset) !== referenceOptics)
      problems.push(`preset ${preset} declares optics ${opticsOf(preset)}; expected ${referenceOptics}`);
  }
  if (problems.length) throw new Error(`Token validation failed:\n- ${problems.join("\n- ")}`);
  return { system, material, themes, families: readFamilies(join(ROOT, "themes")), rules };
}

function declarations(set: TokenSet, filter: (t: Token) => boolean = () => true): string {
  return [...set.values()]
    .filter(filter)
    .map((t) => `  ${cssName(t.path)}: ${cssValue(t)};`)
    .join("\n");
}

/** `--ab-private-dark` is 1 in dark and 0 in light: styles count with it where `light-dark()` cannot help (a share). */
function themeBody(theme: ThemeTokens, other: ThemeTokens, scheme: string): string {
  return `  color-scheme: ${scheme};\n  --ab-private-dark: ${scheme === "dark" ? "1" : "0"};\n${declarations(theme.tokens)}\n${derivedDeclarations(
    theme,
  )
    .concat(keptOf(theme, other))
    .map((line) => `  ${line}`)
    .join("\n")}`;
}

/**
 * The second copy of the shares a style can change (src/kept.ts), where light and dark differ. Colors and shadows need
 * none: the styles' build writes both of their values in one light-dark(), and a share can't have that.
 */
function keptOf(theme: ThemeTokens, other: ThemeTokens): string[] {
  const others = new Set(derivedDeclarations(other));
  return derivedDeclarations(theme).flatMap((line) => {
    const name = line.slice(0, line.indexOf(":"));
    const copy = keptName(name);
    return copy && !others.has(line) ? [line.replace(name, copy)] : [];
  });
}

function springs(system: TokenSet): string {
  const names = new Set([...system.keys()].filter((p) => p.startsWith("spring.")).map((p) => p.split(".")[1]));
  return [...names]
    .map((name) => {
      const response = seconds(get(system, `spring.${name}.response`));
      const damping = get(system, `spring.${name}.damping`).value as number;
      const { easing, duration } = springEasing(response, damping);
      return `  --ab-spring-${name}: ${easing};\n  --ab-spring-${name}-duration: ${duration}s;`;
    })
    .join("\n");
}

/** System tokens the shape and density dials work out (D-113). */
function isDial(path: string): boolean {
  return (
    path === "space" ||
    /^radius\.(control|container|indicator)$/.test(path) ||
    /^control\.(height|padding)\./.test(path)
  );
}

/** Share of the text color in the fill of a region: a list, an accordion, or a table. */
const REGION = 0.05;

/** Shares of the text color in the line between the things of one group, and in the line that joins things. */
const SEPARATOR = 0.12;
const CONNECTOR = 0.28;

/**
 * The space between things, named by what it says, in units of --ab-space, so it follows the density (DESIGN_TOKENS.md,
 * "Gaps"). A group stands at least twice as far from the next as its own things stand from each other. --ab-gap-scale
 * is the one factor a style may set.
 */
const GAPS = { tight: 1.5, related: 2, group: 4, section: 8, page: 16 } as const;

/**
 * Round corners and what stands in them (DESIGN_TOKENS.md, "Room at the corners"): the room is the share of its corner
 * radius that a container keeps free inside its edges, and max is the roundest a container gets. An application sets
 * --ab-corner-*, a style --ab-style-corner-*.
 */
const CORNERS = { room: "0.65", max: "2.5rem" } as const;

/**
 * What a theme file sets for each dial (src/theme-file.ts): the radius of each group of things and the units of their
 * sizes, as they are in Standard. A style scales a radius by its own roundness and keeps a floor of its own under it
 * (--ab-style-radius-floor, a share of the built-in radius), so no theme makes Clay square.
 */
const THEME_RADIUS: Readonly<Record<string, string>> = {
  "radius.indicator": "--ab-theme-radius-small",
  "radius.control": "--ab-theme-radius-control",
  "radius.container": "--ab-theme-radius-box",
};
const SIZE_UNIT = 0.25;

/** The dial tokens as formulas of --ab-roundness and --ab-density, with one step as the theme maker takes it (D-110). */
function dialDeclarations(set: TokenSet): string {
  return [...set.values()]
    .filter((t) => isDial(t.path))
    .map((t) => {
      const value = cssValue(t);
      const theme = THEME_RADIUS[t.path];
      if (theme) {
        const radius = `calc(max(var(${theme}, ${value}), ${value} * var(--ab-style-radius-floor, 0)) * var(--ab-roundness, 1))`;
        return `  ${cssName(t.path)}: ${t.path === "radius.container" ? `min(var(--ab-private-corner-max), ${radius})` : radius};`;
      }
      if (t.path.startsWith("radius.")) return `  ${cssName(t.path)}: calc(${value} * var(--ab-roundness, 1));`;
      if (t.path === "space")
        return `  ${cssName(t.path)}: calc(var(--ab-theme-space, ${value}) + var(--ab-density, 0) * ${String(DENSITY_STEP.space)}rem);`;
      if (t.path.startsWith("control.height.")) {
        const units = (t.value as { value: number }).value / SIZE_UNIT;
        return `  ${cssName(t.path)}: calc(var(--ab-theme-size-control, ${String(SIZE_UNIT)}rem) * ${String(units)} + var(--ab-density, 0) * ${String(DENSITY_STEP.height)}rem);`;
      }
      const step =
        t.path === "space"
          ? DENSITY_STEP.space
          : t.path.startsWith("control.height.")
            ? DENSITY_STEP.height
            : DENSITY_STEP.padding;
      return `  ${cssName(t.path)}: calc(${value} + var(--ab-density, 0) * ${String(step)}rem);`;
    })
    .concat(
      Object.entries(CORNERS).map(
        ([name, value]) =>
          `  --ab-private-corner-${name}: var(--ab-corner-${name}, var(--ab-style-corner-${name}, ${value}));`,
      ),
      Object.entries(GAPS).map(
        ([name, units]) => `  --ab-gap-${name}: calc(var(--ab-space) * ${String(units)} * var(--ab-gap-scale, 1));`,
      ),
    )
    .join("\n");
}

/** The dial presets: in the utilities layer, so an attribute the application sets wins over a pack's defaults. */
export const DIAL_PRESETS = `@layer abgin.utilities {
  [data-shape="square"] { --ab-roundness: 0; }
  [data-shape="soft"] { --ab-roundness: 0.5; }
  [data-shape="regular"] { --ab-roundness: 1; }
  [data-shape="round"] { --ab-roundness: 2; }
  [data-density="compact"] { --ab-density: -1; }
  [data-density="regular"] { --ab-density: 0; }
  [data-density="roomy"] { --ab-density: 1; }
}
`;

/** tokens.css body: system tokens, both themes (R01 theme-resolution pattern), direction, motion preference. */
export function tokensBody(model: TokenModel): { all: string; light: string; dark: string } {
  const [light, dark] = model.themes as [ThemeTokens, ThemeTokens];
  const lightBlock = `  :root, [data-theme="light"], [data-theme="auto"] {\n${indent(themeBody(light, dark, "light"))}\n  }`;
  const darkBlock = `  [data-theme="dark"] {\n${indent(themeBody(dark, light, "dark"))}\n  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme]), [data-theme="auto"] {\n${indent(indent(themeBody(dark, light, "dark")))}\n    }
  }`;
  const system = `  :root {
    --ab-prefix: "";
${indent(declarations(model.system, (t) => !t.path.startsWith("spring.") && !isDial(t.path)))}
${indent(declarations(model.system, (t) => t.path.startsWith("spring.")))}
${indent(springs(model.system))}
    --ab-motion-scale: 1;
    /* What the one light of the page follows (none, pointer, tilt): an app says, and a style's engine reads it. */
    --ab-light-follow: none;
    --ab-direction-sign: 1;
  }
  /* Dials (D-113): --ab-roundness scales the radii and --ab-density moves spacing, control heights, and padding a step
     at a time. Worked out again wherever a design or a dial can change them, so each region follows its own values. */
  :root, [data-theme], [data-style], [data-shape], [data-density] {
${indent(dialDeclarations(model.system))}
  }
  /* Direction (DESIGN_TOKENS.md, direction tokens): explicit values by attribute and inheritance. Only automatic direction
     needs :dir(), which build tools replace with lists of languages for older targets; a list must never decide the
     direction of an element that declares or inherits one. */
  [dir="rtl"] { --ab-direction-sign: -1; }
  [dir="ltr"] { --ab-direction-sign: 1; }
  [dir="auto"]:dir(rtl), bdi:not([dir]):dir(rtl) { --ab-direction-sign: -1; }
  [dir="auto"]:dir(ltr), bdi:not([dir]):dir(ltr) { --ab-direction-sign: 1; }
  /* Motion can only be reduced (D-27). */
  [data-motion="reduced"] { --ab-motion-scale: 0; }
  @media (prefers-reduced-motion: reduce) {
    :root, [data-motion] { --ab-motion-scale: 0; }
  }`;
  // Tokens defined by var() are redeclared on every theme boundary so they follow nested and custom themes
  // (an inherited custom property carries the parent's already-substituted value).
  const derived = `  :root, [data-theme] {\n    --ab-focus-color: var(--ab-color-focus);\n  }`;
  // Text and lines that follow the base colors (D-89). A block of its own, before the themes' other derived tokens.
  const neutrals = `  :is(:root, [data-theme]) {
    --ab-color-muted: color-mix(in oklab, var(--ab-color-base-content) ${MUTED * 100}%, var(--ab-color-base-100));
    --ab-color-border-strong: color-mix(in oklab, var(--ab-color-base-content) ${BORDER_STRONG * 100}%, var(--ab-color-base-100));
    /* A quiet box: the fill of a region, one step from the page (DESIGN_TOKENS.md, "The surface ladder"). */
    --ab-color-region: color-mix(in oklab, var(--ab-color-base-content) ${REGION * 100}%, var(--ab-color-base-100));
    /* Lines, from quiet to clear (DESIGN_TOKENS.md, "Lines"): between the things of one group, and joining things. The
       edge of a group is the theme's own --ab-color-border. */
    --ab-color-separator: color-mix(in oklab, var(--ab-color-base-content) ${SEPARATOR * 100}%, transparent);
    --ab-connector-color: color-mix(in oklab, var(--ab-color-base-content) ${CONNECTOR * 100}%, transparent);
  }
  @media (prefers-contrast: more) {
    :is(:root, [data-theme]) {
      --ab-color-separator: var(--ab-color-border-strong);
      --ab-connector-color: var(--ab-color-border-strong);
    }
  }`;
  return {
    all: `/* Design tokens: generated by packages/css/scripts/build.ts from tokens/*.tokens.json. */\n@layer abgin.tokens {\n${system}\n  /* Themes: every block declares the complete set; auto follows the system at every depth. */\n${lightBlock}\n${darkBlock}\n${neutrals}\n${derived}\n}\n${DIAL_PRESETS}`,
    light: `/* Light theme only: generated. */\n@layer abgin.tokens {\n${lightBlock}\n${neutrals}\n${derived}\n}\n`,
    dark: `/* Dark theme only: generated. */\n@layer abgin.tokens {\n${darkBlock}\n${neutrals}\n${derived}\n}\n`,
  };
}

function indent(text: string): string {
  return text
    .split("\n")
    .map((line) => (line ? `  ${line}` : line))
    .join("\n");
}

/** The selectors of a theme block, with the values in effect for it (the R01 theme-resolution pattern). */
function themeBlocks(model: TokenModel, body: (theme: ThemeTokens) => string): string {
  const [light, dark] = model.themes as [ThemeTokens, ThemeTokens];
  return `  :root, [data-theme="light"], [data-theme="auto"] {\n${body(light)}\n  }
  [data-theme="dark"] {\n${body(dark)}\n  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme]), [data-theme="auto"] {\n${indent(body(dark))}\n    }
  }`;
}

/** Shares of the text color on glass, declared by every theme block of the glass stylesheet (D-89). */
function glassTextTokens(theme: ThemeTokens): string {
  return glassDeclarations(theme)
    .map((line) => `    ${line}`)
    .join("\n");
}

/**
 * The share of the text color in a role's words, off glass: the theme's own (its kept copy, so a theme file such as
 * Nilufar keeps its shares where the glass stylesheet is loaded), else the built-in theme's.
 */
const inkBase = (role: string): string => `var(--ab-private-theme-ink-${role}, var(--ab-private-ink-${role}-base))`;

/**
 * Text tokens on glass: redeclared where the theme, the design, or the transparency can change. Every share is read
 * from the theme, so a theme made with @abgin/css/theme gets its own.
 */
function glassTextRules(boundaries: string): string {
  const value = (role: string): string =>
    `calc(${inkBase(role)} + var(--ab-private-ink-${role}-glass) * var(--ab-private-gw))`;
  const share = (name: string, standard: number): string =>
    `calc(${String(Math.round(standard * 100))}% + var(--ab-private-${name}-glass) * var(--ab-private-gw))`;
  const glass = '[data-style="glass"]';
  return `  /* Only on Glass and in it. Every other style keeps the text and the lines of its theme, or its own. */
  ${glass}, ${glass} :where(${boundaries}) {
${INKED_ROLES.map((role) => `    --ab-private-ink-${role}: ${value(role)};`).join("\n")}
    --ab-color-muted: color-mix(in oklab, var(--ab-color-base-content) max(${share("muted", MUTED)}, var(--ab-private-clear-quiet, 0%)), var(--ab-color-base-100));
    --ab-color-border-strong: color-mix(in oklab, var(--ab-color-base-content) ${share("border", BORDER_STRONG)}, var(--ab-color-base-100));
    /* By day a list, a table and a field take the warmth of the theme's own surfaces, not only a share of the text. */
    --ab-color-region: color-mix(in oklab, color-mix(in oklab, var(--ab-color-base-content) ${REGION * 100}%, var(--ab-color-base-100)), var(--ab-color-base-200) calc(50% * (1 - var(--ab-private-dark)) * var(--ab-private-gw)));
  }`;
}

/** The declarations of a material preset: its parameters and its GPU optical tokens (D-75). */
function presetBlock(model: TokenModel, name: string): string {
  return [
    ...PRESET_PARAMS.map(
      (param) => `    --ab-material-${param}: ${cssValue(get(model.material, `presets.${name}.${param}`))};`,
    ),
    // GPU optical tokens of the preset (D-75); the lite tier ignores them.
    ...[...model.material.values()]
      .filter((t) => t.path.startsWith(`presets.${name}.optics.`))
      .map((t) => `    --ab-optics-${t.path.split(".")[3] ?? ""}: ${cssValue(t)};`),
  ].join("\n");
}

/**
 * glass/<preset>.css body of a narrow preset (D-105), an opt-in stylesheet loaded after the glass base: the preset, its
 * floors and semantic text shares by theme, and labels in the full text color.
 */
export function narrowPresetBody(model: TokenModel, name: string): string {
  const floors = ["", "-text", "-soft"] as const;
  const tokens = (theme: ThemeTokens): string =>
    narrowDeclarations(theme, name)
      .map((line) => `    ${line}`)
      .join("\n");
  const share = (standard: number): string =>
    `calc((${String(standard)} + ${String(Math.round((1 - standard) * 100) / 100)} * var(--ab-private-gw)) * 100%)`;
  return `/* The ${name} material (D-105): generated by packages/css/scripts/build.ts. Load it after the glass stylesheet. */
@layer abgin.tokens {
  [data-material="${name}"] {
${presetBlock(model, name)}
  }
  /* Its filter narrows what shows through, so the floors of neutral glass and of text are derived over that range. */
${themeBlocks(model, tokens)}
  /* They replace the theme's floors, the public ones included; on :root too, where a theme block also sets them. A
     nested theme restores its own floors, which are higher. Without backdrop-filter nothing narrows the backdrop: the
     floors stay, and the tint carries legibility as in the other presets. */
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    [data-material="${name}"] { --ab-material-opacity: 0.88; }
  }
  @supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
  [data-material="${name}"], :root[data-material="${name}"] {
${floors.map((suffix) => `    --ab-material-legibility-floor${suffix}: var(--ab-private-${name}-floor${suffix});\n    --ab-private-floor${suffix}: var(--ab-private-${name}-floor${suffix});`).join("\n")}
  }
  }
}

@layer abgin.design {
  /* Labels in the full text color on glass, muted text and control borders too; semantic text takes its share. */
  [data-material="${name}"], [data-material="${name}"] :is([data-theme], [data-style], [data-transparency]) {
    --ab-color-muted: color-mix(in oklab, var(--ab-color-base-content) ${share(MUTED)}, var(--ab-color-base-100));
    --ab-color-border-strong: color-mix(in oklab, var(--ab-color-base-content) ${share(BORDER_STRONG)}, var(--ab-color-base-100));
${INKED_ROLES.map((role) => `    --ab-private-ink-${role}: calc(${inkBase(role)} + var(--ab-private-${name}-ink-${role}) * var(--ab-private-gw));`).join("\n")}
  }
}
`;
}

/** glass/base.css body: design switch, presets, preferences, derived material tokens, nested surfaces. */
export function glassBaseBody(model: TokenModel, components: readonly ComponentMeta[]): string {
  const presets = [
    ...new Set(
      [...model.material.keys()].filter((p) => p.startsWith("presets.")).map((p) => p.split(".")[1] as string),
    ),
  ];
  const registered = PRESET_PARAMS.map((param) => {
    const token = get(model.material, `presets.regular.${param}`);
    const syntax = token.type === "dimension" ? "<length>" : "<number>";
    return `@property --ab-material-${param} { syntax: "${syntax}"; inherits: true; initial-value: ${cssValue(token)}; }`;
  }).join("\n");
  // Optical tokens (D-74) and the light of the page (D-113): registered only, so the initial values apply until a preset
  // or an author sets them. They inherit like the other configuration; angles are stored in degrees, registered as <angle>.
  const optics = [...model.material.values()]
    .filter((t) => t.path.startsWith("optics.") || t.path.startsWith("light."))
    .map((t) => {
      const angle = /[.-]angle$/.test(t.path);
      const syntax = angle ? "<angle>" : t.type === "dimension" ? "<length>" : "<number>";
      return `@property ${cssName(t.path)} { syntax: "${syntax}"; inherits: true; initial-value: ${cssValue(t)}${angle ? "deg" : ""}; }`;
    })
    .join("\n");
  // Geometry tokens (D-76): registered so they interpolate and so the engine reads canonical values. The morph
  // origin size and radius accept `auto` (the surface's own value), which the token format cannot express.
  const geometry = [
    ...[...model.material.values()]
      .filter((t) => t.path.startsWith("glass."))
      .map(
        (t) =>
          `@property ${cssName(t.path)} { syntax: "${t.type === "dimension" ? "<length>" : "<number>"}"; inherits: true; initial-value: ${cssValue(t)}; }`,
      ),
    ...["width", "height", "radius"].map(
      (name) =>
        `@property --ab-glass-morph-${name} { syntax: "<length> | auto"; inherits: true; initial-value: auto; }`,
    ),
    // The engine's filter of a surface (D-131): the surface's own, never its children's.
    `@property --ab-private-refraction { syntax: "*"; inherits: false; }`,
  ].join("\n");
  // Motion tokens (D-79): registered like the geometry tokens. The spring of a preset has mass 1 and the stiffness and
  // damping of the design parameters, so the engine's springs and the generated linear() easings are the same motion.
  const springNames = [...model.system.keys()]
    .map((path) => /^spring\.([^.]+)\.response$/.exec(path)?.[1])
    .filter((name): name is string => name !== undefined);
  const springValues = (name: string): { stiffness: number; damping: number } => {
    const w = (2 * Math.PI) / seconds(get(model.system, `spring.${name}.response`));
    const ratio = get(model.system, `spring.${name}.damping`).value as number;
    const round = (v: number): number => Math.round(v * 100) / 100;
    return { stiffness: round(w * w), damping: round(2 * ratio * w) };
  };
  const standard = springValues("snappy");
  const motionTokens = [
    ...[...model.material.values()]
      .filter((t) => t.path.startsWith("motion."))
      .map(
        (t) =>
          `@property ${cssName(t.path)} { syntax: "${t.type === "dimension" ? "<length>" : "<number>"}"; inherits: true; initial-value: ${cssValue(t)}; }`,
      ),
    `@property --ab-motion-stiffness { syntax: "<number>"; inherits: true; initial-value: ${String(standard.stiffness)}; }`,
    `@property --ab-motion-damping { syntax: "<number>"; inherits: true; initial-value: ${String(standard.damping)}; }`,
  ].join("\n");
  const motionPresets = springNames
    .map((name) => {
      const { stiffness, damping } = springValues(name);
      return `  [data-glass-motion="${name}"] { --ab-motion-enabled: 1; --ab-motion-stiffness: ${String(stiffness)}; --ab-motion-damping: ${String(damping)}; --ab-motion-mass: 1; }`;
    })
    .join("\n");
  // Surfaces redeclare the derived tokens too, so material tokens set on a surface or on any ancestor (subtree and
  // component overrides) reach its own fill and filter (D-75), not only values set with a configuration attribute.
  const surfaceBoundaries = [...materialSurfaces(components).map((e) => e.selector), "[data-surface]"].join(", ");
  const opaqueBoundaries = manifest(components)
    .surfaces.filter((e) => e.role === "container" && e.look !== false)
    .map((e) => e.selector)
    .join(", ");
  // A field may have no fill (field-underline, field-ghost): its text then needs the halo of the page it stands on.
  const FIELDS = [".input", ".select", ".textarea", ".file-input", ".search", ".stepper"];
  const haloEnds = [...new Set([...opaqueBoundaries.split(", "), ...surfaceBoundaries.split(", ")])].filter(
    (selector) => !FIELDS.includes(selector),
  );
  const largeBoundaries = [
    ...materialSurfaces(components)
      .filter((e) => e.role !== "control")
      .map((e) => e.selector),
    "[data-surface]",
  ].join(", ");
  return `/* Glass lite foundation: generated by packages/css/scripts/build.ts. CSS only; no engine involved. */
/* Material parameters are typed so they interpolate and so the Phase 03 engine can read them reliably. */
${registered}
/* Optical tokens, read by the GPU tiers only (D-74). */
${optics}
/* Geometry tokens (D-76). */
${geometry}
/* Motion tokens (D-79). */
${motionTokens}
/* The design fill of a surface without the legibility floor; GPU tiers add tint per pixel instead (D-58). */
@property --ab-private-glass-fill { syntax: "<color>"; inherits: false; initial-value: transparent; }
/* The label contrast of a surface with text of any kind (D-89): GPU tiers hold it like --ab-material-min-contrast. */
@property --ab-private-text-contrast { syntax: "<number>"; inherits: false; initial-value: 4.5; }

@layer abgin.tokens {
  :root {
${declarations(model.material, (t) => t.path.startsWith("material.")).replace(/^ {2}/gm, "    ")}
  }
  /* Text on glass (D-89): semantic colors, muted text, and borders move toward the text color, as far as the floor for
     text of any kind needs. */
${themeBlocks(model, glassTextTokens)}
  /* Design switch: a weight and a space toggle (empty = on, initial = off). Any other design, Standard or a pack,
     turns Glass off for its subtree (D-113). Under glass a light glows, such as a status dot (--ab-style-glow). */
  :root, [data-style]:not([data-style="glass"]) { --ab-private-glass: 0; --ab-private-if-glass: initial; --ab-style-glow: 0; --ab-style-type-body-weight-shift: initial; --ab-style-type-title-tracking-shift: initial; }
  [data-style="glass"] { --ab-private-glass: 1; --ab-private-if-glass: ; --ab-style-glow: 1; }
  /* Material presets (data-material); custom presets set the same properties. */
${presets
  .filter((name) => !(NARROW_PRESETS as readonly string[]).includes(name))
  .map(
    (name) =>
      `  ${name === "regular" ? ':root, [data-material="regular"]' : `[data-material="${name}"]`} {\n${presetBlock(model, name)}\n  }`,
  )
  .join("\n")}
  /* Pure glass (data-material="clear", D-132): the backdrop shows nearly as it is and bends at the rim. The floors drop,
     and the rim gets its sheen. A space toggle tells the patches (lens at rest, pills). Legibility over the photo is the
     designer's: data-glass-legible puts a soft shade of the opposite tone behind the words and icons of a part.
     Another built-in preset inside it turns all of this off again; a name that is not a preset keeps the material around
     it. */
  :root, ${presets
    .filter((name) => name !== "clear" && !(NARROW_PRESETS as readonly string[]).includes(name))
    .map((name) => `[data-material="${name}"]`)
    .join(
      ", ",
    )}, [data-style]:not([data-style="glass"]) { --ab-private-if-clear: initial; --ab-private-sheen: initial; --ab-private-clear-halo: initial; --ab-private-clear-glyph: initial; --ab-private-clear-pill: initial; --ab-private-clear-pane: initial; --ab-private-clear-rim: initial; --ab-private-clear-filter: initial; --ab-private-clear-tint: initial; --ab-private-clear-quiet: initial; --ab-private-clear-floor: initial; --ab-private-clear-floor-text: initial; --ab-private-clear-floor-soft: initial; }
  [data-material="clear"] {
    /* Only in Glass: a clear card in another style keeps the parts of that style. */
    --ab-private-if-clear: var(--ab-private-if-glass);
    /* The sheen: light on the edge facing the light, a fainter one opposite, a glow in the lower rim, a thick slab's lift. */
    --ab-private-sheen: inset 1.5px 2px 1px -1px oklch(100% 0 0 / 0.95), inset -1.5px -2px 1.5px -1px oklch(100% 0 0 / 0.45), inset 0 -8px 16px -12px oklch(100% 0 0 / 0.15), 0 12px 32px -10px oklch(15% 0.02 255 / 0.45);
    /* A thicker slab: a wider rim that bends further, a stronger lens, a color fringe. */
    --ab-optics-bevel: 20px;
    --ab-optics-thickness: 20;
    --ab-optics-lens: 0.14;
    --ab-optics-max-shift: 30px;
    --ab-optics-dispersion: 0.3;
${[
  // Colored controls keep their own floors: their face carries the label.
  "",
  "-text",
  "-soft",
]
  .map((suffix) => {
    const floor = suffix === "" ? 0.06 : suffix === "-text" ? 0.24 : 0.2;
    return `    --ab-private-clear-floor${suffix}: ${String(floor)};`;
  })
  .join("\n")}
    --ab-private-clear-pill: var(--ab-private-if-glass) var(--ab-private-if-transparent) light-dark(oklch(100% 0 0 / 0.42), oklch(100% 0 0 / 0.15));
    /* A pane of it, for a component that is solid in the other materials: a list, an accordion, a field, an off chip. */
    --ab-private-clear-pane: var(--ab-private-if-glass) var(--ab-private-if-transparent) var(--ab-material-text-fill);
    --ab-private-clear-rim: var(--ab-private-if-glass) var(--ab-private-if-transparent) inset 0 0 0 1px light-dark(oklch(100% 0 0 / 0.4), oklch(100% 0 0 / 0.16)), var(--ab-private-sheen);
    --ab-private-clear-filter: var(--ab-private-if-glass) var(--ab-private-if-transparent) var(--ab-private-overlay-filter);
    /* How much of its color a colored part keeps (a main button, a badge, an on chip): the rest is the glass. A dark
       photo would turn the color dull, so in a dark theme it keeps more and glows. */
    --ab-private-clear-tint: var(--ab-private-if-glass) var(--ab-private-if-transparent) calc(55% + 25% * var(--ab-private-dark));
    /* Quiet words over a photo can't also be gray: size and weight keep them quiet. */
    --ab-private-clear-quiet: var(--ab-private-if-glass) var(--ab-private-if-transparent) 88%;
  }
  /* What stands in a pane of clear glass has no photo right behind it, only the pane: a filter of its own would take the
     pane's paint a second time and turn gray. The pane switches the filters inside it off, and what opens over the page
     from there switches them on again. */
  :root { --ab-private-behind: ; }
  :where([data-material="clear"]) :where([popover], dialog) {
    --ab-private-behind: ;
    --ab-private-clear-filter: var(--ab-private-if-clear) var(--ab-private-if-glass) var(--ab-private-if-transparent) var(--ab-private-overlay-filter);
  }
  /* Legible pure glass (data-glass-legible, D-132): off by default, so the glass stays clear; on a part, every word in pure
     glass gets a soft shade of the opposite tone right behind its letters, and an icon the same shade as a drop shadow,
     and colored controls keep the floors of their color. It keeps 4.5:1 over any backdrop. "off" turns it off again
     inside. --ab-private-if-airy is its opposite, for what pure glass does only while it is off. */
  :root, [data-glass-legible="off"] { --ab-private-if-legible: initial; --ab-private-if-airy: ; }
  [data-glass-legible]:not([data-glass-legible="off"]) { --ab-private-if-legible: ; --ab-private-if-airy: initial; }
  ${LEGIBLE} {
    --ab-private-clear-halo: ${legible(clearHalo(pageShade))};
    --ab-private-clear-glyph: ${legible(clearGlyph(pageShade))};
    --ab-control-ink-shadow: var(--ab-private-clear-halo);
    --ab-item-chosen-ink-shadow: var(--ab-private-clear-halo);
  }
  @supports (color: oklch(from red l c h)) {
    ${LEGIBLE} { --ab-private-clear-halo: ${legible(clearHalo(oppositeShade))}; --ab-private-clear-glyph: ${legible(clearGlyph(oppositeShade))}; }
  }
  /* Transparency can only be reduced (D-27); reduced transparency and increased contrast use the opaque fill. */
  :root { --ab-private-transparent: 1; --ab-private-if-transparent: ; }
  [data-transparency="reduced"] { --ab-private-transparent: 0; --ab-private-if-transparent: initial; }
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
    :root, [data-transparency] { --ab-private-transparent: 0; --ab-private-if-transparent: initial; }
  }
  /* Forced colors removes every glass effect. */
  @media (forced-colors: active) {
    :root, [data-style] { --ab-private-glass: 0; --ab-private-if-glass: initial; --ab-style-glow: 0; }
  }
  /* Without backdrop-filter the tint carries legibility alone. */
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    :root, [data-material] { --ab-material-opacity: 0.88; }
  }
${surfaceTokenRules(":root, [data-theme], [data-style], [data-material], [data-transparency], [data-glass-tint], ", surfaceBoundaries, largeBoundaries)}
  /* Text that lies on the page itself, over whatever picture is there: a halo in the page's color carries it. On a plain
     page the halo can't be seen. A surface has its own fill, so its text needs none. Pure glass leaves it to the designer
     too (D-132): there it comes only with data-glass-legible. */
  :root, [data-material] { --ab-private-if-page-halo: ; }
  [data-material="clear"], [data-material="clear"] [data-glass-legible="off"], [data-material="clear"][data-glass-legible="off"] { --ab-private-if-page-halo: initial; }
  [data-material="clear"] [data-glass-legible]:not([data-glass-legible="off"]), [data-material="clear"][data-glass-legible]:not([data-glass-legible="off"]) { --ab-private-if-page-halo: ; }
  :root, [data-theme], [data-style], [data-material], [data-glass-legible] {
    --ab-private-text-halo: var(--ab-private-if-glass) var(--ab-private-if-page-halo) ${textHalo};
    --ab-text-halo: var(--ab-private-text-halo);
    /* Quiet text can't also be gray there: size and weight keep it quiet. */
    --ab-private-bare-muted: var(--ab-private-if-glass) color-mix(in oklab, var(--ab-color-base-content) 80%, var(--ab-color-muted));
    --ab-text-bare-muted: var(--ab-private-bare-muted);
  }
  :where(${haloEnds.join(", ")}) { --ab-text-halo: none; --ab-text-bare-muted: initial; }
  /* One tint for all the glass in a part of the page (data-glass-tint, D-134), as glass takes on the color of the room it
     stands in: a color of the theme by its name, or --ab-glass-tint-color, which @abgin/ui/glass-tint writes for "auto"
     from the part's own color or picture. A control or a bar takes --ab-glass-tint-strength of it, at the lightness of
     the page's own tint or lighter in light and darker in dark, so its label keeps the side of the theme it was made
     for. A pane for running text (the text fill) needs 8:1 and takes only a trace of it, at the lightness of a page
     tint. A theme inside starts over with its own tint. In pure glass the clear pane is made here again, or it would
     keep the tint of the page. Without relative colors the theme's tint stays. */
  [data-theme] { --ab-private-text-tint: initial; }
  [data-glass-tint] {
    --ab-private-clear-pane: var(--ab-private-if-clear) var(--ab-private-if-glass) var(--ab-private-if-transparent) var(--ab-material-text-fill);
  }
  @supports (color: oklch(from red l c h)) {
    [data-glass-tint] {
      --ab-private-tint-mix: color-mix(in oklab, var(--ab-glass-tint-color, var(--ab-color-base-100)) var(--ab-glass-tint-strength, 30%), var(--ab-color-base-100));
      --ab-material-tint: oklch(from var(--ab-private-tint-mix) calc((1 - var(--ab-private-dark)) * max(l, 0.92) + var(--ab-private-dark) * min(l, 0.32)) min(c, 0.06) h);
      --ab-private-text-tint: oklch(from var(--ab-private-tint-mix) calc((1 - var(--ab-private-dark)) * max(l, 0.995) + var(--ab-private-dark) * min(l, 0.25)) min(c, 0.025) h);
    }
  }
${SEMANTIC_ROLES.map((role) => `  [data-glass-tint="${role}"] { --ab-glass-tint-color: var(--ab-color-${role}); }`).join("\n")}
  /* Glass shapes (data-glass-shape, D-76): they set the radius and corner tokens; \`auto\` restores the
     component's own shape. */
  [data-glass-shape="auto"] { --ab-glass-radius: initial; --ab-glass-corner-smoothing: 0; }
  [data-glass-shape="rect"] { --ab-glass-corner-smoothing: 0; }
  [data-glass-shape="squircle"] { --ab-glass-corner-smoothing: 1; }
  [data-glass-shape="capsule"], [data-glass-shape="circle"] { --ab-glass-radius: 9999px; --ab-glass-corner-smoothing: 0; }
  /* Motion presets (data-glass-motion, D-79); \`none\` leaves a region without engine motion. Custom presets set the
     same properties. */
${motionPresets}
  [data-glass-motion="none"] { --ab-motion-enabled: 0; }
${surfaceShapeRules(surfaceBoundaries)}
}

@layer abgin.design {
${glassTextRules("[data-theme], [data-style], [data-transparency], [data-primary]")}
  /* Legible pure glass (D-132): every word gets the soft shade, over the shadow its component gives it. In this layer, so
     it holds over the components' own rules. Without data-glass-legible the shade is invalid and the component's own
     shadow stays. */
  :where([data-material="clear"], [data-material="clear"] *) { text-shadow: var(--ab-private-clear-halo, revert-layer); }
  /* The type (DESIGN_TOKENS.md, "The type of each style"): letters over a blurred, moving background lose their thin
     parts, so running text goes one step heavier (medium) and titles open a little to keep their shape through the blur. In
     this layer, so it holds in a Glass region inside another style too. */
  [data-style="glass"] { --ab-style-type-body-weight-shift: 100; --ab-style-type-title-tracking-shift: 0.006; }
  /* The engine draws this surface's material itself: a member of a glass group's shared layer, or a morphing
     surface (D-76). The CSS material would double it, so it is hidden through properties that never transition
     (no transition starts, D-61); the focus halo stays. */
  :root [data-abgin-shared] { -webkit-background-clip: text; background-clip: text; backdrop-filter: none; }
  :root [data-abgin-shared]:not(:focus-visible) { box-shadow: none; }
  /* A drawn surface that could scroll, and has nothing to: without the layer as something to scroll over (D-96). */
  :root [data-abgin-fits] { overflow: clip; }
  /* Motion the engine drives (D-79): the pressed shape is drawn, not scaled by CSS, and a surface that can be dragged
     leaves the touch axes it needs to the engine. Only surfaces the engine manages carry the attribute, so the CSS
     press response and touch scrolling stay everywhere else. */
  :root [data-abgin-motion~="press"]:where(:active) { transform: none; }
  :root [data-abgin-motion~="drag"] { touch-action: none; }
  :root [data-abgin-motion~="drag-x"] { touch-action: pan-y pinch-zoom; }
  :root [data-abgin-motion~="drag-y"] { touch-action: pan-x pinch-zoom; }
  :root [data-abgin-motion~="dragging"] { user-select: none; -webkit-user-select: none; }
}

/* Legible pure glass (D-132): an icon gets the same soft shade as the words, as a drop shadow. In the base layer, so an
   icon's own filter (--ab-icon-filter, a swap's blur) still wins. */
@layer abgin.base {
  :where([data-material="clear"]) :where([class~="icon"]) { filter: var(--ab-private-clear-glyph, revert-layer); }
}

${nestedSurfaceCss(materialSurfaces(components))}
${glassSlotRules(manifest(components).surfaces)}`;
}

/** The halo of text over a picture: tight layers that fill the space around the letters, and a wide one that fades out. */
const textHalo = [1, 1, 2, 2, 3, 6].map((blur) => `0 0 ${blur}px var(--ab-color-base-100)`).join(", ");
// Where the shade of legible pure glass is made: in pure glass, and again on a part that turns it on or off inside it.
const LEGIBLE = '[data-material="clear"], [data-glass-legible]';
// Only in pure glass, only where it is turned on, and only while there is glass to see through.
const legible = (shade: string): string =>
  `var(--ab-private-if-clear) var(--ab-private-if-legible) var(--ab-private-if-glass) var(--ab-private-if-transparent) ${shade}`;
// Pure glass (D-132): a soft shade behind the words in the page color, where the designer turns it on (data-glass-legible). It keeps the letters at 4.5:1 over any backdrop
// while the rest of the surface stays clear (measured on real letters: tests/browser/clear-letters.e2e.ts).
// The shade takes the opposite tone of the words' own color: light behind dark words, dark behind light ones (a colored
// control's label too). Without relative colors it is the page color.
const clearHalo = (color: (alpha: number) => string): string =>
  [
    [1, 1],
    [2, 1],
    [4, 0.75],
    [10, 0.45],
  ]
    .map(([blur, alpha]) => `0 0 ${String(blur)}px ${color(alpha!)}`)
    .join(", ");
// For an icon: two soft shades, as drop-shadow() draws one around the other.
const clearGlyph = (color: (alpha: number) => string): string =>
  `drop-shadow(0 0 1px ${color(0.9)}) drop-shadow(0 0 3px ${color(0.5)})`;
const pageShade = (alpha: number): string =>
  `color-mix(in oklab, var(--ab-color-base-100) ${String(alpha * 100)}%, transparent)`;
const oppositeShade = (alpha: number): string =>
  `oklch(from currentColor clamp(0, (0.62 - l) * 1000, 1) 0 0 / ${String(alpha)})`;
const fill = (thickness: string, standard: string): string =>
  `color-mix(in oklch, color-mix(in oklch, var(--ab-material-tint) calc(max(min(1, var(--ab-material-opacity) * var(${thickness})), var(--ab-private-clear-floor, var(--ab-material-legibility-floor)), var(--ab-private-clear-floor, var(--ab-private-floor))) * 100%), transparent) calc(var(--ab-private-gw) * 100%), var(${standard}))`;
// For surfaces with text of any kind (D-89): the overlay material at the floor for such text.
const textFill = `color-mix(in oklab, color-mix(in oklab, var(--ab-private-text-tint, var(--ab-material-tint)) calc(max(min(1, var(--ab-material-opacity) * var(--ab-material-overlay-thickness)), var(--ab-private-clear-floor-text, var(--ab-material-legibility-floor-text)), var(--ab-private-clear-floor-text, var(--ab-private-floor-text))) * 100%), transparent) calc(var(--ab-private-gw) * 100%), var(--ab-color-base-100))`;
// The dimming layer of a preset (DESIGN_TOKENS.md) darkens the backdrop below the tint: a black layer at alpha
// `dim` composited over the backdrop equals brightness(1 - dim). It narrows the backdrop's range toward black,
// which the legibility floors already cover (they are derived over black and white).
// The engine bends what the filter leaves (D-131): `--ab-private-refraction` is the filter it made for the surface.
const filter = (thickness: string): string =>
  `var(--ab-private-if-glass) var(--ab-private-if-transparent) blur(calc(var(--ab-material-blur) * var(${thickness}))) saturate(var(--ab-material-saturation)) brightness(calc(var(--ab-material-brightness) * (1 - var(--ab-material-dim)))) contrast(var(--ab-material-contrast)) var(--ab-private-refraction,)`;

/** The derived material tokens, redeclared on the configuration roots and on surfaces (\`roots\` ends with ", " or is empty). */
function surfaceTokenRules(roots: string, surfaces: string, large: string): string {
  return `  /* Derived tokens combine theme, design, material, and transparency inputs, so they are redeclared on
     every element where one of those can change (DESIGN_TOKENS.md, Theme resolution). */
  ${roots}${surfaces} {
    --ab-private-gw: calc(var(--ab-private-glass) * var(--ab-private-transparent));
    --ab-material-control-fill: ${fill("--ab-material-control-thickness", "--ab-color-neutral")};
    --ab-private-control-filter: var(--ab-private-behind) ${filter("--ab-material-control-thickness")};
    --ab-private-control-edge: var(--ab-private-if-glass) var(--ab-private-if-transparent) inset 0 0 0 var(--ab-material-edge-width) color-mix(in oklch, oklch(100% 0 none) calc(var(--ab-material-edge-strength) * 100%), transparent), var(--ab-private-sheen, 0 0 transparent), 0 0 0 1px oklch(0% 0 0 / calc(0.16 - 0.08 * var(--ab-private-dark))), 0 1px 3px oklch(0% 0 0 / calc(0.12 - 0.04 * var(--ab-private-dark)));
  }
  /* Bars and overlays, apart: a control on a page full of them would compute four more tokens it does not use. */
  ${roots}${large} {
    --ab-material-bar-fill: ${fill("--ab-material-bar-thickness", "--ab-color-base-100")};
    --ab-material-overlay-fill: ${fill("--ab-material-overlay-thickness", "--ab-color-base-100")};
    --ab-material-text-fill: ${textFill};
    --ab-private-bar-filter: var(--ab-private-behind) ${filter("--ab-material-bar-thickness")};
    --ab-private-overlay-filter: ${filter("--ab-material-overlay-thickness")};
  }
`;
}

/**
 * Glass as a pack (D-113): the slots of overlays and bars, declared on each surface so they resolve there, against its
 * nesting and its own material tokens. Outside glass, or with reduced transparency, every slot is invalid and the
 * component keeps its own value. Nested in glass, an overlay is opaque and a bar has no material of its own. Inside
 * another pack the rules don't match, so the surface inherits that pack's slots.
 */
export function glassSlotRules(entries: readonly SurfaceEntry[]): string {
  const of = (role: SurfaceRole): string =>
    entries
      .filter((e) => hostsMaterial(e) && e.role === role)
      .map((e) => e.selector)
      .join(", ");
  const glassFill = (thickness: string): string =>
    `color-mix(in oklab, var(--ab-material-tint) calc(min(1, var(--ab-material-opacity) * var(--ab-material-${thickness}-thickness)) * 100%), transparent)`;
  // Only where Glass is the nearest design: a surface inside another pack keeps the slots that pack set, unless a
  // glass region sits between them. (Exact for two levels of nesting; @scope would make it exact for any depth.)
  const pack = '[data-style]:not([data-style="glass"], [data-style="standard"])';
  const gate = `:where(:not(${pack}, ${pack} *), ${pack} [data-style="glass"], ${pack} [data-style="glass"] *)`;
  const rules: string[] = [];
  const overlays = of("overlay");
  if (overlays)
    rules.push(`  :where(${overlays})${gate} {
    --ab-private-overlay-opaque: var(--ab-private-in-glass) var(--ab-color-base-100);
    --ab-surface-overlay-fill: var(--ab-private-if-glass) var(--ab-private-if-transparent) var(--ab-private-overlay-opaque, var(--ab-material-text-fill));
    --ab-surface-overlay-shadow: var(--ab-private-control-edge);
    --ab-surface-overlay-backdrop: var(--ab-private-in-glass, var(--ab-private-overlay-filter));
    --ab-private-text-contrast: var(--ab-material-text-contrast);
    --ab-private-glass-fill: ${glassFill("overlay")};
  }`);
  // A control without a patch of its own (a new one) gets the glass of a control from the surface slots too; a control
  // that draws its own glass, the button, sets its own slots, which come first. Inside a glass surface a control draws
  // no material (no glass on glass): no fill and no backdrop, and its shadow is an empty one rather than nothing, since
  // components read it inside a list of shadows, where nothing would drop the whole list, the focus halo too.
  const controls = of("control");
  if (controls)
    rules.push(`  :where(${controls})${gate} {
    --ab-private-control-nested: var(--ab-private-in-glass) 0 0 transparent;
    --ab-surface-control-fill: var(--ab-private-in-glass, var(--ab-private-if-glass) var(--ab-private-if-transparent) var(--ab-material-control-fill));
    --ab-surface-control-shadow: var(--ab-private-control-nested, var(--ab-private-control-edge));
    --ab-surface-control-backdrop: var(--ab-private-in-glass, var(--ab-private-control-filter));
  }`);
  const bars = of("bar");
  if (bars)
    rules.push(`  :where(${bars})${gate} {
    --ab-private-bar-nested: var(--ab-private-in-glass) none;
    --ab-surface-bar-fill: var(--ab-private-in-glass, var(--ab-private-if-glass) var(--ab-private-if-transparent) var(--ab-material-text-fill));
    --ab-surface-bar-shadow: var(--ab-private-bar-nested, var(--ab-private-control-edge));
    --ab-surface-bar-backdrop: var(--ab-private-in-glass, var(--ab-private-bar-filter));
    --ab-private-text-contrast: var(--ab-material-text-contrast);
    --ab-private-glass-fill: ${glassFill("bar")};
  }`);
  return rules.length
    ? `@layer abgin.design {
${rules.join("\n")}
}
`
    : "";
}

/** The glass shape tokens, resolved on each surface. */
function surfaceShapeRules(surfaces: string): string {
  return `  /* Resolved on each surface, so the shape applies in the glass design only: in the standard design both
     are invalid and components keep their own radius and circular corners. */
  ${surfaces} {
    --ab-shape-radius: var(--ab-private-if-glass) var(--ab-glass-radius);
    --ab-shape-smoothing: var(--ab-private-if-glass) var(--ab-glass-corner-smoothing);
  }
`;
}

/**
 * The surface rules of an opt-in component (D-88): its classes are not in the bundled glass base, so its glass
 * stylesheet carries the token, shape, and nesting rules for its own surfaces.
 */
export function optionalSurfaceCss(entries: readonly SurfaceEntry[]): string {
  const material = entries.filter(hostsMaterial);
  if (!material.length) return "";
  const surfaces = material.map((e) => e.selector).join(", ");
  const large = material
    .filter((e) => e.role !== "control")
    .map((e) => e.selector)
    .join(", ");
  return `/* Surface rules of this opt-in component, generated by packages/css/scripts/build.ts. */
@layer abgin.tokens {
${surfaceTokenRules("", surfaces, large || surfaces)}${surfaceShapeRules(surfaces)}}

${nestedSurfaceCss(material, false)}
${glassSlotRules(material)}`;
}

/**
 * Lightning CSS pass for the release targets; warnings fail the build. What it writes keeps every color as oklch()
 * (AGENTS.md, "Colors are oklch()"): Lightning CSS writes `transparent` as a hex of four zeros, which goes back to the
 * keyword, and any other color that is not oklch() fails the build.
 */
export function lower(code: string, filename: string, minify = false): string {
  const result = transform({
    filename,
    code: Buffer.from(code),
    minify,
    targets: browserslistToTargets(browserslist(TARGET_QUERY)),
    errorRecovery: false,
  });
  if (result.warnings.length) throw new Error(`${filename}: ${result.warnings.map((w) => w.message).join("; ")}`);
  const css = result.code.toString().replace(/#0000(?![\da-f])/gi, "transparent");
  onlyOklch(css, filename);
  return css;
}

/** Fails on a color in built CSS that is not oklch(): a hex, rgb(), hsl(), hwb() or a named color. Keywords such as
    `transparent` and `currentColor` stay. */
export function onlyOklch(css: string, filename: string): void {
  const found = new Set<string>();
  transform({
    filename,
    code: Buffer.from(css),
    errorRecovery: false,
    visitor: {
      Color(color) {
        // A system color, such as Field, is a keyword: it stays.
        if (typeof color !== "object") return;
        const c = color as { type: string; r?: number; g?: number; b?: number; alpha?: number };
        if (c.type === "rgb" && c.r === 0 && c.g === 0 && c.b === 0 && c.alpha === 0) return;
        if (["rgb", "hsl", "hwb"].includes(c.type)) found.add(JSON.stringify(color));
      },
    },
  });
  if (found.size) throw new Error(`${filename}: every color is oklch(), and these are not: ${[...found].join(", ")}`);
}

/** The classes a stylesheet defines, in alphabetical order. */
export function classesIn(css: string, filename = "classes.css"): string[] {
  const found = new Set<string>();
  transform({
    filename,
    code: Buffer.from(css),
    visitor: {
      Selector(selector) {
        const collect = (components: typeof selector): void => {
          for (const c of components) {
            if (c.type === "class") found.add(c.name);
            else if (c.type === "pseudo-class" && c.kind !== "host" && "selectors" in c) c.selectors.forEach(collect);
            else if (c.type === "pseudo-class" && (c.kind === "nth-child" || c.kind === "nth-last-child"))
              c.of?.forEach(collect);
          }
        };
        collect(selector);
      },
    },
  });
  return [...found].sort();
}

/** Every component with its rules expanded, in alphabetical order; no component relies on the order of others. */
export function readComponents(): { meta: Component; css: string }[] {
  // ABGIN_EXTRA_COMPONENTS adds the components of another folder, for the test that a new component gets every style
  // with no style edit (tests/samples). Unset, only the components of @abgin/css are read.
  const dirs = [join(SRC, "components"), ...(process.env["ABGIN_EXTRA_COMPONENTS"] ?? "").split(";").filter(Boolean)];
  const shared = (name: string): string => readText(join(SRC, "shared", `${name}.css`));
  // Sorted by name, so code comes before code-entry ("code.json" sorts after "code-entry.json").
  const nameOf = (file: string): string => basename(file).slice(0, -".json".length);
  return dirs
    .flatMap((dir) => readdirSync(dir).map((f) => join(dir, f)))
    .filter((f) => f.endsWith(".json"))
    .sort((a, b) => (nameOf(a) < nameOf(b) ? -1 : 1))
    .map((path) => {
      const [dir, file] = [dirname(path), basename(path)];
      const meta = JSON.parse(readText(join(dir, file))) as Component;
      validate(meta, file);
      const component = { meta, css: expand(readText(join(dir, `${meta.name}.css`)), meta, shared) };
      // The metadata is the class API: the stylesheets define exactly its classes, and only classes of the component.
      const defined = classesIn(component.css).filter((c) => isOwn(c, meta));
      const declared = classesOf(meta).sort();
      const missing = declared.filter((c) => !defined.includes(c));
      const extra = defined.filter((c) => !declared.includes(c));
      if (missing.length || extra.length)
        throw new Error(
          `${file}: classes without rules: ${missing.join(", ")}; rules without metadata: ${extra.join(", ")}`,
        );
      return component;
    });
}

const readText = (file: string): string => readFileSync(file, "utf8");

export interface BuildOutput {
  files: Map<string, string>;
  model: TokenModel;
}

/** Produces every output file (path relative to dist) without writing anything. */
export function buildCss(): BuildOutput {
  const model = loadTokens();
  const components = readComponents();
  const bundled = components.filter((c) => !c.meta.optional);
  const tokens = tokensBody(model);
  const base = readText(join(SRC, "base.css"));
  const utilities = readText(join(SRC, "utilities.css"));
  // Lightning CSS shortens a layer statement that is followed by layer blocks (it kept only the first name), so
  // the body is lowered on its own and the complete order statement is prepended afterwards.
  const file = (body: string, name = "body.css"): string => `${LAYERS}\n\n${lower(body, name)}`;
  const files = new Map<string, string>();
  files.set("layers.css", `${LAYERS}\n`);
  files.set("tokens.css", file(tokens.all));
  files.set("themes/light.css", file(tokens.light));
  files.set("themes/dark.css", file(tokens.dark));
  // The other themes, one theme file each in themes/, as a family: a light one and its dark one (scripts/themes.ts).
  const [light, dark] = model.themes as [ThemeTokens, ThemeTokens];
  const themeProblems: string[] = [];
  for (const family of model.families)
    files.set(
      `themes/${family.name}.css`,
      file(
        familyCss(
          family,
          (scheme) => (scheme === "light" ? themeBody(light, dark, "light") : themeBody(dark, light, "dark")),
          themeProblems,
          model.rules,
        ),
        `themes/${family.name}.css`,
      ),
    );
  if (themeProblems.length) throw new Error(`Theme validation failed:\n- ${themeProblems.join("\n- ")}`);
  files.set(
    "themes.json",
    `${JSON.stringify(
      {
        version: 1,
        themes: model.families.map((f) => ({
          name: f.name,
          label: f.label,
          ...(f.light.native ? { native: f.light.native } : {}),
          light: f.light.name,
          dark: f.dark.name,
          css: `themes/${f.name}.css`,
          description: f.light.description,
        })),
      },
      null,
      2,
    )}\n`,
  );
  files.set("base.css", file(base));
  files.set("utilities.css", file(utilities));
  for (const name of OPTIONAL_STYLESHEETS) files.set(name, file(readText(join(SRC, name)), name));
  for (const c of components) files.set(`components/${c.meta.name}.css`, file(c.css));
  const componentCss = bundled.map((c) => c.css).join("\n");
  files.set("standard.css", file([tokens.all, base, componentCss, utilities].join("\n")));
  files.set("surfaces.json", `${JSON.stringify(manifest(components.map((c) => c.meta)), null, 2)}\n`);
  // Every part a style draws by its role: the surfaces, and the roles of components.json (docs/LOOK_CONTRACT.md).
  const looks = [
    ...manifest(components.map((c) => c.meta))
      .surfaces.filter((s) => s.look !== false)
      .map(({ selector, role }) => ({ selector, role })),
    ...components.flatMap((c) => c.meta.roles ?? []),
  ].sort((x, y) => x.role.localeCompare(y.role) || x.selector.localeCompare(y.selector));
  files.set("roles.json", `${JSON.stringify({ version: 1, roles: looks }, null, 2)}\n`);
  // The classes of every entry point, for `@abgin/css/select` (D-86).
  const classes: ClassManifest = {
    version: 2,
    components: Object.fromEntries(
      components.map((c) => [
        c.meta.name,
        { classes: classesOf(c.meta).sort(), ...(c.meta.requires ? { requires: c.meta.requires } : {}) },
      ]),
    ),
    designs: {},
    themes: Object.fromEntries(
      model.families.map((f) => [
        f.name,
        { label: f.label, light: f.light.name, dark: f.dark.name, css: `themes/${f.name}.css` },
      ]),
    ),
    utilities: classesIn(utilities),
  };
  files.set("classes.json", `${JSON.stringify(classes, null, 2)}\n`);
  // What each part draws with of its own, wherever the rule is: `.join .btn::after` is the button's.
  const owned = new Set(components.flatMap((c) => classesOf(c.meta)));
  const used = pseudoUse(components.map((c) => c.css).join("\n"), owned);
  const free = freeOf(used);
  files.set(
    "components.json",
    `${JSON.stringify({ version: 1, components: components.map((c) => publish(c.meta, free)) }, null, 2)}\n`,
  );
  // The theme file's schema and the ready-made theme files, as they are: what a theme file may extend or start from.
  files.set("theme.schema.json", readFileSync(join(ROOT, "theme.schema.json"), "utf8"));
  files.set("vite-client.d.ts", readFileSync(join(SRC, "vite-client.d.ts"), "utf8"));
  for (const name of readdirSync(join(ROOT, "themes")).filter((n) => n.endsWith(".theme.json")))
    files.set(`themes/${name}`, readFileSync(join(ROOT, "themes", name), "utf8"));
  files.set(
    "tokens.json",
    `${JSON.stringify(
      {
        system: Object.fromEntries([...model.system.values()].map((t) => [cssName(t.path), cssValue(t)])),
        material: Object.fromEntries([...model.material.values()].map((t) => [t.path, cssValue(t)])),
        themes: Object.fromEntries(
          model.themes.map((t) => [
            t.name,
            {
              floors: t.floors,
              tokens: Object.fromEntries([...t.tokens.values()].map((x) => [cssName(x.path), cssValue(x)])),
            },
          ]),
        ),
      },
      null,
      2,
    )}\n`,
  );
  return { files, model };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { files, model } = buildCss();
  const dist = join(ROOT, "dist");
  rmSync(dist, { recursive: true, force: true });
  // The compiler emits `select.js` into the same directory; without its record it emits everything again.
  rmSync(join(ROOT, "tsconfig.tsbuildinfo"), { force: true });
  for (const [name, code] of files) {
    mkdirSync(dirname(join(dist, name)), { recursive: true });
    writeFileSync(join(dist, name), code);
  }
  const floors = model.themes.map((t) => `${t.name} ${t.floors.neutral}/${t.floors.color}`).join(", ");
  console.log(`@abgin/css: ${files.size} files written to dist (legibility floors neutral/color: ${floors}).`);
}
