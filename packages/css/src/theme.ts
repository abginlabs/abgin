// `@abgin/css/theme`: makes a complete theme from a few choices, and checks it the way the token build checks the
// built-in themes (DESIGN_TOKENS.md, Color). No dependencies and no file access: pass the contents of
// `@abgin/css/tokens.json`, which holds the built-in themes a new theme starts from.
//
// The token build uses `deriveTheme` and the declaration writers below for the built-in themes, so a theme made here
// gets the same legibility floors, the same shares of the text color for colored text, and the same checks.

import {
  composite,
  contrast,
  fitGamut,
  formatOklch,
  legibilityFloor,
  mixOklab,
  mixOklch,
  oklchToSrgb,
  parseColor,
  type Oklch,
  colorProblem,
  type Rgb,
} from "./color.ts";
import { keptName } from "./kept.ts";
import { readable } from "./readable.ts";

/** Reading and writing colors, for the fields of a theme editor. */
export {
  COLOR_FORMATS,
  colorProblem,
  formatHex,
  formatOklch,
  isOklch,
  oklchProblem,
  parseColor,
  readColor,
  toOklch,
  writeColor,
  writeCssColors,
  type ColorFormat,
  type ColorNote,
  type Oklch,
  type WrittenColor,
  type WrittenCss,
} from "./color.ts";

export const ROLES = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"] as const;
export type Role = (typeof ROLES)[number];

/** Shares of the text color in muted text and in the borders of form controls. */
export const MUTED = 0.72;
export const BORDER_STRONG = 0.56;

/** The colors a theme is checked with. `tint` is `--ab-material-tint`; `focus` and `halo` draw the focus ring. */
export type ColorName =
  "base-100" | "base-200" | "base-300" | "base-content" | Role | `${Role}-content` | "tint" | "focus" | "halo";
export type ThemeColors = Readonly<Record<ColorName, Oklch>>;

export interface ThemeRules {
  /** `material.min-contrast`: labels on glass. */
  readonly minContrast: number;
  /** `material.text-contrast`: the label color on surfaces that hold text of any kind. */
  readonly textContrast: number;
  readonly hoverMix: number;
  readonly softMix: number;
  /** Presets whose filter narrows the backdrop (vivid), with the parameters of that filter. */
  readonly narrow: Readonly<
    Record<string, { readonly brightness: number; readonly dim: number; readonly contrast: number }>
  >;
}

export interface Floors {
  neutral: number;
  color: number;
  text: number;
  soft: number;
  roles: Record<Role, number>;
}

export interface ContrastCheck {
  /** What was measured, such as "text on base-200". */
  readonly what: string;
  readonly ratio: number;
  readonly min: number;
}

export interface DerivedTheme {
  /** Legibility floors of the CSS material (D-58). */
  floors: Floors;
  /** Share of the text color in each semantic color when it is used as text (0 to 1, D-89). */
  ink: Record<Role, number>;
  /** Shares of the text color on glass: semantic colors as text, muted text, and control borders. */
  glass: { ink: Record<Role, number>; muted: number; border: number };
  /** Floors and text shares of each narrow preset, derived over the backdrop range its filter leaves. */
  narrow: Record<string, Floors & { ink: Record<Role, number> }>;
  /** Every contrast that was measured against a fixed minimum. */
  checks: ContrastCheck[];
  /** What fails, in words; empty when the theme passes. */
  problems: string[];
}

const ceil2 = (n: number): number => Math.ceil(n * 100 - 1e-9) / 100;
const toRgb = (c: Oklch): Rgb => oklchToSrgb(c).rgb;
const BASES = ["base-100", "base-200", "base-300"] as const;
/**
 * How far toward black the inner shade of a dish reaches under a word, on a light page: Neumorphism's badge is a dish
 * pressed into the page, its word in its color, and Firefox and Safari blur that shade a little further in than Chrome.
 */
const SHADED_DISH = 0.02;

/** The legibility floors and text shares a theme needs, and whether its colors pass the contrast checks. */
export function deriveTheme(colors: ThemeColors, rules: ThemeRules): DerivedTheme {
  const problems: string[] = [];
  const checks: ContrastCheck[] = [];
  const target = rules.minContrast;
  const check = (what: string, a: Oklch, b: Oklch, min: number): void => {
    const ratio = contrast(toRgb(a), toRgb(b));
    checks.push({ what, ratio, min });
    if (ratio < min) problems.push(`${what}: ${ratio.toFixed(2)}:1, needs ${String(min)}:1`);
  };
  const perRole = (share: (role: Role) => number): Record<Role, number> =>
    Object.fromEntries(ROLES.map((role) => [role, share(role)])) as Record<Role, number>;

  for (const fill of BASES) check(`text on ${fill}`, colors["base-content"], colors[fill], 4.5);
  for (const role of ROLES) check(`${role}-content on ${role}`, colors[`${role}-content`], colors[role], 4.5);
  // A two-tone focus indicator keeps sqrt(ring/halo) against any adjacent color, so 9:1 guarantees 3:1.
  check("focus ring against its halo", colors.focus, colors.halo, 9);
  check("focus ring against base-100", colors.focus, colors["base-100"], 3);

  // Legibility floors of the CSS material, including the hover tint.
  const tint = colors.tint;
  const tints = [tint, mixOklch(colors["neutral-content"], tint, rules.hoverMix)].map(toRgb);
  const neutral = Math.max(
    ...[colors["base-content"], colors["neutral-content"]].flatMap((fg) =>
      tints.map((t) => legibilityFloor(toRgb(fg), t, target * 1.02)),
    ),
  );
  const roles = perRole((role) => {
    const fill = colors[role];
    const hovered = mixOklch(colors[`${role}-content`], fill, rules.hoverMix);
    return ceil2(
      Math.max(
        ...[fill, hovered].map((f) => legibilityFloor(toRgb(colors[`${role}-content`]), toRgb(f), target * 1.02)),
      ),
    );
  });

  // Semantic colors as text (D-89): the smallest share of the text color that keeps 4.5:1 on every base color and on
  // the soft fill of the color, hovered or not.
  const base = colors["base-100"];
  const content = colors["base-content"];
  const soft = (role: Role): Oklch => mixOklab(colors[role], base, rules.softMix);
  const inkColor = (role: Role, share: number): Oklch => mixOklab(content, colors[role], share);
  const smallest = (label: string, from: number, holds: (share: number) => boolean): number => {
    for (let share = from; share <= 1.0001; share += 0.01) if (holds(share)) return Math.round(share * 100) / 100;
    problems.push(`no share of the text color makes ${label} legible`);
    return 1;
  };
  const lightPage = content.l < base.l;
  const ink = perRole((role) => {
    const fills = BASES.map((p) => toRgb(colors[p]));
    if (lightPage) fills.push(toRgb(mixOklab({ l: 0, c: 0, h: 0, alpha: 1 }, colors["base-300"], SHADED_DISH)));
    // Neutral has no hue of its own: its text is the text color.
    return smallest(`${role} text`, role === "neutral" ? 1 : 0, (share) => {
      const text = inkColor(role, share);
      const hovered = mixOklab(text, soft(role), rules.hoverMix);
      return [...fills, toRgb(soft(role)), toRgb(hovered)].every((fill) => contrast(toRgb(text), fill) >= 4.6);
    });
  });
  const muted = mixOklab(content, base, MUTED);
  const border = mixOklab(content, base, BORDER_STRONG);
  for (const fill of BASES) {
    check(`muted text on ${fill}`, muted, colors[fill], 4.5);
    check(`control border on ${fill}`, border, colors[fill], 3);
  }

  // Text of any kind on glass (D-89). The floor holds the label color to a higher contrast; what that leaves decides
  // how much of the label color semantic text, muted text, and control borders need on such a surface.
  const textFloor = ceil2(legibilityFloor(toRgb(content), toRgb(tint), rules.textContrast * 1.02));
  const worst = (text: Oklch, fill: Oklch): number =>
    Math.min(...([0, 1] as const).map((v) => contrast(toRgb(text), composite(toRgb(fill), textFloor, [v, v, v]))));
  const onGlass = (text: Oklch, min: number): boolean => worst(text, tint) >= min * 1.02;
  const glass = {
    ink: perRole((role) =>
      smallest(`${role} text on glass`, ink[role], (share) => onGlass(inkColor(role, share), target)),
    ),
    muted: smallest("muted text on glass", MUTED, (share) => onGlass(mixOklab(content, base, share), target)),
    border: smallest("control borders on glass", BORDER_STRONG, (share) => onGlass(mixOklab(content, base, share), 3)),
  };
  // Soft and outline variants: that text on its own soft fill and on the tint, hovered or not.
  const softFloor = Math.max(
    textFloor,
    ...ROLES.flatMap((role) => {
      const text = inkColor(role, glass.ink[role]);
      const fills = [tint, soft(role)];
      return [...fills, ...fills.map((fill) => mixOklab(text, fill, rules.hoverMix))].map((fill) =>
        ceil2(legibilityFloor(toRgb(text), toRgb(fill), target * 1.02)),
      );
    }),
  );

  // Narrow presets: the same floors, over the darkest and lightest gray their filter leaves. The filter ends with
  // brightness and contrast, so whatever blur and saturation did, the backdrop lies within that range.
  const narrow = Object.fromEntries(
    Object.entries(rules.narrow).map(([preset, filter]) => {
      const clamp = (v: number): number => Math.min(1, Math.max(0, v));
      const squeeze = (v: number): number =>
        clamp((clamp(v * filter.brightness * (1 - filter.dim)) - 0.5) * filter.contrast + 0.5);
      const range = [squeeze(0), squeeze(1)] as const;
      const floorOf = (fg: Oklch, fill: Oklch, min: number): number =>
        ceil2(legibilityFloor(toRgb(fg), toRgb(fill), min, range));
      const worstOf = (text: Oklch, fill: Oklch, floor: number): number =>
        Math.min(...range.map((v) => contrast(toRgb(text), composite(toRgb(fill), floor, [v, v, v]))));
      const tintColors = [tint, mixOklch(colors["neutral-content"], tint, rules.hoverMix)];
      const label = Math.max(
        ...[colors["base-content"], colors["neutral-content"]].flatMap((fg) =>
          tintColors.map((t) => floorOf(fg, t, target * 1.02)),
        ),
      );
      const roleFloors = perRole((role) => {
        const fill = colors[role];
        const hovered = mixOklch(colors[`${role}-content`], fill, rules.hoverMix);
        return Math.max(...[fill, hovered].map((f) => floorOf(colors[`${role}-content`], f, target * 1.02)));
      });
      // Text of any kind: labels at 4.5:1 over the narrowed backdrop. Semantic text takes as much more of the text
      // color as it needs to keep 4.5:1 there too, at least its share on other glass.
      const text = Math.max(label, floorOf(content, tint, target * 1.02));
      const narrowInk = perRole((role) =>
        smallest(
          `${role} text on ${preset} glass`,
          glass.ink[role],
          (share) => worstOf(inkColor(role, share), tint, text) >= target * 1.02,
        ),
      );
      const narrowSoft = Math.max(
        text,
        ...ROLES.flatMap((role) => {
          const inked = inkColor(role, narrowInk[role]);
          const fills = [tint, soft(role)];
          return [...fills, ...fills.map((f) => mixOklab(inked, f, rules.hoverMix))].map((f) =>
            floorOf(inked, f, target * 1.02),
          );
        }),
      );
      const floors: Floors & { ink: Record<Role, number> } = {
        neutral: label,
        color: Math.max(...Object.values(roleFloors)),
        text,
        soft: narrowSoft,
        roles: roleFloors,
        ink: narrowInk,
      };
      return [preset, floors];
    }),
  );

  return {
    floors: {
      neutral: ceil2(neutral),
      color: Math.max(...Object.values(roles)),
      text: textFloor,
      soft: softFloor,
      roles,
    },
    ink,
    glass,
    narrow,
    checks,
    problems,
  };
}

const percent = (value: number): string => `${String(Math.round(value * 100))}%`;

/** The floors and text shares of a theme block, after its color tokens (D-58, D-75, D-89). */
export function derivedDeclarations(derived: DerivedTheme): string[] {
  const floors: [string, number][] = [
    ["", derived.floors.neutral],
    ["-color", derived.floors.color],
    ["-text", derived.floors.text],
    ["-soft", derived.floors.soft],
    ...ROLES.map((role): [string, number] => [`-${role}`, derived.floors.roles[role]]),
  ];
  // The public floors may be raised by an application; the private copies keep the derived values, and every fill
  // uses the higher of the two, so no material, preset, or override can lower a floor (D-75).
  return [
    ...floors.map(([suffix, value]) => `--ab-material-legibility-floor${suffix}: ${String(value)};`),
    ...floors.map(([suffix, value]) => `--ab-private-floor${suffix}: ${String(value)};`),
    ...ROLES.map((role) => `--ab-private-ink-${role}: ${percent(derived.ink[role])};`),
  ];
}

/** Semantic colors that can need a share of the text color; neutral always takes all of it. */
export const INKED_ROLES: readonly Role[] = ROLES.filter((role) => role !== "neutral");

/**
 * Shares of the text color on glass, for the glass stylesheet: what a theme block declares so the design rules can
 * add them where glass is on (D-89).
 */
export function glassDeclarations(derived: DerivedTheme): string[] {
  return [
    ...INKED_ROLES.flatMap((role) => [
      `--ab-private-ink-${role}-base: ${percent(derived.ink[role])};`,
      `--ab-private-ink-${role}-glass: ${String(Math.round((derived.glass.ink[role] - derived.ink[role]) * 100))}%;`,
    ]),
    `--ab-private-muted-glass: ${String(Math.round((derived.glass.muted - MUTED) * 100))}%;`,
    `--ab-private-border-glass: ${String(Math.round((derived.glass.border - BORDER_STRONG) * 100))}%;`,
  ];
}

/** The floors and text shares of a narrow preset in a theme block, for that preset's stylesheet (D-105). */
export function narrowDeclarations(derived: DerivedTheme, preset: string): string[] {
  const f = derived.narrow[preset];
  if (!f) throw new Error(`no floors for the preset ${preset}`);
  return [
    `--ab-private-${preset}-floor: ${String(f.neutral)};`,
    `--ab-private-${preset}-floor-text: ${String(f.text)};`,
    `--ab-private-${preset}-floor-soft: ${String(f.soft)};`,
    ...INKED_ROLES.map(
      (role) => `--ab-private-${preset}-ink-${role}: ${String(Math.round((f.ink[role] - derived.ink[role]) * 100))}%;`,
    ),
  ];
}

// ---- Making a theme from a few choices ----

export type Grays = "cool" | "neutral" | "warm" | "brand";
export type Density = "compact" | "regular" | "roomy";
export type GlassPreset = "clear" | "regular" | "frosted";
export type MotionPace = "relaxed" | "regular" | "quick";

export interface ThemeChoices {
  /** The brand color, as `oklch()`, hex or `rgb()`. Buttons, links, selection, and focus follow it. */
  readonly primary?: string;
  readonly secondary?: string;
  readonly accent?: string;
  /** The tint of the page and the grays: cool blue (the built-in look), neutral, warm, or the brand's own hue. */
  readonly grays?: Grays;
  /** Roundness of corners, from 0 (square) to 2 (twice the built-in radii). 1 keeps the built-in radii. */
  readonly roundness?: number;
  /** How tall controls are and how much space they keep. */
  readonly density?: Density;
  /** The glass material, from clear to frosted. */
  readonly glass?: GlassPreset;
  /** How fast things move. Reduced motion still turns motion off. */
  readonly motion?: MotionPace;
}

/** The part of `@abgin/css/tokens.json` a theme is made from. */
export interface TokenData {
  readonly system: Readonly<Record<string, string>>;
  readonly material: Readonly<Record<string, string>>;
  readonly themes: Readonly<Record<"light" | "dark", { readonly tokens: Readonly<Record<string, string>> }>>;
}

export interface ThemeScheme {
  readonly scheme: "light" | "dark";
  /** Every theme token, by CSS name, in the order of the built-in themes, as asked for. */
  readonly tokens: Readonly<Record<string, string>>;
  /** The colors the theme gets: those of `tokens` after the rule that keeps every text readable in any style. */
  readonly colors: ThemeColors;
  readonly derived: DerivedTheme;
  /** Every declaration of the scheme's block but color-scheme: the tokens as they come out, and what is derived. */
  readonly values: ReadonlyMap<string, string>;
}

export interface Theme {
  readonly choices: Readonly<Required<ThemeChoices>>;
  readonly light: ThemeScheme;
  readonly dark: ThemeScheme;
  /** The dials shared by both schemes (`--ab-roundness`, `--ab-density`), by CSS name, where they differ from the defaults. */
  readonly globals: Readonly<Record<string, string>>;
  /** The glass material's parameters, by CSS name, where it differs from the built-in regular glass. */
  readonly material: Readonly<Record<string, string>>;
  /** `--ab-motion-scale` where motion is on. */
  readonly motionScale: number;
  /** What fails, prefixed with the scheme; empty when the theme passes everywhere. */
  readonly problems: readonly string[];
  /** What passes but may not look as intended, such as buttons that barely stand out from the page. */
  readonly hints: readonly string[];
  /** What the built-in themes declare, by name, so `themeCss` can leave out what a theme doesn't change. */
  readonly builtIn: Readonly<Record<"light" | "dark", Readonly<Record<string, string>>>>;
}

export const DEFAULT_CHOICES: Readonly<Required<ThemeChoices>> = {
  primary: "",
  secondary: "",
  accent: "",
  grays: "cool",
  roundness: 1,
  density: "regular",
  glass: "regular",
  motion: "regular",
};

const COLOR_NAMES: Readonly<Record<ColorName, string>> = {
  ...(Object.fromEntries(
    ROLES.flatMap((role) => [
      [role, `--ab-color-${role}`],
      [`${role}-content`, `--ab-color-${role}-content`],
    ]),
  ) as Record<Role | `${Role}-content`, string>),
  "base-100": "--ab-color-base-100",
  "base-200": "--ab-color-base-200",
  "base-300": "--ab-color-base-300",
  "base-content": "--ab-color-base-content",
  tint: "--ab-material-tint",
  focus: "--ab-color-focus",
  halo: "--ab-focus-halo",
};

/** Theme tokens that are grays: they take the hue of `grays`. Shadows and the scrim are grays too. */
export const GRAY_TOKENS: readonly string[] = [
  "--ab-color-base-100",
  "--ab-color-base-200",
  "--ab-color-base-300",
  "--ab-color-base-content",
  "--ab-color-neutral",
  "--ab-color-neutral-content",
  "--ab-color-border",
  "--ab-color-scrim",
  "--ab-material-tint",
  "--ab-material-fill-opaque",
  "--ab-elevation-1",
  "--ab-elevation-2",
  "--ab-elevation-3",
  "--ab-elevation-4",
];
const GRAY_HUES: Readonly<Record<Exclude<Grays, "brand">, number | null>> = { cool: null, neutral: null, warm: 70 };

/** Light and dark text for a solid color, as the built-in themes use them. */
export const lightContent = (hue: number): Oklch => ({ l: 0.985, c: 0.008, h: hue, alpha: 1 });
export const darkContent = (hue: number, scheme: "light" | "dark"): Oklch => ({
  l: scheme === "light" ? 0.22 : 0.17,
  c: 0.03,
  h: hue,
  alpha: 1,
});

/**
 * A solid color and its text for one scheme. Light keeps the color as picked; dark lifts it to the lightness of the
 * built-in dark colors, as iOS does. The text is white when it reads well, dark otherwise; if neither reaches 4.5:1,
 * the color moves just far enough toward the side white text needs.
 */
function solid(picked: Oklch, scheme: "light" | "dark"): { fill: Oklch; content: Oklch } {
  let fill = fitGamut({ ...picked, alpha: 1, l: scheme === "dark" ? Math.max(picked.l, 0.72) : picked.l });
  const passes = (text: Oklch, f: Oklch): boolean => contrast(toRgb(text), toRgb(f)) >= 4.5;
  const light = lightContent(fill.h);
  const dark = darkContent(fill.h, scheme);
  const prefer = scheme === "light" ? [light, dark] : [dark, light];
  for (const text of prefer) if (passes(text, fill)) return { fill, content: text };
  // Neither reads: darken in light, lighten in dark, until the preferred text does.
  const text = prefer[0] ?? light;
  for (let step = 0; step < 100 && !passes(text, fill); step++)
    fill = fitGamut({ ...fill, l: fill.l + (scheme === "light" ? -0.005 : 0.005) });
  return { fill, content: text };
}

/** How near a brand's hue may come to the color of errors, in degrees, before the focus ring turns quiet. */
const LIKE_ERROR = 20;

/**
 * The focus ring in the brand's hue: dark in light, light in dark, and 9:1 against its halo. A field draws its line with
 * it, and one with a mistake draws a red line. So a brand that is as red as that gets a ring that is nearly gray.
 */
export function focusFor(primary: Oklch, halo: Oklch, scheme: "light" | "dark", error?: Oklch): Oklch {
  const apart = error ? Math.abs(((((primary.h - error.h) % 360) + 540) % 360) - 180) : 180;
  const most = apart < LIKE_ERROR ? 0.012 : 0.185;
  let focus = fitGamut({ l: scheme === "light" ? 0.4 : 0.78, c: Math.min(primary.c, most), h: primary.h, alpha: 1 });
  for (let step = 0; step < 100 && contrast(toRgb(focus), toRgb(halo)) < 9; step++)
    focus = fitGamut({ ...focus, l: focus.l + (scheme === "light" ? -0.005 : 0.005) });
  return focus;
}

const OKLCH_IN_TEXT = /oklch\(([\d.]+)% ([\d.]+) ([\d.]+)( \/ [\d.]+)?\)/g;

/** Moves the hue of every oklch() color in a value; `chroma` scales its chroma. */
export function regray(value: string, hue: number, chroma: number): string {
  return value.replace(OKLCH_IN_TEXT, (_, l: string, c: string, _h: string, alpha = "") => {
    const scaled = Number((Number(c) * chroma).toFixed(4));
    return `oklch(${l}% ${String(scaled)} ${String(Number(hue.toFixed(2)))}${alpha})`;
  });
}

/** The contrast rules of a theme, from `@abgin/css/tokens.json`. */
export function themeRules(data: TokenData): ThemeRules {
  const num = (record: Readonly<Record<string, string>>, key: string): number => {
    const value = record[key];
    if (value === undefined) throw new Error(`tokens.json has no ${key}`);
    return Number.parseFloat(value);
  };
  return {
    minContrast: num(data.material, "material.min-contrast"),
    textContrast: num(data.material, "material.text-contrast"),
    hoverMix: num(data.system, "--ab-state-hover-mix"),
    softMix: num(data.system, "--ab-state-soft-mix"),
    narrow: {
      vivid: {
        brightness: num(data.material, "presets.vivid.brightness"),
        dim: num(data.material, "presets.vivid.dim"),
        contrast: num(data.material, "presets.vivid.contrast"),
      },
    },
  };
}

function colorsOf(tokens: Readonly<Record<string, string>>): ThemeColors {
  return Object.fromEntries(
    Object.entries(COLOR_NAMES).map(([name, css]) => {
      const color = parseColor(tokens[css] ?? "");
      if (!color) throw new Error(`tokens.json has no color ${css}`);
      return [name, color];
    }),
  ) as Record<ColorName, Oklch>;
}

function scheme(choices: Required<ThemeChoices>, data: TokenData, name: "light" | "dark"): ThemeScheme {
  const tokens: Record<string, string> = { ...data.themes[name].tokens };
  const primary = choices.primary ? parseColor(choices.primary) : null;
  if (choices.grays !== "cool") {
    const hue = choices.grays === "brand" ? (primary?.h ?? 255) : (GRAY_HUES[choices.grays] ?? 255);
    const chroma = choices.grays === "neutral" ? 0 : choices.grays === "warm" ? 1.2 : 1;
    for (const key of GRAY_TOKENS) {
      const value = tokens[key];
      if (value !== undefined) tokens[key] = regray(value, hue, chroma);
    }
  }
  for (const role of ["primary", "secondary", "accent"] as const) {
    const picked = choices[role] ? parseColor(choices[role]) : null;
    if (!picked) continue;
    const { fill, content } = solid(picked, name);
    tokens[`--ab-color-${role}`] = formatOklch(fill);
    tokens[`--ab-color-${role}-content`] = formatOklch(content);
  }
  if (primary) {
    const halo = parseColor(tokens["--ab-focus-halo"] ?? "") ?? { l: name === "light" ? 1 : 0.1, c: 0, h: 0, alpha: 1 };
    const fill = parseColor(tokens["--ab-color-primary"] ?? "") ?? primary;
    tokens["--ab-color-focus"] = formatOklch(
      focusFor(fill, halo, name, parseColor(tokens["--ab-color-error"] ?? "") ?? undefined),
    );
  }
  return resolveScheme(name, tokens, themeRules(data), {}, changedRoles(tokens, data.themes[name].tokens));
}

/** The colors whose fill or text differs from the built-in theme's. */
export function changedRoles(
  tokens: Readonly<Record<string, string>>,
  builtIn: Readonly<Record<string, string>>,
): Role[] {
  return ROLES.filter((role) =>
    [`--ab-color-${role}`, `--ab-color-${role}-content`].some((key) => tokens[key] !== builtIn[key]),
  );
}

/**
 * A scheme's block from its tokens, through the same rule the ready-made themes go through (readable.ts): a color stays
 * as asked while its text reads on it in any style, and what is derived from the colors follows.
 */
export function resolveScheme(
  name: "light" | "dark",
  tokens: Readonly<Record<string, string>>,
  rules: ThemeRules,
  /** Values the theme sets beside its tokens, such as the shares of the text color it asks for (`--ab-private-ink-*`). */
  extra: Readonly<Record<string, string>> = {},
  /** The colors the theme sets; the others stay as built in. */
  roles: readonly Role[] = ROLES,
  /** The contrast text keeps on its color (readable.ts). */
  target = 4.5,
): ThemeScheme {
  const split = (line: string): [string, string] => {
    const colon = line.indexOf(": ");
    return [line.slice(0, colon), line.slice(colon + 2, -1)];
  };
  const asked = deriveTheme(colorsOf(tokens), rules);
  const values = new Map<string, string>([
    ["--ab-private-dark", name === "dark" ? "1" : "0"],
    ...Object.entries(tokens),
    ...[...derivedDeclarations(asked), ...glassDeclarations(asked)].map(split),
    ...Object.entries(extra),
  ]);
  readable(values, rules, name, roles, target);
  const colors = colorsOf(Object.fromEntries(values));
  const derived = deriveTheme(colors, rules);
  for (const line of Object.keys(derived.narrow).flatMap((preset) => narrowDeclarations(derived, preset))) {
    const [key, value] = split(line);
    values.set(key, value);
  }
  return { scheme: name, tokens, colors, derived, values };
}

/** One step of the density dial in rem (D-113): `--ab-density: -1` is compact, `1` is roomy. */
export const DENSITY_STEP = { space: 0.05, height: 0.25, padding: 0.125 } as const;
const DENSITY: Readonly<Record<Density, number>> = { compact: -1, regular: 0, roomy: 1 };
const MOTION: Readonly<Record<MotionPace, number>> = { relaxed: 1.25, regular: 1, quick: 0.8 };

function globalsOf(choices: Required<ThemeChoices>): Record<string, string> {
  // The dials work the radii and sizes out from these two numbers (tokens.css), in every region of the page.
  const globals: Record<string, string> = {};
  const roundness = Math.min(2, Math.max(0, choices.roundness));
  if (roundness !== 1) globals["--ab-roundness"] = String(Number(roundness.toFixed(4)));
  if (choices.density !== "regular") globals["--ab-density"] = String(DENSITY[choices.density]);
  return globals;
}

/** The parameters of the chosen glass preset, its GPU optics included, as `[data-material]` would set them. */
function materialOf(choices: Required<ThemeChoices>, data: TokenData): Record<string, string> {
  if (choices.glass === "regular") return {};
  const prefix = `presets.${choices.glass}.`;
  return Object.fromEntries(
    Object.entries(data.material)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => {
        const param = key.slice(prefix.length);
        return [param.startsWith("optics.") ? `--ab-optics-${param.slice(7)}` : `--ab-material-${param}`, value];
      }),
  );
}

/** Picked colors that are hard to tell apart from the page: they pass, but solid buttons in them barely show. */
function hintsOf(choices: Required<ThemeChoices>, schemes: readonly ThemeScheme[]): string[] {
  return schemes.flatMap((s) =>
    (["primary", "secondary", "accent"] as const)
      .filter((role) => choices[role])
      .flatMap((role) => {
        const ratio = contrast(toRgb(s.colors[role]), toRgb(s.colors["base-100"]));
        return ratio < 1.5
          ? [
              `${s.scheme}: ${role} is close to the page color (${ratio.toFixed(2)}:1), so solid buttons in it barely stand out.`,
            ]
          : [];
      }),
  );
}

/**
 * A complete light and dark theme from a few choices, starting from the built-in themes in `@abgin/css/tokens.json`.
 * Colors that are not picked keep their built-in values. Every color is checked as the token build checks the
 * built-in themes; `problems` lists what fails.
 */
export function createTheme(choices: ThemeChoices, data: TokenData): Theme {
  const picked: Required<ThemeChoices> = { ...DEFAULT_CHOICES, ...choices };
  for (const role of ["primary", "secondary", "accent"] as const)
    if (picked[role]) {
      const problem = colorProblem(picked[role]);
      if (problem) throw new Error(`${role}: ${problem}`);
    }
  const light = scheme(picked, data, "light");
  const dark = scheme(picked, data, "dark");
  const builtIn = (name: "light" | "dark"): Record<string, string> =>
    Object.fromEntries(declarationsOf(scheme(DEFAULT_CHOICES, data, name)));
  return {
    choices: picked,
    light,
    dark,
    builtIn: { light: builtIn("light"), dark: builtIn("dark") },
    globals: globalsOf(picked),
    material: materialOf(picked, data),
    motionScale: MOTION[picked.motion],
    problems: [...light.derived.problems.map((p) => `light: ${p}`), ...dark.derived.problems.map((p) => `dark: ${p}`)],
    hints: hintsOf(picked, [light, dark]),
  };
}

export interface ThemeCssOptions {
  /**
   * Without a name the theme replaces the built-in light and dark themes, and `auto` follows the system. With a name it
   * is a theme of its own: `data-theme="<name>"` for light and `data-theme="<name>-dark"` for dark.
   */
  readonly name?: string;
  /**
   * Every token, or only those that differ from the built-in themes. A named theme is always complete, because it can
   * sit inside either built-in theme; without a name the default leaves out what the Abgin stylesheets already declare.
   */
  readonly complete?: boolean;
}

/** Every declaration of a theme block: the color scheme, the tokens, and what is derived from them. */
function declarationsOf(s: ThemeScheme): [string, string][] {
  return [["color-scheme", s.scheme], ...s.values];
}

/** The theme as CSS to load after the Abgin stylesheets. */
export function themeCss(theme: Theme, options: ThemeCssOptions = {}): string {
  const name = options.name?.replace(/[^\w-]/g, "");
  const complete = name ? true : (options.complete ?? false);
  // The light block covers :root and auto as well, so what it writes the dark one writes too, even where that is the
  // built-in value: otherwise the light value would stay in the dark.
  const written = (s: ThemeScheme): [string, string][] =>
    declarationsOf(s).filter(([key, value]) => complete || theme.builtIn[s.scheme][key] !== value);
  const inLight = new Set(written(theme.light).map(([key]) => key));
  const lines = (values: readonly [string, string][]): string[] => values.map(([key, value]) => `${key}: ${value};`);
  const rule = (selector: string, body: readonly string[], indent: string): string[] =>
    body.length ? [`${indent}${selector} {`, ...body.map((line) => `${indent}  ${line}`), `${indent}}`] : [];
  const light = lines(written(theme.light));
  const dark = lines(
    declarationsOf(theme.dark).filter(
      ([key, value]) => complete || inLight.has(key) || theme.builtIn.dark[key] !== value,
    ),
  );
  const schemes = (light: readonly string[], dark: readonly string[]): string[] => {
    // A name follows the device, as auto does; <name>-light and <name>-dark hold a mode.
    if (name)
      return [
        ...rule(`[data-theme="${name}"], [data-theme="${name}-light"]`, light, "  "),
        ...rule(`[data-theme="${name}-dark"]`, dark, "  "),
        "  @media (prefers-color-scheme: dark) {",
        ...rule(`[data-theme="${name}"]`, dark, "    "),
        "  }",
      ];
    const auto = rule(':root:not([data-theme]), [data-theme="auto"]', dark, "    ");
    return [
      ...rule(':root, [data-theme="light"], [data-theme="auto"]', light, "  "),
      ...rule('[data-theme="dark"]', dark, "  "),
      ...(auto.length ? ["  @media (prefers-color-scheme: dark) {", ...auto, "  }"] : []),
    ];
  };
  // A color with less room for light and shade says so (readable.ts); a theme inside, whose colors have all of it, drops
  // the value. :where() weighs nothing, so the theme's own blocks still win.
  const shading = [...new Set([...light, ...dark].map((line) => line.slice(0, line.indexOf(":"))))].filter(
    (key) => key.startsWith("--ab-private-shading-") || key === "--ab-private-theme-field-focus",
  );
  const out = [
    ...rule(
      ":where([data-theme])",
      shading.map((key) => `${key}: initial;`),
      "  ",
    ),
    ...schemes(light, dark),
  ];
  // The second copy of what the styles change. A token that differs in one scheme only is written in both: the copy is
  // inherited, so a light one would reach a dark region inside. For the same reason any other theme inside drops it.
  const tokensOf = {
    light: Object.fromEntries(declarationsOf(theme.light)),
    dark: Object.fromEntries(declarationsOf(theme.dark)),
  };
  const kept = Object.keys(tokensOf.light).filter(
    (key) =>
      keptName(key) &&
      (name || tokensOf.light[key] !== theme.builtIn.light[key] || tokensOf.dark[key] !== theme.builtIn.dark[key]),
  );
  if (kept.length) {
    const copies = (tokens: Readonly<Record<string, string>>): string[] =>
      kept.map((key) => `${keptName(key)}: ${tokens[key] ?? "initial"};`);
    out.push(
      "  /* The same values again, for a Standard or Glass region inside a style of @abgin/styles. */",
      ...rule(
        ":where([data-theme])",
        kept.map((key) => `${keptName(key)}: initial;`),
        "  ",
      ),
      ...schemes(copies(tokensOf.light), copies(tokensOf.dark)),
    );
  }
  out.push(
    ...rule(
      ":root",
      Object.entries(theme.globals).flatMap(([key, value]) => [
        `${key}: ${value};`,
        ...(keptName(key) ? [`${keptName(key)}: ${value};`] : []),
      ]),
      "  ",
    ),
  );
  // Only where glass can blur: without backdrop-filter the glass stylesheet makes the material nearly opaque, and that
  // must keep winning. A [data-material] attribute still picks another preset for its part of the page.
  const material = rule(
    ":root",
    Object.entries(theme.material).map(([key, value]) => `${key}: ${value};`),
    "    ",
  );
  if (material.length)
    out.push("  @supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {", ...material, "  }");
  // Only where motion is on: reduced motion sets the scale to 0 earlier in the same layer, and must keep winning.
  if (theme.motionScale !== 1)
    out.push(
      "  @media (prefers-reduced-motion: no-preference) {",
      `    :root:not([data-motion="reduced"]) { --ab-motion-scale: ${String(theme.motionScale)}; }`,
      "  }",
    );
  if (!out.length) return "/* An Abgin theme with nothing changed yet: it looks like the built-in themes. */\n";
  const label = name
    ? `the "${name}" and "${name}-dark" themes`
    : "light and dark themes that take the place of the built-in ones";
  return `/* An Abgin theme: ${label}. Made with @abgin/css/theme; load it after the Abgin stylesheets. */
@layer abgin.tokens {
${out.join("\n")}
}
`;
}
