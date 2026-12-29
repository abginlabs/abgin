// `@abgin/css/theme-file`: a whole theme in one small JSON file (docs/THEMES.md, theme.schema.json). Anything the file
// leaves out, the style decides or the built-in theme gives; anything it gives nudges the style and never replaces its
// character. The colors go through the same rule as the ready-made themes (readable.ts), so a text stays readable in
// every style. No dependencies and no file access: pass the file, `@abgin/css/tokens.json`, and the ready-made theme
// files a theme may start from.

import {
  colorProblem,
  contrast,
  fitGamut,
  formatOklch,
  inGamut,
  mixOklab,
  oklchToSrgb,
  parseColor,
  readColor,
  writeColor,
  writeCssColors,
  type ColorFormat,
  type ColorNote,
  type Oklch,
  type WrittenCss,
} from "./color.ts";
import { FIELD_LOOK_BASE, FIELD_LOOK_SLOTS, FIELD_LOOK_STYLES, FIELD_LOOKS, type FieldLook } from "./field-looks.ts";
import { keptName } from "./kept.ts";
import {
  changedRoles,
  darkContent,
  focusFor,
  GRAY_TOKENS,
  lightContent,
  regray,
  resolveScheme,
  ROLES,
  themeRules,
  type Role,
  type ThemeScheme,
  type TokenData,
} from "./theme.ts";

export type Mode = "light" | "dark";
export const MODES: readonly Mode[] = ["light", "dark"];
export const STYLES = ["standard", "glass", "neumorphism", "clay", "jelly", "skeuo"] as const;
export type StyleName = (typeof STYLES)[number];

/** The colors of a mode: the page, the eight colors and the text on each, and the lines. */
export const COLOR_KEYS = [
  "base-100",
  "base-200",
  "base-300",
  "base-content",
  "primary",
  "primary-content",
  "secondary",
  "secondary-content",
  "accent",
  "accent-content",
  "neutral",
  "neutral-content",
  "info",
  "info-content",
  "success",
  "success-content",
  "warning",
  "warning-content",
  "error",
  "error-content",
  "muted",
  "border",
  "border-strong",
  "scrim",
] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];
/** Lines that may also name another color of the theme, with how much of it shows: `"primary 13%"`. */
export const LINE_KEYS = ["separator", "connector"] as const;
export type LineKey = (typeof LINE_KEYS)[number];

export type ModeColors = Partial<Record<ColorKey | LineKey, string>> & {
  readonly ink?: Partial<Record<Role, number>>;
};

export interface ThemeDials {
  readonly radius?: { readonly small?: string; readonly control?: string; readonly box?: string };
  readonly size?: { readonly small?: string; readonly control?: string; readonly space?: string };
  readonly border?: { readonly width?: string; readonly strong?: string };
  readonly depth?: number;
  readonly noise?: number;
  /** `title-weight` is for a title font with few weights; `small-title` keeps it from the titles of rows and panels. */
  readonly font?: {
    readonly text?: string;
    readonly title?: string;
    readonly code?: string;
    readonly "small-title"?: string;
    readonly "title-weight"?: number;
  };
  readonly motion?: { readonly speed?: number };
  readonly glass?: { readonly opacity?: number; readonly blur?: string; readonly saturation?: number };
  /** The look of every form field in the theme, as the field-* classes give it: box when left out. */
  readonly field?: FieldLook;
}

export { FIELD_LOOKS, type FieldLook };

export interface StyleOverrides extends ThemeDials {
  readonly light?: ModeColors;
  readonly dark?: ModeColors;
}

/** A main color for a part of a page: the same in both modes (the other mode lifts or deepens it), or one for each. */
export type PrimaryColor = string | { readonly light?: string; readonly dark?: string };

export interface ThemeFile extends ThemeDials {
  readonly $schema?: string;
  readonly name: string;
  readonly label?: string;
  /** The name in its own language and script, such as صدف for Sadaf, for a page that shows both. */
  readonly native?: string;
  /** What the theme is, in a sentence, for a page that lists themes. */
  readonly description?: string;
  readonly version?: 1;
  /** The page's theme without data-theme: it takes the place of the built-in light and dark themes. */
  readonly default?: boolean;
  /** A ready-made theme this one starts from. */
  readonly extends?: string;
  /** The mode the page starts in. */
  readonly scheme?: "auto" | Mode;
  readonly light?: ModeColors | false;
  readonly dark?: ModeColors | false;
  /**
   * Other main colors for parts of a page, by name: `data-primary="cherry"` on a card or a section wears the one called
   * cherry. One color for both modes, or one for each.
   */
  readonly primaries?: Readonly<Record<string, PrimaryColor>>;
  readonly styles?: Partial<Record<StyleName, StyleOverrides>>;
}

/** The values a theme starts from when it gives none, for an editor. */
export const DEFAULTS = {
  radius: { small: "0.25rem", control: "0.5rem", box: "1rem" },
  size: { small: "0.25rem", control: "0.25rem", space: "0.25rem" },
  border: { width: "1px", strong: "2px" },
  depth: 1,
  noise: 0,
  motion: { speed: 1 },
  glass: { opacity: 0.55, blur: "12px", saturation: 1.8 },
} as const;

/** What each dial allows, in rem for lengths (a px value is read at 16px to the rem). */
export const LIMITS = {
  radius: { small: [0, 1], control: [0, 2], box: [0, 3] },
  size: { small: [0.2, 0.35], control: [0.2, 0.35], space: [0.2, 0.35] },
  border: { width: [0.0625, 0.25], strong: [0.0625, 0.375] },
  depth: [0, 2],
  noise: [0, 1],
  speed: [0.8, 2],
  weight: [100, 900],
  glass: { opacity: [0.2, 0.95], blur: [0, 2.5], saturation: [1, 2.5] },
} as const;

/** The font each name stands for; any other text is a font list of its own. */
export const FONTS: Readonly<Record<"system" | "rounded" | "serif" | "mono", string>> = {
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif',
  rounded: '"Abgin Nunito", Nunito, ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", sans-serif',
  serif: 'ui-serif, "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, Cambria, "Times New Roman", serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

/**
 * A font or a line that the style keeps as its own: what the file says when it leaves the choice to the style, as a
 * file with every option written out does. Clay and Jelly keep Nunito, and Neumorphism its own separator.
 */
export const STYLE_OWN = "style";

// ---- Checking a file ----

/** One thing wrong with a file: where, and what is wrong and what is allowed, in words. */
export interface ThemeProblem {
  readonly path: string;
  readonly message: string;
}

const NAME = /^[a-z][a-z0-9-]*$/;
const RESERVED = new Set(["light", "dark", "auto"]);
const DIALS = ["radius", "size", "border", "depth", "noise", "font", "motion", "glass", "field"] as const;
const TOP = new Set([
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
  ...DIALS,
]);
const LINE_REFERENCE = new RegExp(`^(${[...COLOR_KEYS].join("|")})(?:\\s+(\\d+(?:\\.\\d+)?)%)?$`);
const FONT_LIST = /^[^;{}<>\\]{1,300}$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const quote = (value: unknown): string =>
  typeof value === "string" ? `"${value}"` : value === undefined ? "nothing" : JSON.stringify(value);
const list = (names: readonly string[]): string => names.join(", ");

/** A length in rem: `0.5rem`, `8px`, or 0. Null when it is none of these. */
export function remOf(value: unknown): number | null {
  if (value === 0 || value === "0") return 0;
  if (typeof value !== "string") return null;
  const match = /^(\d*\.?\d+)(rem|px)$/.exec(value.trim());
  if (!match?.[1]) return null;
  return match[2] === "px" ? Number(match[1]) / 16 : Number(match[1]);
}

/**
 * Checks a theme file. Returns the file when it is right, and every problem otherwise, each with where it is and what
 * is allowed there.
 */
export function checkThemeFile(input: unknown): { file: ThemeFile | null; problems: ThemeProblem[] } {
  const problems: ThemeProblem[] = [];
  const add = (path: string, message: string): void => void problems.push({ path, message });
  if (!isObject(input)) {
    add(
      "",
      'a theme file is one JSON object, such as { "name": "ocean", "light": { "primary": "oklch(62% 0.19 255)" } }',
    );
    return { file: null, problems };
  }
  for (const key of Object.keys(input))
    if (!TOP.has(key))
      add(key, `is not a key of a theme file; the keys are ${list([...TOP].filter((k) => k !== "$schema"))}`);

  const { name } = input;
  if (typeof name !== "string" || !NAME.test(name))
    add(
      "name",
      `${name === undefined ? "is missing" : `${quote(name)} is not a name`}: lowercase letters, digits and -, starting with a letter, such as "ocean"`,
    );
  else if (RESERVED.has(name) || /-(light|dark)$/.test(name))
    add(
      "name",
      `"${name}" is taken: light, dark and auto are the built-in themes, and -light and -dark name a theme's modes`,
    );
  if (input["label"] !== undefined && (typeof input["label"] !== "string" || !input["label"].trim()))
    add("label", 'is the name people see, as text, such as "Ocean"');
  for (const key of ["native", "description"])
    if (input[key] !== undefined && typeof input[key] !== "string") add(key, "is text");
  if (input["version"] !== undefined && input["version"] !== 1)
    add("version", `${quote(input["version"])} is not a version: 1 is the only one`);
  if (input["default"] !== undefined && typeof input["default"] !== "boolean") add("default", "is true or false");
  if (input["extends"] !== undefined && (typeof input["extends"] !== "string" || !NAME.test(input["extends"])))
    add("extends", `${quote(input["extends"])} is not the name of a theme, such as "zarin"`);
  if (input["scheme"] !== undefined && !["auto", "light", "dark"].includes(input["scheme"] as string))
    add("scheme", `${quote(input["scheme"])} is not a mode: auto, light or dark`);

  for (const mode of MODES) {
    const colors = input[mode];
    if (colors === undefined || colors === false) continue;
    checkColors(colors, mode, add);
  }
  if (input["light"] === false && input["dark"] === false)
    add("light", "and dark can't both be false: a theme has at least one mode");
  if (input["scheme"] === "light" && input["light"] === false)
    add("scheme", "is light, and the theme has no light mode");
  if (input["scheme"] === "dark" && input["dark"] === false) add("scheme", "is dark, and the theme has no dark mode");
  if (input["scheme"] === "auto" && (input["light"] === false || input["dark"] === false))
    add("scheme", "is auto, which needs both modes; this theme has one");
  const primary = (mode: Mode): boolean => isObject(input[mode]) && input[mode]["primary"] !== undefined;
  if (input["extends"] === undefined && !primary("light") && !primary("dark"))
    add("light", "needs a primary color, or the file names a theme it extends: a theme starts from one of the two");

  const primaries = input["primaries"];
  if (primaries !== undefined && !isObject(primaries))
    add("primaries", 'is an object of main colors by name, such as { "cherry": "oklch(52% 0.2 18)" }');
  else
    for (const [key, value] of Object.entries(primaries ?? {})) {
      const at = `primaries.${key}`;
      if (!NAME.test(key)) add(at, 'is not a name: lowercase letters, digits and -, such as "cherry"');
      if (!isObject(value)) {
        const problem = colorProblem(value);
        if (problem) add(at, problem);
        continue;
      }
      if (!Object.keys(value).length) add(at, "is a color, or one for light and one for dark");
      for (const [mode, color] of Object.entries(value)) {
        const problem = (MODES as readonly string[]).includes(mode)
          ? colorProblem(color)
          : "is not a mode: light, dark";
        if (problem) add(`${at}.${mode}`, problem);
      }
    }

  checkDials(input, "", add);
  if (input["styles"] !== undefined) {
    if (!isObject(input["styles"])) add("styles", `is an object by style: ${list(STYLES)}`);
    else
      for (const [style, overrides] of Object.entries(input["styles"])) {
        const path = `styles.${style}`;
        if (!(STYLES as readonly string[]).includes(style)) {
          add(path, `is not a style: ${list(STYLES)}`);
          continue;
        }
        if (!isObject(overrides)) {
          add(path, "is an object of what this style wears in place of the theme's own values");
          continue;
        }
        for (const key of Object.keys(overrides))
          if (!(["light", "dark", ...DIALS] as string[]).includes(key))
            add(`${path}.${key}`, `is not something a style can change: ${list(["light", "dark", ...DIALS])}`);
        for (const mode of MODES)
          if (overrides[mode] !== undefined) checkColors(overrides[mode], `${path}.${mode}`, add);
        checkDials(overrides, `${path}.`, add);
      }
  }
  return { file: problems.length ? null : (input as unknown as ThemeFile), problems };
}

function checkColors(colors: unknown, path: string, add: (path: string, message: string) => void): void {
  if (!isObject(colors)) {
    add(path, 'is an object of colors, such as { "primary": "oklch(62% 0.19 255)" }, or false for no such mode');
    return;
  }
  for (const [key, value] of Object.entries(colors)) {
    const at = `${path}.${key}`;
    if (key === "ink") {
      if (!isObject(value)) {
        add(at, `is an object of shares from 0 to 1, by color: ${list(ROLES)}`);
        continue;
      }
      for (const [role, share] of Object.entries(value))
        if (!(ROLES as readonly string[]).includes(role)) add(`${at}.${role}`, `is not a color: ${list(ROLES)}`);
        else if (typeof share !== "number" || share < 0 || share > 1)
          add(`${at}.${role}`, `${quote(share)} is not a share: a number from 0 to 1`);
      continue;
    }
    if ((LINE_KEYS as readonly string[]).includes(key)) {
      if (value === STYLE_OWN) continue;
      if (typeof value !== "string" || (!readColor(value) && !LINE_REFERENCE.test(value.trim())))
        add(
          at,
          `${quote(value)} is not a line: a color, as oklch(), hex or rgb(), another color of the theme with how much of it shows, such as "primary 13%", or "style" for the style's own`,
        );
      continue;
    }
    if (!(COLOR_KEYS as readonly string[]).includes(key)) {
      add(at, `is not a color of a theme: ${list([...COLOR_KEYS, ...LINE_KEYS, "ink"])}`);
      continue;
    }
    const problem = colorProblem(value);
    if (problem) add(at, problem);
  }
}

function checkDials(
  input: Record<string, unknown>,
  prefix: string,
  add: (path: string, message: string) => void,
): void {
  const range = (path: string, value: unknown, [min, max]: readonly [number, number], unit: string): void => {
    if (typeof value !== "number" || value < min || value > max)
      add(path, `${quote(value)} is out of range: a number from ${String(min)} to ${String(max)}${unit}`);
  };
  const length = (path: string, value: unknown, [min, max]: readonly [number, number], px = false): void => {
    const rem = remOf(value);
    const show = (n: number): string => (px ? `${String(Math.round(n * 16 * 100) / 100)}px` : `${String(n)}rem`);
    if (rem === null)
      add(path, `${quote(value)} is not a length: a number with rem or px, such as "${show(min || max / 2)}"`);
    else if (rem < min - 1e-9 || rem > max + 1e-9)
      add(path, `${quote(value)} is out of range: from ${show(min)} to ${show(max)}`);
  };
  const group = <K extends string>(
    key: string,
    keys: readonly K[],
    check: (path: string, key: K, value: unknown) => void,
  ): void => {
    const value = input[key];
    if (value === undefined) return;
    const path = `${prefix}${key}`;
    if (!isObject(value)) {
      add(path, `is an object: ${list(keys)}`);
      return;
    }
    for (const [k, v] of Object.entries(value))
      if (!(keys as readonly string[]).includes(k)) add(`${path}.${k}`, `is not part of ${key}: ${list(keys)}`);
      else check(`${path}.${k}`, k as K, v);
  };
  group("radius", ["small", "control", "box"], (path, key, value) => {
    length(path, value, LIMITS.radius[key]);
  });
  group("size", ["small", "control", "space"], (path, key, value) => {
    length(path, value, LIMITS.size[key]);
  });
  group("border", ["width", "strong"], (path, key, value) => {
    length(path, value, LIMITS.border[key], true);
  });
  if (input["depth"] !== undefined) range(`${prefix}depth`, input["depth"], LIMITS.depth, ", from flat to deep");
  if (input["noise"] !== undefined)
    range(`${prefix}noise`, input["noise"], LIMITS.noise, ", from none to a coarse grain");
  group("font", ["text", "title", "code", "small-title", "title-weight"], (path, key, value) => {
    if (key === "title-weight") range(path, value, LIMITS.weight, ", from thin to black");
    else if (typeof value !== "string" || !(value in FONTS || value === STYLE_OWN || FONT_LIST.test(value)))
      add(
        path,
        `${quote(value)} is not a font: system, rounded, serif, mono, style (the style's own), or a font list such as "Inter, sans-serif"`,
      );
  });
  const field = input["field"];
  if (field !== undefined && !(FIELD_LOOKS as readonly unknown[]).includes(field))
    add(`${prefix}field`, `${quote(field)} is not a look of the fields: ${list(FIELD_LOOKS)}`);
  group("motion", ["speed"], (path, _key, value) => {
    range(path, value, LIMITS.speed, ", from calm to quick");
  });
  group("glass", ["opacity", "blur", "saturation"], (path, key, value) => {
    if (key === "blur") length(path, value, LIMITS.glass.blur, true);
    else range(path, value, LIMITS.glass[key], "");
  });
}

// ---- Making a theme of it ----

export interface ResolveOptions {
  /** The ready-made theme files a theme may extend, by name, such as `@abgin/css/themes/zarin.theme.json`. */
  readonly themes?: Readonly<Record<string, ThemeFile>>;
}

export interface ResolvedTheme {
  readonly file: ThemeFile;
  /** Each mode the theme has. */
  readonly modes: Partial<Record<Mode, ThemeScheme>>;
  /** Each mode's colors as a style of `styles` wears them, where they differ. */
  readonly styles: Partial<Record<StyleName, Partial<Record<Mode, ThemeScheme>>>>;
  /** Which colors of each mode the file gives, and which are worked out (an editor shows them apart). */
  readonly given: Partial<Record<Mode, ReadonlySet<ColorKey | LineKey>>>;
  /** What fails, prefixed with the mode; empty when every text reads. */
  readonly problems: readonly string[];
}

/** A file with the theme it extends under it, and its styles merged the same way. */
export function flatten(
  file: ThemeFile,
  themes: Readonly<Record<string, ThemeFile>> = {},
  seen: string[] = [],
): ThemeFile {
  if (!file.extends || file.extends === "light") return file;
  if (seen.includes(file.extends)) throw new Error(`extends: ${[...seen, file.extends].join(" → ")} goes in a circle`);
  const base = themes[file.extends];
  if (!base)
    throw new Error(
      `extends: "${file.extends}" is not a theme here; the ready-made ones are ${list(Object.keys(themes))}`,
    );
  const under = flatten(base, themes, [...seen, file.name]);
  const merge = <T extends object>(a: T | false | undefined, b: T | false | undefined): T | false | undefined =>
    b === false || b === undefined ? (b ?? a) : a === false || a === undefined ? b : { ...a, ...b };
  const out: Record<string, unknown> = { ...under, ...file, extends: undefined };
  for (const key of ["light", "dark", "radius", "size", "border", "font", "motion", "glass", "primaries"] as const)
    out[key] = merge(under[key] as object | false | undefined, file[key] as object | false | undefined);
  const styles: Record<string, StyleOverrides> = { ...(under.styles ?? {}) };
  for (const [style, overrides] of Object.entries(file.styles ?? {}))
    styles[style] = { ...(styles[style] ?? {}), ...overrides };
  out["styles"] = Object.keys(styles).length ? styles : undefined;
  delete out["extends"];
  // What names and tells the theme is its own: a theme made from Zarin isn't called Zarin.
  if (file.label === undefined) delete out["label"];
  if (file.native === undefined) delete out["native"];
  if (file.description === undefined) delete out["description"];
  if (under.default && file.default === undefined) out["default"] = false;
  return out as unknown as ThemeFile;
}

const toRgb = (c: Oklch): readonly [number, number, number] => oklchToSrgb(c).rgb;
const ratio = (a: Oklch, b: Oklch): number => contrast(toRgb(a), toRgb(b));

/** The text for a color: light or dark text, whichever the mode prefers and reads, else the one that reads best. */
function contentFor(fill: Oklch, mode: Mode): Oklch {
  const prefer =
    mode === "light"
      ? [lightContent(fill.h), darkContent(fill.h, mode)]
      : [darkContent(fill.h, mode), lightContent(fill.h)];
  for (const text of prefer) if (ratio(text, fill) >= 4.5) return text;
  return prefer.reduce((best, text) => (ratio(text, fill) > ratio(best, fill) ? text : best));
}

/** A color of one mode in the other: a dark mode lifts a color to the lightness of the built-in dark ones. */
function across(color: Oklch, to: Mode): Oklch {
  if (to === "dark") return fitGamut({ ...color, l: Math.max(color.l, 0.72) });
  return fitGamut({ ...color, l: color.l >= 0.8 ? color.l : Math.min(color.l, 0.5) });
}

/**
 * A line's color as CSS: another color of the theme, with how much of it shows (`primary 13%`), or a color as given,
 * in `oklch()`.
 */
export function lineValue(value: string): string {
  const reference = LINE_REFERENCE.exec(value.trim());
  if (!reference?.[1]) {
    const color = readColor(value);
    return color ? formatOklch(color) : value.trim();
  }
  const token = `var(--ab-color-${reference[1]})`;
  return reference[2] ? `color-mix(in oklch, ${token} ${reference[2]}%, transparent)` : token;
}

/** The tokens and other values of one mode: the built-in theme with what the file asks for, and what follows from it. */
function modeValues(
  mode: Mode,
  own: ModeColors | undefined,
  other: ModeColors | undefined,
  data: TokenData,
): { tokens: Record<string, string>; extra: Record<string, string>; given: Set<ColorKey | LineKey> } {
  const tokens: Record<string, string> = { ...data.themes[mode].tokens };
  const extra: Record<string, string> = {};
  const given = new Set<ColorKey | LineKey>();
  const builtIn = (key: string): Oklch => parseColor(tokens[key] ?? "") ?? { l: 0.5, c: 0, h: 0, alpha: 1 };
  const asked: Partial<Record<ColorKey, Oklch>> = {};
  for (const key of COLOR_KEYS) {
    const value = own?.[key];
    const color = value === undefined ? null : parseColor(value);
    if (color) {
      // The pale colors of the page lie half clear over each other in some styles. One brighter than an ordinary screen
      // can show leaves a cyan line at round corners in Chromium, so they stay inside sRGB, as the ones made below do.
      asked[key] = key.startsWith("base-") && key !== "base-content" && !inGamut(color) ? fitGamut(color) : color;
      given.add(key);
    }
  }
  // A mode the file doesn't give comes from the other one: its colors lifted or deepened, its page's tint over the
  // built-in page of this mode.
  if (!own && other) {
    for (const role of ROLES) {
      const color = other[role] === undefined ? null : parseColor(other[role]);
      if (color && role !== "neutral") asked[role] = across(color, mode);
    }
    const page = other["base-100"] === undefined ? null : parseColor(other["base-100"]);
    if (page)
      for (const key of ["base-100", "base-200", "base-300", "base-content"] as const) {
        const base = builtIn(`--ab-color-${key}`);
        asked[key] = { ...base, h: page.h, c: Math.min(key === "base-content" ? 0.03 : 0.04, page.c) };
      }
  }
  // The page: what it isn't given follows from the page color.
  const page = asked["base-100"];
  if (page) {
    const step = mode === "light" ? -1 : 1;
    asked["base-200"] ??= fitGamut({ ...page, l: page.l + step * 0.03, c: page.c * 1.2 });
    asked["base-300"] ??= fitGamut({ ...page, l: page.l + step * 0.07, c: page.c * 1.4 });
    if (!asked["base-content"]) {
      const usual = { ...builtIn("--ab-color-base-content"), h: page.h };
      const other = { ...builtIn(`--ab-color-base-content`), l: mode === "light" ? 0.95 : 0.23, h: page.h };
      asked["base-content"] = ratio(usual, page) >= 7 ? usual : other;
    }
    // The grays follow the page's hue, with as much color as it has; the built-in page keeps the built-in grays, so a
    // file that writes every color out makes the same theme as one that leaves them to the engine.
    const was = builtIn("--ab-color-base-100");
    if (formatOklch(page) !== formatOklch(was)) {
      const chroma = was.c > 0 ? Math.min(6, page.c / was.c) : 0;
      for (const key of GRAY_TOKENS) {
        const value = tokens[key];
        if (value !== undefined) tokens[key] = regray(value, page.h, chroma);
      }
      tokens["--ab-material-tint"] = formatOklch(
        fitGamut({ ...page, l: Math.min(0.995, page.l + (mode === "light" ? 0.005 : 0.06)), c: page.c * 0.75 }),
      );
      tokens["--ab-material-fill-opaque"] = formatOklch(asked["base-200"]);
    }
    asked.border ??= mixOklab(asked["base-content"], page, mode === "light" ? 0.18 : 0.23);
  }
  for (const role of ROLES) {
    const fill = asked[role];
    if (fill) asked[`${role}-content`] ??= contentFor(fill, mode);
  }
  const primary = asked.primary;
  if (primary && formatOklch(primary) !== formatOklch(builtIn("--ab-color-primary"))) {
    const halo = builtIn("--ab-focus-halo");
    tokens["--ab-color-focus"] = formatOklch(focusFor(primary, halo, mode, asked.error ?? builtIn("--ab-color-error")));
  }
  for (const [key, color] of Object.entries(asked) as [ColorKey, Oklch][]) {
    const hue = Number.isFinite(color.h) ? ((color.h % 360) + 360) % 360 : 0;
    const value = formatOklch({ ...color, h: hue, alpha: key === "scrim" ? color.alpha : 1 });
    if (`--ab-color-${key}` in tokens) tokens[`--ab-color-${key}`] = value;
    else extra[`--ab-color-${key}`] = value;
  }
  for (const key of LINE_KEYS) {
    const value = own?.[key];
    if (value === undefined || value === STYLE_OWN) continue;
    given.add(key);
    extra[key === "connector" ? "--ab-connector-color" : "--ab-color-separator"] = lineValue(value);
  }
  for (const [role, share] of Object.entries(own?.ink ?? {}))
    extra[`--ab-private-ink-${role}`] = `${String(Math.round(share * 100))}%`;
  return { tokens, extra, given };
}

/**
 * The theme a file describes: each of its modes worked out, checked, and readable in every style. Throws when the file
 * extends a theme that isn't in `options.themes`.
 */
export function resolveThemeFile(file: ThemeFile, data: TokenData, options: ResolveOptions = {}): ResolvedTheme {
  const flat = flatten(file, options.themes);
  const rules = themeRules(data);
  const colorsOf = (
    mode: Mode,
    f: { light?: ModeColors | false; dark?: ModeColors | false },
  ): ModeColors | undefined => (f[mode] === false ? undefined : f[mode]);
  // A grain over the page takes up to GRAIN_TAKES of the contrast of small text at noise 1 (measured on light and dark
  // pages): with one, text aims higher by just that, every color included, so it still reads at 4.5:1 under the grain.
  const noise = flat.noise ?? 0;
  const target = 4.5 / (1 - GRAIN_TAKES * noise);
  const roles = (values: { tokens: Record<string, string> }, mode: Mode): Role[] =>
    noise ? [...ROLES] : changedRoles(values.tokens, data.themes[mode].tokens);
  const modes: Partial<Record<Mode, ThemeScheme>> = {};
  const given: Partial<Record<Mode, ReadonlySet<ColorKey | LineKey>>> = {};
  for (const mode of MODES) {
    if (flat[mode] === false) continue;
    const other = mode === "light" ? "dark" : "light";
    const values = modeValues(mode, colorsOf(mode, flat), colorsOf(other, flat), data);
    modes[mode] = resolveScheme(mode, values.tokens, rules, values.extra, roles(values, mode), target);
    given[mode] = values.given;
  }
  const styles: ResolvedTheme["styles"] = {};
  for (const [style, overrides] of Object.entries(flat.styles ?? {}) as [StyleName, StyleOverrides][]) {
    for (const mode of MODES) {
      const other = mode === "light" ? "dark" : "light";
      // A mode the style leaves out is worked out from its other one, as the theme's own is, unless the theme sets it.
      const worked = !overrides[mode] && overrides[other] && flat[mode] === undefined;
      if (flat[mode] === false || (!overrides[mode] && !worked)) continue;
      const own = worked ? undefined : { ...(colorsOf(mode, flat) ?? {}), ...overrides[mode] };
      const values = modeValues(mode, own, { ...(colorsOf(other, flat) ?? {}), ...overrides[other] }, data);
      (styles[style] ??= {})[mode] = resolveScheme(
        mode,
        values.tokens,
        rules,
        values.extra,
        roles(values, mode),
        target,
      );
    }
  }
  const problems = MODES.flatMap((mode) => (modes[mode]?.derived.problems ?? []).map((p) => `${mode}: ${p}`));
  return { file: flat, modes, styles, given, problems };
}

// ---- Writing it as CSS ----

export interface ThemeFileCssOptions extends ResolveOptions {
  /** Leave out the rules of `styles` for these styles: a style that pairs with the theme carries them itself. */
  readonly skipStyles?: readonly StyleName[];
  /**
   * The form its colors are written in: `oklch` (the default), `hex` or `rgb`. Hex and rgb() show only sRGB; a color
   * outside it loses some chroma, at the same lightness and hue. Values the browser works out from other colors stay
   * formulas. `writeThemeFile` says which colors moved.
   */
  readonly format?: ColorFormat;
}

const number = (n: number): string => String(Number(n.toFixed(4)));

const fontValue = (font: string): string => (font in FONTS ? FONTS[font as keyof typeof FONTS] : font);

/** The values a theme's dials set, shared by both modes. */
function dialValues(dials: ThemeDials): [string, string][] {
  const out: [string, string][] = [];
  const rem = (value: string | undefined): string | null => {
    const n = remOf(value);
    return n === null ? null : `${number(n)}rem`;
  };
  const length = (property: string, value: string | undefined): void => {
    const v = rem(value);
    if (v !== null) out.push([property, v]);
  };
  length("--ab-theme-radius-small", dials.radius?.small);
  length("--ab-theme-radius-control", dials.radius?.control);
  length("--ab-theme-radius-box", dials.radius?.box);
  length("--ab-theme-size-small", dials.size?.small);
  length("--ab-theme-size-control", dials.size?.control);
  length("--ab-theme-space", dials.size?.space);
  const px = (value: string | undefined): string | null => {
    const n = remOf(value);
    return n === null ? null : `${number(n * 16)}px`;
  };
  const width = px(dials.border?.width);
  if (width) out.push(["--ab-border-width", width]);
  const strong = px(dials.border?.strong);
  if (strong) out.push(["--ab-border-width-strong", strong]);
  if (dials.depth !== undefined) out.push(["--ab-theme-depth", number(dials.depth)]);
  if (dials.noise !== undefined) out.push(["--ab-theme-noise", number(dials.noise)]);
  for (const part of ["text", "title", "code"] as const) {
    const font = dials.font?.[part];
    if (font !== undefined && font !== STYLE_OWN) out.push([`--ab-theme-font-${part}`, fontValue(font)]);
  }
  const small = dials.font?.["small-title"];
  const ownSmall = small !== undefined && small !== STYLE_OWN;
  if (ownSmall)
    out.push([
      "--ab-theme-font-small-title",
      small === "text" ? "var(--ab-theme-font-text, inherit)" : fontValue(small),
    ]);
  // The weight belongs to the title font: small titles take it too, unless they have a font of their own.
  const weight = dials.font?.["title-weight"];
  if (weight !== undefined) {
    out.push(["--ab-theme-weight-title", number(weight)]);
    if (!ownSmall) out.push(["--ab-theme-weight-small-title", number(weight)]);
  }
  return out;
}

/** Glass's material, where glass can blur. */
function glassValues(dials: ThemeDials): [string, string][] {
  const out: [string, string][] = [];
  if (dials.glass?.opacity !== undefined) out.push(["--ab-material-opacity", number(dials.glass.opacity)]);
  const blur = remOf(dials.glass?.blur);
  if (blur !== null) out.push(["--ab-material-blur", `${number(blur * 16)}px`]);
  if (dials.glass?.saturation !== undefined) out.push(["--ab-material-saturation", number(dials.glass.saturation)]);
  return out;
}

/** The dials as built in, as dialValues and glassValues write them. */
const BUILT_IN_DIALS: Readonly<Record<string, string>> = Object.fromEntries([
  ...dialValues(DEFAULTS),
  ...glassValues(DEFAULTS),
]);

/** The share of small text's contrast the grain takes at noise 1, measured: 6.7% on a light page, 4.7% on a dark one. */
const GRAIN_TAKES = 0.07;

/**
 * A tile of fine grain in two tones: dark specks and light ones, each as opaque as the noise is far from its middle, so
 * it shows on white, on black and on every color between, and moves the average of a color little.
 */
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='g' x='0' y='0' color-interpolation-filters='sRGB'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0'/%3E%3CfeComponentTransfer%3E%3CfeFuncR type='discrete' tableValues='0 1'/%3E%3CfeFuncG type='discrete' tableValues='0 1'/%3E%3CfeFuncB type='discrete' tableValues='0 1'/%3E%3CfeFuncA type='table' tableValues='1 0 1'/%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E\")";

const ALPHA = /\/\s*([\d.]+)\)/g;

/** Standard's shadows with the theme's depth: each shadow's color as strong as depth says, 0 flat, 2 twice as strong. */
function deeper(value: string, depth: number): string {
  return value.replace(ALPHA, (_, alpha: string) => `/ ${number(Math.min(1, Number(alpha) * depth))})`);
}

/** The selectors of a theme's modes: by name, and in place of the built-in themes when it is the default. */
function selectorsOf(file: ThemeFile): Record<Mode, string[]> & { auto: string[] } {
  const name = file.name;
  const has = { light: file.light !== false, dark: file.dark !== false };
  // Like the built-in themes: with both modes, a theme follows the system unless it says otherwise.
  const scheme = file.scheme ?? (has.light && has.dark ? "auto" : has.light ? "light" : "dark");
  const out: Record<Mode, string[]> & { auto: string[] } = { light: [], dark: [], auto: [] };
  const one: Mode | null = has.light && has.dark ? null : has.light ? "light" : "dark";
  const put = (mode: Mode | "auto", selector: string): void => {
    out[one ?? mode].push(selector);
  };
  put("light", `[data-theme="${name}-light"]`);
  put("dark", `[data-theme="${name}-dark"]`);
  put(scheme, `[data-theme="${name}"]`);
  if (file.default) {
    put("light", '[data-theme="light"]');
    put("dark", '[data-theme="dark"]');
    put(scheme, ":root:not([data-theme])");
    put("auto", '[data-theme="auto"]');
  }
  return out;
}

/** The theme as CSS to load after the Abgin stylesheets: `data-theme="<name>"`, and its modes as `<name>-light` and `<name>-dark`. */
/**
 * What a build tool that lowers light-dark() for older browsers (Lightning CSS, and Vite with its default build
 * target) needs beside each color-scheme. It turns light-dark(a, b) into var(--lightningcss-light, a)
 * var(--lightningcss-dark, b) and sets these two where the CSS it saw sets color-scheme. A theme put on the page
 * while it runs, by applyTheme(), is CSS it never saw, so it sets them itself; elsewhere they do nothing.
 */
const LOWERED: Record<Mode, [string, string][]> = {
  light: [
    ["--lightningcss-light", "initial"],
    ["--lightningcss-dark", " "],
  ],
  dark: [
    ["--lightningcss-light", " "],
    ["--lightningcss-dark", "initial"],
  ],
};

/**
 * The CSS of a theme file with its colors in `options.format`, and what that did: each color that lost chroma to fit
 * sRGB, the values kept as formulas, and any color whose text no longer reads at 4.5:1.
 */
export function writeThemeFile(file: ThemeFile, data: TokenData, options: ThemeFileCssOptions = {}): WrittenCss {
  return writeCssColors(oklchThemeCss(file, data, options), options.format ?? "oklch");
}

/** The CSS of a theme file, to load after the Abgin stylesheets, with its colors in `options.format`. */
export function themeFileCss(file: ThemeFile, data: TokenData, options: ThemeFileCssOptions = {}): string {
  const css = oklchThemeCss(file, data, options);
  return options.format && options.format !== "oklch" ? writeCssColors(css, options.format).css : css;
}

/**
 * A theme file with every color in a form: `oklch`, `hex` or `rgb`, with a note for each that lost chroma to fit sRGB.
 * Lines that name another color of the theme, and anything else, stay as they are.
 */
export function themeFileIn(file: ThemeFile, format: ColorFormat): { file: ThemeFile; moved: ColorNote[] } {
  const moved: ColorNote[] = [];
  const colors = (mode: ModeColors | false | undefined, path: string): ModeColors | false | undefined => {
    if (!mode) return mode;
    const out: Record<string, unknown> = { ...mode };
    for (const [key, value] of Object.entries(mode)) {
      const color = typeof value === "string" ? readColor(value) : null;
      if (!color) continue;
      const written = writeColor(color, format);
      if (written.moved) moved.push({ at: `${path}.${key}`, from: value as string, to: written.text });
      out[key] = written.text;
    }
    return out;
  };
  const out: Record<string, unknown> = { ...file, light: colors(file.light, "light"), dark: colors(file.dark, "dark") };
  if (file.light === undefined) delete out["light"];
  if (file.dark === undefined) delete out["dark"];
  if (file.primaries)
    out["primaries"] = Object.fromEntries(
      Object.entries(file.primaries).map(([name, value]) => {
        const at = `primaries.${name}`;
        if (typeof value !== "string") return [name, colors(value as ModeColors, at)];
        return [name, (colors({ primary: value }, at) as ModeColors).primary];
      }),
    );
  if (file.styles) {
    const styles: Record<string, StyleOverrides> = {};
    for (const [style, overrides] of Object.entries(file.styles) as [StyleName, StyleOverrides][]) {
      const next: Record<string, unknown> = { ...overrides };
      for (const mode of MODES) if (overrides[mode]) next[mode] = colors(overrides[mode], `styles.${style}.${mode}`);
      styles[style] = next;
    }
    out["styles"] = styles;
  }
  return { file: out as unknown as ThemeFile, moved };
}

function oklchThemeCss(file: ThemeFile, data: TokenData, options: ThemeFileCssOptions): string {
  const theme = resolveThemeFile(file, data, options);
  const flat = theme.file;
  const selectors = selectorsOf(flat);
  const depth = flat.depth ?? 1;
  const modeNames = {
    light:
      flat.light === false ? "none" : flat.scheme === "light" || flat.dark === false ? flat.name : `${flat.name}-light`,
    dark:
      flat.dark === false ? "none" : flat.scheme === "dark" || flat.light === false ? flat.name : `${flat.name}-dark`,
  };
  const pair: [string, string][] = [
    ["--ab-private-theme-light", flat.light === false ? "none" : modeNames.light],
    ["--ab-private-theme-dark", flat.dark === false ? "none" : modeNames.dark],
  ];
  const declarationsOf = (scheme: ThemeScheme, base?: ThemeScheme): [string, string][] => {
    const values: [string, string][] = [];
    for (const [key, value] of scheme.values) {
      if (base && base.values.get(key) === value) continue;
      values.push([key, key.startsWith("--ab-elevation-") && depth !== 1 ? deeper(value, depth) : value]);
    }
    const kept = values.flatMap(([key, value]): [string, string][] => {
      const copy = keptName(key);
      return copy ? [[copy, value]] : [];
    });
    return [...values, ...kept];
  };
  const lines = (entries: readonly (readonly [string, string])[], indent: string): string[] =>
    entries.map(([key, value]) => `${indent}${key}: ${value};`);
  const rule = (
    selector: readonly string[],
    entries: readonly (readonly [string, string])[],
    indent = "  ",
  ): string[] =>
    selector.length && entries.length
      ? [`${indent}${selector.join(", ")} {`, ...lines(entries, `${indent}  `), `${indent}}`]
      : [];

  const blocks: Partial<Record<Mode, [string, string][]>> = {};
  for (const mode of MODES) {
    const scheme = theme.modes[mode];
    if (scheme) blocks[mode] = [["color-scheme", mode], ...LOWERED[mode], ...declarationsOf(scheme), ...pair];
  }
  const resets = [
    ...new Set(
      Object.values(blocks)
        .flat()
        .map(([key]) => key)
        .filter((key) => key.startsWith("--ab-private-shading-") || key.startsWith("--ab-private-theme-")),
    ),
    // Set by a main color of its own (`primaries`) around the theme.
    ...(flat.primaries ? ["--ab-private-shading-primary"] : []),
  ];
  // The theme's own dials leave out what is built in anyway, so a file that writes every dial out makes the same CSS
  // as one that leaves them; a style's own keep every value, to undo the theme's.
  const dials = dialValues(flat).filter(([key, value]) => BUILT_IN_DIALS[key] !== value);
  const all = [...selectors.light, ...selectors.dark, ...selectors.auto].filter((s) => !s.startsWith(":root"));
  const scope = flat.default ? [":root", ...all] : all;
  /** A region of one style in the theme, or the theme in it: not on a region in there that has another style. */
  const within = (style: StyleName, list: readonly string[]): string[] =>
    list.flatMap((s) => {
      const at = `[data-style="${style}"]`;
      return s.startsWith(":root")
        ? [`${s}${at}`, `${s} ${at}`]
        : [`${at}${s}`, `${at} ${s}:not(:where([data-style]))`, `${s} ${at}`];
    });
  const fields = fieldRules(flat, options, scope, within, rule);
  const initial = (keys: readonly string[]): [string, string][] => keys.map((key) => [key, "initial"]);
  const out: string[] = [
    ...rule([":where([data-theme])"], initial(resets)),
    // A widget with one color of its own (`tint`) is in the theme still, and keeps its fonts, corners and fields.
    ...rule([':where([data-theme]:not([data-theme="tint"]))'], initial([...dials.map(([key]) => key), ...fields.keys])),
  ];
  // As the built-in themes: what follows the system first, so a mode the page names wins over it.
  if (selectors.auto.length && blocks.light && blocks.dark) out.push(...rule(selectors.auto, blocks.light));
  for (const mode of MODES) out.push(...rule(selectors[mode], blocks[mode] ?? []));
  if (selectors.auto.length && blocks.light && blocks.dark)
    out.push("  @media (prefers-color-scheme: dark) {", ...rule(selectors.auto, blocks.dark, "    "), "  }");
  out.push(...rule(scope, dials), ...fields.rules);
  const speed = flat.motion?.speed;
  if (speed !== undefined && speed !== 1)
    out.push(
      "  @media (prefers-reduced-motion: no-preference) {",
      ...rule(
        [`:is(${scope.join(", ")}):not([data-motion="reduced"], [data-motion="reduced"] *)`],
        [["--ab-motion-scale", number(1 / speed)]],
        "    ",
      ),
      "  }",
    );
  // Noise: a fine grain over the whole page, on its background, its surfaces and its controls alike, in every style. At
  // its strongest it moves the contrast of small text by a few percent (THEMES.md). It lets the pointer through, and
  // goes where the system shows its own colors.
  if (flat.noise)
    out.push(
      "  @media not (forced-colors: active) {",
      ...rule(
        (flat.default ? [":root:not([data-theme])", ...all] : all).map(
          (s) => `:root${s.startsWith(":root") ? s.slice(5) : s}::after`,
        ),
        [
          ["content", '""'],
          ["position", "fixed"],
          ["inset", "0"],
          ["z-index", "2147483647"],
          ["pointer-events", "none"],
          ["background-image", GRAIN],
          ["opacity", number(flat.noise * 0.12)],
        ],
        "    ",
      ),
      "  }",
    );
  const glass = glassValues(flat).filter(([key, value]) => BUILT_IN_DIALS[key] !== value);
  if (glass.length)
    out.push(
      "  @supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {",
      ...rule(scope, glass, "    "),
      "  }",
    );

  // What one style wears in place of the theme's own: on a region of that style in the theme, or the theme in it.
  for (const [style, overrides] of Object.entries(flat.styles ?? {}) as [StyleName, StyleOverrides][]) {
    if (options.skipStyles?.includes(style)) continue;
    const inStyle = (list: readonly string[]): string[] => within(style, list);
    for (const mode of MODES) {
      const scheme = theme.styles[style]?.[mode];
      const base = theme.modes[mode];
      if (!scheme || !base) continue;
      const declarations = declarationsOf(scheme, base);
      out.push(...rule(inStyle(selectors[mode]), declarations));
      // What follows the system wears this mode's colors only while the system is in it.
      if (selectors.auto.length && blocks.light && blocks.dark)
        out.push(
          `  @media ${mode === "dark" ? "" : "not "}(prefers-color-scheme: dark) {`,
          ...rule(inStyle(selectors.auto), declarations, "    "),
          "  }",
        );
    }
    const own = dialValues(overrides);
    if (own.length) out.push(...rule(inStyle(scope), own));
    const ownGlass = glassValues(overrides);
    if (ownGlass.length)
      out.push(
        "  @supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {",
        ...rule(inStyle(scope), ownGlass, "    "),
        "  }",
      );
    const ownSpeed = overrides.motion?.speed;
    if (ownSpeed !== undefined)
      out.push(
        "  @media (prefers-reduced-motion: no-preference) {",
        ...rule(
          inStyle(scope).map((s) => `${s}:not([data-motion="reduced"], [data-motion="reduced"] *)`),
          [["--ab-motion-scale", number(1 / ownSpeed)]],
          "    ",
        ),
        "  }",
      );
  }
  for (const [name, entries] of primaryValues(theme, data)) out.push(...rule([`[data-primary="${name}"]`], entries));
  const label = flat.label ?? flat.name;
  const how = flat.default
    ? "the page's theme, in place of the built-in light and dark ones"
    : `data-theme="${flat.name}"${flat.light !== false && flat.dark !== false ? `, "${flat.name}-light" and "${flat.name}-dark"` : ""}`;
  return `/* ${label}: ${how}. Made from a theme file with @abgin/css/theme-file; load it after the Abgin stylesheets. */
@layer abgin.tokens {
${out.join("\n")}
}
`;
}

/** What follows from the main color: the text on it, the focus, how it reads as text, and how much shine it takes. */
const FROM_PRIMARY =
  /^--ab-(?:color-(?:primary(?:-content)?|focus)|private-(?:theme-field-focus|floor-primary|shading-primary|ink-primary-glass|\w+-ink-primary))$/;

/**
 * The rules of `primaries`: for each name, what the main color decides, worked out and checked on this theme's page as
 * the theme's own main color is. Both modes in one rule, so it follows the mode of the place it is in.
 */
function primaryValues(theme: ResolvedTheme, data: TokenData): [string, [string, string][]][] {
  const { file, modes } = theme;
  const rules = themeRules(data);
  const target = 4.5 / (1 - GRAIN_TAKES * (file.noise ?? 0));
  return Object.entries(file.primaries ?? {}).map(([name, given]) => {
    const values: Partial<Record<Mode, Map<string, string>>> = {};
    for (const mode of MODES) {
      const base = modes[mode];
      const other = mode === "light" ? "dark" : "light";
      const own = parseColor(typeof given === "string" ? given : (given[mode] ?? ""));
      const from = own ?? parseColor(typeof given === "string" ? "" : (given[other] ?? ""));
      if (!base || !from) continue;
      // A single color is the light one, so a theme with a dark mode only takes it as it is.
      const fill = own && (typeof given !== "string" || mode === "light" || !modes.light) ? own : across(from, mode);
      const halo = parseColor(base.tokens["--ab-focus-halo"] ?? "") ?? fill;
      const tokens = {
        ...base.tokens,
        "--ab-color-primary": formatOklch(fill),
        "--ab-color-primary-content": formatOklch(contentFor(fill, mode)),
        "--ab-color-focus": formatOklch(focusFor(fill, halo, mode, base.colors.error)),
      };
      const scheme = resolveScheme(mode, tokens, rules, {}, ["primary"], target);
      const picked = new Map([...scheme.values].filter(([key]) => FROM_PRIMARY.test(key)));
      picked.set("--ab-private-ink-primary", scheme.values.get("--ab-private-ink-primary") ?? "0%");
      // Around it, or in its other mode, the frame of a field may be a gray one.
      if (
        MODES.some((m) => modes[m]?.values.has("--ab-private-theme-field-focus")) &&
        !picked.has("--ab-private-theme-field-focus")
      )
        picked.set("--ab-private-theme-field-focus", picked.get("--ab-color-focus") ?? "initial");
      values[mode] = picked;
    }
    const both = (key: string): string => {
      const usual = key.includes("-shading-") ? "1" : "";
      const [light, dark] = MODES.map(
        (mode) =>
          values[mode] &&
          (values[mode].get(key) ??
            (key.endsWith("-field-focus") ? values[mode].get("--ab-color-focus") : undefined) ??
            usual),
      );
      if (light === undefined || dark === undefined || light === dark) return light ?? dark ?? usual;
      if (key.includes("-color-") || key.endsWith("-field-focus")) return `light-dark(${light}, ${dark})`;
      const unit = light.endsWith("%") ? "%" : "";
      const step = Number((Number.parseFloat(dark) - Number.parseFloat(light)).toFixed(4));
      return `calc(${light} + ${String(step)}${unit} * var(--ab-private-dark))`;
    };
    const keys = [...new Set(Object.values(values).flatMap((map) => [...map.keys()]))];
    const entries = keys.map((key): [string, string] => [key, both(key)]);
    const kept = entries.flatMap(([key, value]): [string, string][] => {
      const copy = keptName(key);
      return copy ? [[copy, value]] : [];
    });
    return [name, [...entries, ["--ab-focus-color", "var(--ab-color-focus)"], ...kept]];
  });
}

/** Slots as the data of field-looks.ts writes them, as declarations. */
function slotsOf(text: string | undefined): [string, string][] {
  if (!text) return [];
  return text.split(";").map((part) => {
    const at = part.indexOf(":");
    const key = part.slice(0, at);
    return [key.startsWith("--") ? key : `--ab-field-${key}`, part.slice(at + 1)];
  });
}

/**
 * The look of the fields: the theme writes on its own element the values a field-* class writes on a form, and each
 * style's own material for that look in a region of that style, so every field in it follows from the CSS alone. A look
 * set on a field, a fieldset or a form is closer, and wins. Box, the look a field has without one, writes nothing.
 */
function fieldRules(
  file: ThemeFile,
  options: ThemeFileCssOptions,
  scope: readonly string[],
  within: (style: StyleName, list: readonly string[]) => string[],
  rule: (selector: readonly string[], entries: readonly (readonly [string, string])[]) => string[],
): { rules: string[]; keys: string[] } {
  const look = file.field ?? "box";
  const lookOf = (style: StyleName): FieldLook =>
    (options.skipStyles?.includes(style) ? undefined : file.styles?.[style]?.field) ?? look;
  const own = (style: StyleName, of: FieldLook): [string, string][] => slotsOf(FIELD_LOOK_STYLES[style]?.[of]);
  const whole = (of: FieldLook): [string, string][] => [
    ...new Map([...slotsOf(FIELD_LOOK_BASE), ...slotsOf(FIELD_LOOK_SLOTS[of])]),
  ];
  const rules: string[] = [];
  if (look !== "box") rules.push(...rule(scope, whole(look)));
  for (const style of STYLES) {
    const of = lookOf(style);
    if (of === look) {
      if (look !== "box") rules.push(...rule(within(style, scope), own(style, look)));
    } else rules.push(...rule(within(style, scope), [...new Map([...whole(of), ...own(style, of)])]));
  }
  const keys = rules.length ? [...new Set(rules.flatMap((line) => /^\s*(--[\w-]+):/.exec(line)?.[1] ?? []))] : [];
  return { rules, keys };
}

/** The modes a theme file has, for a page or a switch. */
export function modesOf(file: ThemeFile): Mode[] {
  return MODES.filter((mode) => file[mode] !== false);
}

// ---- Ways in: one call from a file, and one in a browser ----

/** A theme file that can't be used, with every problem in it. */
export class ThemeFileError extends Error {
  readonly problems: readonly ThemeProblem[];
  constructor(problems: readonly ThemeProblem[], where = "the theme file") {
    super(
      `${where} has ${String(problems.length)} problem${problems.length === 1 ? "" : "s"}:\n${problems
        .map((p) => `- ${p.path || "(the file)"}: ${p.message}`)
        .join("\n")}`,
    );
    this.name = "ThemeFileError";
    this.problems = problems;
  }
}

/**
 * The CSS of a theme file, checked first: anything wrong throws a ThemeFileError that says what, where, and what is
 * allowed. `input` is the file's JSON, parsed.
 */
export function themeFromFile(input: unknown, data: TokenData, options: ThemeFileCssOptions = {}): string {
  const { file, problems } = checkThemeFile(input);
  if (!file) throw new ThemeFileError(problems);
  try {
    return themeFileCss(file, data, options);
  } catch (error) {
    // A theme it extends that isn't there, or that goes in a circle.
    throw new ThemeFileError([{ path: "extends", message: (error as Error).message }]);
  }
}

export interface ApplyThemeOptions extends ThemeFileCssOptions {
  /** The document to put it in. Default: the page's. */
  readonly document?: Document;
}

/**
 * Puts a theme file on the page, in a browser: its CSS in a `<style data-abgin-theme="<name>">` at the end of the head,
 * after the Abgin stylesheets, in place of one of the same name. Set `data-theme="<name>"` where it should show, or
 * make it the default. `data` is `@abgin/css/tokens.json`. Returns the style element.
 */
export function applyTheme(input: unknown, data: TokenData, options: ApplyThemeOptions = {}): HTMLStyleElement {
  const css = themeFromFile(input, data, options);
  const doc = options.document ?? document;
  const name = (input as ThemeFile).name;
  const style =
    doc.head.querySelector<HTMLStyleElement>(`style[data-abgin-theme="${name}"]`) ?? doc.createElement("style");
  style.dataset["abginTheme"] = name;
  style.textContent = css;
  doc.head.append(style);
  return style;
}
