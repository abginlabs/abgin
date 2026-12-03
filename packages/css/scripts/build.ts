// Builds @abgin/css (BUILD_AND_DISTRIBUTION.md section 3): validates the token source, generates the CSS
// entry points and the surface manifest, and runs every file through Lightning CSS for the release targets.
// Usage: node scripts/build.ts (from packages/css). Fails on any token, contrast, gamut, or CSS error.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import browserslist from "browserslist";
import { browserslistToTargets, transform } from "lightningcss";
import {
  composite,
  contrast,
  legibilityFloor,
  mixOklab,
  mixOklch,
  oklchToSrgb,
  type Oklch,
  type Rgb,
} from "./color.ts";
import { classesOf, expand, isOwn, publish, SEMANTIC_ROLES, validate, type Component } from "./components.ts";
import type { ClassManifest } from "../src/select.ts";
import { manifest, materialSurfaces, nestedSurfaceCss, type ComponentMeta, type SurfaceEntry } from "./surfaces.ts";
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

export const LAYERS =
  "@layer abgin.reset, abgin.tokens, abgin.base, abgin.components, abgin.appearance, abgin.utilities;";
/** Standard-appearance targets (D-24); the release date is added when a release is cut (Phase 13). */
export const TARGET_QUERY = "baseline widely available with downstream";
export const OPTIONAL_STYLESHEETS = ["prose.css", "background.css"] as const;
export { SEMANTIC_ROLES } from "./components.ts";
const THEMES = ["light", "dark"] as const;
/** Shares of the text color in muted text and in the borders of form controls. */
const MUTED = 0.72;
const BORDER_STRONG = 0.56;
const PRESET_PARAMS = ["opacity", "blur", "saturation", "brightness", "dim", "contrast", "edge-strength"] as const;
/** Presets whose floors are derived over the backdrop range their own filter leaves (the vivid material). */
const NARROW_PRESETS = ["vivid"] as const;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const TOKENS = join(ROOT, "tokens");

export interface ThemeTokens {
  name: string;
  tokens: TokenSet;
  /** Derived at build time from the theme colors (D-58): neutral surfaces, the strictest semantic color, and
   *  each semantic color. */
  floors: { neutral: number; color: number; text: number; soft: number; roles: Record<Role, number> };
  /** Share of the text color in each semantic color when it is used as text (0 to 1, D-89). */
  ink: Record<Role, number>;
  /** Shares of the text color on glass (0 to 1, D-89): semantic colors as text, muted text, and control borders. */
  glass: { ink: Record<Role, number>; muted: number; border: number };
  /** Floors of the presets in NARROW_PRESETS, derived over the backdrop range their filter leaves. Labels on them use
   *  the full text color (muted text and borders too), and semantic text the share `ink` it needs there. */
  narrow: Record<
    string,
    {
      neutral: number;
      color: number;
      text: number;
      soft: number;
      roles: Record<Role, number>;
      ink: Record<Role, number>;
    }
  >;
}
type Role = (typeof SEMANTIC_ROLES)[number];

export interface TokenModel {
  system: TokenSet;
  material: TokenSet;
  themes: ThemeTokens[];
}

function oklch(token: Token): Oklch {
  const v = token.value as ColorValue;
  return { l: v.components[0], c: v.components[1], h: v.components[2], alpha: v.alpha ?? 1 };
}
function rgb(token: Token): Rgb {
  return oklchToSrgb(oklch(token)).rgb;
}
function get(set: TokenSet, path: string): Token {
  const token = set.get(path);
  if (!token) throw new Error(`missing token ${path}`);
  return token;
}
const ceil2 = (n: number): number => Math.ceil(n * 100 - 1e-9) / 100;

/** Loads and validates every token file; throws with every problem found. */
export function loadTokens(): TokenModel {
  const reference = readTokenFile(join(TOKENS, "reference.tokens.json"));
  const system = resolveTokens({
    "system.tokens.json": readTokenFile(join(TOKENS, "system.tokens.json")),
    "reference.tokens.json": reference,
  });
  const material = resolveTokens({ "material.tokens.json": readTokenFile(join(TOKENS, "material.tokens.json")) });
  const target = get(material, "material.min-contrast").value as number;
  const textTarget = get(material, "material.text-contrast").value as number;
  const hoverMix = get(system, "state.hover-mix").value as number;
  const problems: string[] = [];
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
    const check = (label: string, a: string, b: string, min: number): void => {
      const value = contrast(rgb(get(tokens, a)), rgb(get(tokens, b)));
      if (value < min) problems.push(`${name}: ${label} ${value.toFixed(2)}:1 is below ${min}:1`);
    };
    for (const fill of ["color.base-100", "color.base-200", "color.base-300"])
      check(`base-content on ${fill}`, "color.base-content", fill, 4.5);
    for (const role of SEMANTIC_ROLES)
      check(`${role}-content on ${role}`, `color.${role}-content`, `color.${role}`, 4.5);
    // A two-tone focus indicator keeps sqrt(ring/halo) against any adjacent color, so 9:1 guarantees 3:1.
    check("focus ring against halo", "color.focus", "focus.halo", 9);
    check("focus ring against base-100", "color.focus", "color.base-100", 3);
    // Legibility floors of the CSS material, including the hover tint.
    const tint = oklch(get(tokens, "material.tint"));
    const tints = [tint, mixOklch(oklch(get(tokens, "color.neutral-content")), tint, hoverMix)].map(
      (t) => oklchToSrgb(t).rgb,
    );
    const neutral = Math.max(
      ...["color.base-content", "color.neutral-content"].flatMap((fg) =>
        tints.map((t) => legibilityFloor(rgb(get(tokens, fg)), t, target * 1.02)),
      ),
    );
    const roles = Object.fromEntries(
      SEMANTIC_ROLES.map((role) => {
        const fill = oklch(get(tokens, `color.${role}`));
        const hovered = mixOklch(oklch(get(tokens, `color.${role}-content`)), fill, hoverMix);
        const floor = Math.max(
          ...[fill, hovered].map((f) =>
            legibilityFloor(rgb(get(tokens, `color.${role}-content`)), oklchToSrgb(f).rgb, target * 1.02),
          ),
        );
        return [role, ceil2(floor)];
      }),
    ) as Record<(typeof SEMANTIC_ROLES)[number], number>;
    // Semantic colors as text (D-89): the smallest share of the text color that keeps 4.5:1 on every base color and on
    // the soft fill of the color, hovered or not.
    const base = oklch(get(tokens, "color.base-100"));
    const content = oklch(get(tokens, "color.base-content"));
    const softMix = get(system, "state.soft-mix").value as number;
    const soft = (role: Role): Oklch => mixOklab(oklch(get(tokens, `color.${role}`)), base, softMix);
    const inkColor = (role: Role, share: number): Oklch =>
      mixOklab(content, oklch(get(tokens, `color.${role}`)), share);
    const toRgb = (c: Oklch): Rgb => oklchToSrgb(c).rgb;
    const smallest = (label: string, from: number, holds: (share: number) => boolean): number => {
      for (let share = from; share <= 1.0001; share += 0.01) if (holds(share)) return Math.round(share * 100) / 100;
      problems.push(`${name}: no share of base-content makes ${label} legible`);
      return 1;
    };
    const perRole = (share: (role: Role) => number): Record<Role, number> =>
      Object.fromEntries(SEMANTIC_ROLES.map((role) => [role, share(role)])) as Record<Role, number>;
    const ink = perRole((role) => {
      const fills = ["color.base-100", "color.base-200", "color.base-300"].map((p) => rgb(get(tokens, p)));
      // Neutral has no hue of its own: its text is the text color.
      return smallest(`${role} text`, role === "neutral" ? 1 : 0, (share) => {
        const text = inkColor(role, share);
        const hovered = mixOklab(text, soft(role), hoverMix);
        return [...fills, toRgb(soft(role)), toRgb(hovered)].every((fill) => contrast(toRgb(text), fill) >= 4.6);
      });
    });
    const muted = mixOklab(content, base, MUTED);
    for (const fill of ["color.base-100", "color.base-200", "color.base-300"]) {
      const value = contrast(toRgb(muted), rgb(get(tokens, fill)));
      if (value < 4.5) problems.push(`${name}: muted text on ${fill} ${value.toFixed(2)}:1 is below 4.5:1`);
      const line = contrast(toRgb(mixOklab(content, base, BORDER_STRONG)), rgb(get(tokens, fill)));
      if (line < 3) problems.push(`${name}: the control border on ${fill} ${line.toFixed(2)}:1 is below 3:1`);
    }
    // Text of any kind on glass (D-89). The floor holds the label color to a higher contrast; what that leaves decides
    // how much of the label color semantic text, muted text, and control borders need on such a surface.
    const textFloor = ceil2(legibilityFloor(rgb(get(tokens, "color.base-content")), toRgb(tint), textTarget * 1.02));
    const worst = (text: Oklch, fill: Oklch): number =>
      Math.min(...([0, 1] as const).map((v) => contrast(toRgb(text), composite(toRgb(fill), textFloor, [v, v, v]))));
    const onGlass = (text: Oklch, fills: readonly Oklch[], min: number): boolean =>
      fills.every((fill) => worst(text, fill) >= min * 1.02);
    const glass = {
      ink: perRole((role) =>
        smallest(`${role} text on glass`, ink[role], (share) => onGlass(inkColor(role, share), [tint], target)),
      ),
      muted: smallest("muted text on glass", MUTED, (share) => onGlass(mixOklab(content, base, share), [tint], target)),
      border: smallest("control borders on glass", BORDER_STRONG, (share) =>
        onGlass(mixOklab(content, base, share), [tint], 3),
      ),
    };
    // Soft and outline variants: that text on its own soft fill and on the tint, hovered or not.
    const softFloor = Math.max(
      textFloor,
      ...SEMANTIC_ROLES.flatMap((role) => {
        const text = inkColor(role, glass.ink[role]);
        const fills = [tint, soft(role)];
        return [...fills, ...fills.map((fill) => mixOklab(text, fill, hoverMix))].map((fill) =>
          ceil2(legibilityFloor(toRgb(text), toRgb(fill), target * 1.02)),
        );
      }),
    );
    // Narrow presets: the same floors, over the darkest and lightest gray their filter leaves. The filter ends with
    // brightness and contrast, so whatever blur and saturation did, the backdrop lies within that range.
    const narrow = Object.fromEntries(
      NARROW_PRESETS.map((preset) => {
        const param = (p: string): number => get(material, `presets.${preset}.${p}`).value as number;
        const clamp = (v: number): number => Math.min(1, Math.max(0, v));
        const squeeze = (v: number): number =>
          clamp((clamp(v * param("brightness") * (1 - param("dim"))) - 0.5) * param("contrast") + 0.5);
        const range = [squeeze(0), squeeze(1)] as const;
        const floorOf = (fg: Rgb, fill: Rgb, min: number): number => ceil2(legibilityFloor(fg, fill, min, range));
        const worstOf = (text: Oklch, fill: Oklch, floor: number): number =>
          Math.min(...range.map((v) => contrast(toRgb(text), composite(toRgb(fill), floor, [v, v, v]))));
        const label = Math.max(
          ...["color.base-content", "color.neutral-content"].flatMap((fg) =>
            tints.map((t) => floorOf(rgb(get(tokens, fg)), t, target * 1.02)),
          ),
        );
        const roleFloors = Object.fromEntries(
          SEMANTIC_ROLES.map((role) => {
            const fill = oklch(get(tokens, `color.${role}`));
            const hovered = mixOklch(oklch(get(tokens, `color.${role}-content`)), fill, hoverMix);
            return [
              role,
              Math.max(
                ...[fill, hovered].map((f) =>
                  floorOf(rgb(get(tokens, `color.${role}-content`)), toRgb(f), target * 1.02),
                ),
              ),
            ];
          }),
        ) as Record<Role, number>;
        // Text of any kind: labels at 4.5:1 over the narrowed backdrop. Semantic text takes as much more of the text
        // color as it needs to keep 4.5:1 there too, at least its share on other glass.
        const text = Math.max(label, floorOf(toRgb(content), toRgb(tint), target * 1.02));
        const narrowInk = perRole((role) =>
          smallest(
            `${role} text on ${preset} glass`,
            glass.ink[role],
            (share) => worstOf(inkColor(role, share), tint, text) >= target * 1.02,
          ),
        );
        const softFloor = Math.max(
          text,
          ...SEMANTIC_ROLES.flatMap((role) => {
            const ink = inkColor(role, narrowInk[role]);
            const fills = [tint, soft(role)];
            return [...fills, ...fills.map((f) => mixOklab(ink, f, hoverMix))].map((f) =>
              floorOf(toRgb(ink), toRgb(f), target * 1.02),
            );
          }),
        );
        return [
          preset,
          {
            neutral: label,
            color: Math.max(...Object.values(roleFloors)),
            text,
            soft: softFloor,
            roles: roleFloors,
            ink: narrowInk,
          },
        ];
      }),
    );
    return {
      name,
      tokens,
      narrow,
      floors: {
        neutral: ceil2(neutral),
        color: Math.max(...Object.values(roles)),
        text: textFloor,
        soft: softFloor,
        roles,
      },
      ink,
      glass,
    };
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
  return { system, material, themes };
}

function declarations(set: TokenSet, filter: (t: Token) => boolean = () => true): string {
  return [...set.values()]
    .filter(filter)
    .map((t) => `  ${cssName(t.path)}: ${cssValue(t)};`)
    .join("\n");
}

function themeBody(theme: ThemeTokens, scheme: string): string {
  const floors: [string, number][] = [
    ["", theme.floors.neutral],
    ["-color", theme.floors.color],
    ["-text", theme.floors.text],
    ["-soft", theme.floors.soft],
    ...SEMANTIC_ROLES.map((role): [string, number] => [`-${role}`, theme.floors.roles[role]]),
  ];
  // The public floors may be raised by an application; the private copies keep the derived values, and every fill
  // uses the higher of the two, so no material, preset, or override can lower a floor (D-75).
  return `  color-scheme: ${scheme};\n${declarations(theme.tokens)}
${floors.map(([suffix, value]) => `  --ab-material-legibility-floor${suffix}: ${value};`).join("\n")}
${floors.map(([suffix, value]) => `  --ab-private-floor${suffix}: ${value};`).join("\n")}
${SEMANTIC_ROLES.map((role) => `  --ab-private-ink-${role}: ${Math.round(theme.ink[role] * 100)}%;`).join("\n")}`;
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

/** tokens.css body: system tokens, both themes (R01 theme-resolution pattern), direction, motion preference. */
export function tokensBody(model: TokenModel): { all: string; light: string; dark: string } {
  const [light, dark] = model.themes as [ThemeTokens, ThemeTokens];
  const lightBlock = `  :root, [data-theme="light"], [data-theme="auto"] {\n${indent(themeBody(light, "light"))}\n  }`;
  const darkBlock = `  [data-theme="dark"] {\n${indent(themeBody(dark, "dark"))}\n  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme]), [data-theme="auto"] {\n${indent(indent(themeBody(dark, "dark")))}\n    }
  }`;
  const system = `  :root {
    --ab-prefix: "";
${indent(declarations(model.system, (t) => !t.path.startsWith("spring.")))}
${indent(declarations(model.system, (t) => t.path.startsWith("spring.")))}
${indent(springs(model.system))}
    --ab-motion-scale: 1;
    --ab-direction-sign: 1;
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
  }`;
  return {
    all: `/* Design tokens: generated by packages/css/scripts/build.ts from tokens/*.tokens.json. */\n@layer abgin.tokens {\n${system}\n  /* Themes: every block declares the complete set; auto follows the system at every depth. */\n${lightBlock}\n${darkBlock}\n${neutrals}\n${derived}\n}\n`,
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

/**
 * Shares of the text color, by token: in standard regions, and what glass adds (D-89). Values that are the same in every theme
 * are written where they are used, so themes declare only what differs between them.
 */
function glassShares(
  model: TokenModel,
): { name: string; base: string | null; add: string | null; declare: string[] }[] {
  const names = [...SEMANTIC_ROLES.map((role) => `ink-${role}`), "muted", "border"];
  const standard = (theme: ThemeTokens, name: string): number =>
    name === "muted" ? MUTED : name === "border" ? BORDER_STRONG : theme.ink[name.slice(4) as Role];
  const onGlass = (theme: ThemeTokens, name: string): number =>
    name === "muted" || name === "border" ? theme.glass[name] : theme.glass.ink[name.slice(4) as Role];
  const percent = (value: number): string => `${String(Math.round(value * 100))}%`;
  return names.map((name) => {
    const base = model.themes.map((t) => percent(standard(t, name)));
    const add = model.themes.map((t) => percent(onGlass(t, name) - standard(t, name)));
    const same = (values: string[]): string | null => (new Set(values).size === 1 ? (values[0] ?? null) : null);
    return {
      name,
      base: same(base),
      add: same(add),
      declare: model.themes.map((_, t) =>
        [
          same(base) === null ? `    --ab-private-${name}-base: ${base[t] ?? ""};` : "",
          same(add) === null ? `    --ab-private-${name}-glass: ${add[t] ?? ""};` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      ),
    };
  });
}

/** Whether semantic text of a role needs another share of the text color on a narrow preset than on other glass. */
function narrowInkVaries(model: TokenModel, preset: string, role: Role): boolean {
  return model.themes.some(
    (t) => Math.round((t.narrow[preset]?.ink[role] ?? 0) * 100) !== Math.round(t.glass.ink[role] * 100),
  );
}

function glassTextTokens(model: TokenModel): (theme: ThemeTokens) => string {
  const shares = glassShares(model);
  return (theme) => [...shares.map((share) => share.declare[model.themes.indexOf(theme)])].filter(Boolean).join("\n");
}

/** Text tokens on glass: redeclared where the theme, the appearance, or the transparency can change. */
function glassTextRules(model: TokenModel, boundaries: string): string {
  const shares = glassShares(model).filter((share) => share.add !== "0%");
  const value = (share: (typeof shares)[number]): string => {
    const add = `${share.add ?? `var(--ab-private-${share.name}-glass)`} * var(--ab-private-gw)`;
    return share.base === "0%"
      ? `calc(${add})`
      : `calc(${share.base ?? `var(--ab-private-${share.name}-base)`} + ${add})`;
  };
  return `  ${boundaries} {
${shares
  .map((share) =>
    share.name.startsWith("ink-")
      ? `    --ab-private-${share.name}: ${value(share)};`
      : `    --ab-color-${share.name === "muted" ? "muted" : "border-strong"}: color-mix(in oklab, var(--ab-color-base-content) ${value(share)}, var(--ab-color-base-100));`,
  )
  .join("\n")}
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
  const value = (f: ThemeTokens["narrow"][string], suffix: (typeof floors)[number]): number =>
    suffix === "" ? f.neutral : suffix === "-text" ? f.text : f.soft;
  const inks = glassShares(model).filter(
    (share) => share.name.startsWith("ink-") && narrowInkVaries(model, name, share.name.slice(4) as Role),
  );
  const tokens = (theme: ThemeTokens): string => {
    const f = theme.narrow[name];
    if (!f) throw new Error(`no floors for the preset ${name}`);
    return [
      ...floors.map((suffix) => `    --ab-private-${name}-floor${suffix}: ${String(value(f, suffix))};`),
      ...inks.map((share) => {
        const role = share.name.slice(4) as Role;
        return `    --ab-private-${name}-${share.name}: ${String(Math.round((f.ink[role] - theme.ink[role]) * 100))}%;`;
      }),
    ].join("\n");
  };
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

@layer abgin.appearance {
  /* Labels in the full text color on glass, muted text and control borders too; semantic text takes its share. */
  [data-material="${name}"], [data-material="${name}"] :is([data-theme], [data-appearance], [data-transparency]) {
    --ab-color-muted: color-mix(in oklab, var(--ab-color-base-content) ${share(MUTED)}, var(--ab-color-base-100));
    --ab-color-border-strong: color-mix(in oklab, var(--ab-color-base-content) ${share(BORDER_STRONG)}, var(--ab-color-base-100));
${inks.map((s) => `    --ab-private-${s.name}: calc(${s.base ?? `var(--ab-private-${s.name}-base)`} + var(--ab-private-${name}-${s.name}) * var(--ab-private-gw));`).join("\n")}
  }
}
`;
}

/** glass/base.css body: appearance switch, presets, preferences, derived material tokens, nested surfaces. */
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
  // Optical tokens (D-74): registered only, so the initial values apply until a preset or an author sets them.
  // They inherit like the other configuration; `light-angle` is stored in degrees and registered as <angle>.
  const optics = [...model.material.values()]
    .filter((t) => t.path.startsWith("optics."))
    .map((t) => {
      const angle = t.path.endsWith("-angle");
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
${themeBlocks(model, glassTextTokens(model))}
  /* Appearance switch: a weight and a space toggle (empty = on, initial = off). */
  :root, [data-appearance="standard"] { --ab-private-glass: 0; --ab-private-if-glass: initial; }
  [data-appearance="glass"] { --ab-private-glass: 1; --ab-private-if-glass: ; }
  /* Material presets (data-material); custom presets set the same properties. */
${presets
  .filter((name) => !(NARROW_PRESETS as readonly string[]).includes(name))
  .map(
    (name) =>
      `  ${name === "regular" ? ':root, [data-material="regular"]' : `[data-material="${name}"]`} {\n${presetBlock(model, name)}\n  }`,
  )
  .join("\n")}
  /* Transparency can only be reduced (D-27); reduced transparency and increased contrast use the opaque fill. */
  :root { --ab-private-transparent: 1; --ab-private-if-transparent: ; }
  [data-transparency="reduced"] { --ab-private-transparent: 0; --ab-private-if-transparent: initial; }
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
    :root, [data-transparency] { --ab-private-transparent: 0; --ab-private-if-transparent: initial; }
  }
  /* Forced colors removes every glass effect. */
  @media (forced-colors: active) {
    :root, [data-appearance] { --ab-private-glass: 0; --ab-private-if-glass: initial; }
  }
  /* Without backdrop-filter the tint carries legibility alone. */
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    :root, [data-material] { --ab-material-opacity: 0.88; }
  }
${surfaceTokenRules(":root, [data-theme], [data-appearance], [data-material], [data-transparency], ", surfaceBoundaries, largeBoundaries)}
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

@layer abgin.appearance {
${glassTextRules(model, ":root, [data-theme], [data-appearance], [data-transparency]")}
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

${nestedSurfaceCss(materialSurfaces(components))}`;
}

const fill = (thickness: string, standard: string): string =>
  `color-mix(in oklch, color-mix(in oklch, var(--ab-material-tint) calc(max(min(1, var(--ab-material-opacity) * var(${thickness})), var(--ab-material-legibility-floor), var(--ab-private-floor)) * 100%), transparent) calc(var(--ab-private-gw) * 100%), var(${standard}))`;
// For surfaces with text of any kind (D-89): the overlay material at the floor for such text.
const textFill = `color-mix(in oklab, color-mix(in oklab, var(--ab-material-tint) calc(max(min(1, var(--ab-material-opacity) * var(--ab-material-overlay-thickness)), var(--ab-material-legibility-floor-text), var(--ab-private-floor-text)) * 100%), transparent) calc(var(--ab-private-gw) * 100%), var(--ab-color-base-100))`;
// The dimming layer of a preset (DESIGN_TOKENS.md) darkens the backdrop below the tint: a black layer at alpha
// `dim` composited over the backdrop equals brightness(1 - dim). It narrows the backdrop's range toward black,
// which the legibility floors already cover (they are derived over black and white).
const filter = (thickness: string): string =>
  `var(--ab-private-if-glass) var(--ab-private-if-transparent) blur(calc(var(--ab-material-blur) * var(${thickness}))) saturate(var(--ab-material-saturation)) brightness(calc(var(--ab-material-brightness) * (1 - var(--ab-material-dim)))) contrast(var(--ab-material-contrast))`;

/** The derived material tokens, redeclared on the configuration roots and on surfaces (\`roots\` ends with ", " or is empty). */
function surfaceTokenRules(roots: string, surfaces: string, large: string): string {
  return `  /* Derived tokens combine theme, appearance, material, and transparency inputs, so they are redeclared on
     every element where one of those can change (DESIGN_TOKENS.md, Theme resolution). */
  ${roots}${surfaces} {
    --ab-private-gw: calc(var(--ab-private-glass) * var(--ab-private-transparent));
    --ab-material-control-fill: ${fill("--ab-material-control-thickness", "--ab-color-neutral")};
    --ab-private-control-filter: ${filter("--ab-material-control-thickness")};
    --ab-private-control-edge: var(--ab-private-if-glass) var(--ab-private-if-transparent) inset 0 0 0 var(--ab-material-edge-width) color-mix(in oklch, white calc(var(--ab-material-edge-strength) * 100%), transparent);
  }
  /* Bars and overlays, apart: a control on a page full of them would compute four more tokens it does not use. */
  ${roots}${large} {
    --ab-material-bar-fill: ${fill("--ab-material-bar-thickness", "--ab-color-base-100")};
    --ab-material-overlay-fill: ${fill("--ab-material-overlay-thickness", "--ab-color-base-100")};
    --ab-material-text-fill: ${textFill};
    --ab-private-bar-filter: ${filter("--ab-material-bar-thickness")};
    --ab-private-overlay-filter: ${filter("--ab-material-overlay-thickness")};
  }
`;
}

/** The glass shape tokens, resolved on each surface. */
function surfaceShapeRules(surfaces: string): string {
  return `  /* Resolved on each surface, so the shape applies in the glass appearance only: in the standard appearance both
     are invalid and components keep their own radius and circular corners. */
  ${surfaces} {
    --ab-private-shape-radius: var(--ab-private-if-glass) var(--ab-glass-radius);
    --ab-private-corner-smoothing: var(--ab-private-if-glass) var(--ab-glass-corner-smoothing);
  }
`;
}

/**
 * The surface rules of an opt-in component (D-88): its classes are not in the bundled glass base, so its glass
 * stylesheet carries the token, shape, and nesting rules for its own surfaces.
 */
export function optionalSurfaceCss(entries: readonly SurfaceEntry[]): string {
  const material = entries.filter((e) => e.role !== "container" && e.layer !== false);
  if (!material.length) return "";
  const surfaces = material.map((e) => e.selector).join(", ");
  const large = material
    .filter((e) => e.role !== "control")
    .map((e) => e.selector)
    .join(", ");
  return `/* Surface rules of this opt-in component, generated by packages/css/scripts/build.ts. */
@layer abgin.tokens {
${surfaceTokenRules("", surfaces, large || surfaces)}${surfaceShapeRules(surfaces)}}

${nestedSurfaceCss(material, false)}`;
}

/** Lightning CSS pass for the release targets; warnings fail the build. */
export function lower(code: string, filename: string, minify = false): string {
  const result = transform({
    filename,
    code: Buffer.from(code),
    minify,
    targets: browserslistToTargets(browserslist(TARGET_QUERY)),
    errorRecovery: false,
  });
  if (result.warnings.length) throw new Error(`${filename}: ${result.warnings.map((w) => w.message).join("; ")}`);
  return result.code.toString();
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
export function readComponents(): { meta: Component; css: string; glass: string | null }[] {
  const dir = join(SRC, "components");
  const shared = (name: string): string => readText(join(SRC, "shared", `${name}.css`));
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((file) => {
      const meta = JSON.parse(readText(join(dir, file))) as Component;
      validate(meta, file);
      const glassFile = join(SRC, "glass", `${meta.name}.css`);
      const component = {
        meta,
        css: expand(readText(join(dir, `${meta.name}.css`)), meta, shared),
        glass: exists(glassFile) ? expand(readText(glassFile), meta, shared) : null,
      };
      // The metadata is the class API: the stylesheets define exactly its classes, and only classes of the component.
      const defined = classesIn(`${component.css}\n${component.glass ?? ""}`).filter((c) => isOwn(c, meta));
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
const exists = (file: string): boolean => existsSync(file);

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
  const glassBase = glassBaseBody(
    model,
    bundled.map((c) => c.meta),
  );
  // Lightning CSS shortens a layer statement that is followed by layer blocks (it kept only the first name), so
  // the body is lowered on its own and the complete order statement is prepended afterwards.
  const file = (body: string, name = "body.css"): string => `${LAYERS}\n\n${lower(body, name)}`;
  const files = new Map<string, string>();
  files.set("layers.css", `${LAYERS}\n`);
  files.set("tokens.css", file(tokens.all));
  files.set("themes/light.css", file(tokens.light));
  files.set("themes/dark.css", file(tokens.dark));
  files.set("base.css", file(base));
  files.set("utilities.css", file(utilities));
  for (const name of OPTIONAL_STYLESHEETS) files.set(name, file(readText(join(SRC, name)), name));
  for (const c of components) {
    files.set(`components/${c.meta.name}.css`, file(c.css));
    if (c.glass)
      files.set(
        `glass/${c.meta.name}.css`,
        file(c.meta.optional ? `${optionalSurfaceCss(c.meta.surfaces)}\n${c.glass}` : c.glass),
      );
  }
  files.set("glass/base.css", file(glassBase));
  for (const name of NARROW_PRESETS) files.set(`glass/${name}.css`, file(narrowPresetBody(model, name)));
  const componentCss = bundled.map((c) => c.css).join("\n");
  const glassCss = [glassBase, ...bundled.map((c) => c.glass ?? "")].join("\n");
  files.set("standard.css", file([tokens.all, base, componentCss, utilities].join("\n")));
  files.set("glass.css", file(glassCss));
  files.set("abgin.css", file([tokens.all, base, componentCss, glassCss, utilities].join("\n")));
  files.set("surfaces.json", `${JSON.stringify(manifest(components.map((c) => c.meta)), null, 2)}\n`);
  // The classes of every entry point, for `@abgin/css/select` (D-86).
  const classes: ClassManifest = {
    version: 1,
    components: Object.fromEntries(
      components.map((c) => [
        c.meta.name,
        {
          classes: classesOf(c.meta).sort(),
          glass: c.glass !== null,
          ...(c.meta.requires ? { requires: c.meta.requires } : {}),
        },
      ]),
    ),
    utilities: classesIn(utilities),
  };
  files.set("classes.json", `${JSON.stringify(classes, null, 2)}\n`);
  files.set(
    "components.json",
    `${JSON.stringify({ version: 1, components: components.map((c) => publish(c.meta, c.glass !== null)) }, null, 2)}\n`,
  );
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
