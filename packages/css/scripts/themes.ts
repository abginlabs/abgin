// The color themes besides the built-in light and dark ones: one DTCG file each in tokens/themes, found by their names.
// A theme sets some of the colors of a built-in theme, the one of its scheme, and leaves it the rest. Two themes make a
// family, a light one and its dark one, published together as themes/<light name>.css and listed in themes.json, which
// the gallery, the checks and `selectCss` read: a new file is a new theme everywhere, with nothing else to change.
//
//   tokens/themes/sadaf.tokens.json        "$extensions": { "dev.abgin.theme": { "label": "Sadaf", "scheme": "light",
//                                            "dark": "sadaf-dark" } }, and the colors and ink shares it sets
//   tokens/themes/sadaf-dark.tokens.json   the same with "scheme": "dark" and "light": "sadaf"
//
// A style can pair with a family (its manifest names it): in the style's region the family's colors take the place of
// the built-in themes', so the style looks as it was made. Any other theme still reaches the style.

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { contrast, fitGamut, formatOklch, mixOklab, oklchToSrgb, parseColor, type Oklch } from "../src/color.ts";
import { keptName } from "../src/kept.ts";
import { deriveTheme, ROLES, type ThemeColors, type ThemeRules } from "../src/theme.ts";
import { cssName, cssValue, readTokenFile, resolveTokens } from "./tokens.ts";

/** The extension a theme file carries, under `$extensions["dev.abgin.theme"]`. */
interface ThemeExtension {
  readonly label: string;
  /** The name in its own language and script, such as صدف for Sadaf, for a page that shows both. */
  readonly native?: string;
  readonly scheme: "light" | "dark";
  /** The dark theme of a light one. */
  readonly dark?: string;
  /** The light theme of a dark one. */
  readonly light?: string;
  /** Values no token type can say, such as a mix of two of the theme's colors, by their custom property. */
  readonly css?: Readonly<Record<string, string>>;
  /**
   * Colors other styles wear in place of the theme's own, by their name, such as `"primary"`: for a theme a style is
   * made in, whose own colors are tuned for that style's light and shade. Only the theme file has them.
   */
  readonly others?: Readonly<Record<string, string>>;
}

export interface NamedTheme {
  /** The value of `data-theme`. */
  readonly name: string;
  readonly label: string;
  readonly native?: string;
  readonly scheme: "light" | "dark";
  readonly description: string;
  /** What it sets, as custom properties, in the order of the file. */
  readonly values: readonly (readonly [string, string])[];
  /** The colors other styles wear in place of some of `values` (ThemeExtension.others), as custom properties. */
  readonly others: readonly (readonly [string, string])[];
}

export interface ThemeFamily {
  /** The light theme's name, which names the family's file too. */
  readonly name: string;
  readonly label: string;
  readonly light: NamedTheme;
  readonly dark: NamedTheme;
}

const BUILT_IN = new Set(["light", "dark"]);
const NAME = /^[a-z][a-z0-9-]*$/;

/** Every theme file of `dir` but the built-in ones, read and resolved against the reference palette. */
export function readThemes(dir: string, reference: Record<string, unknown>): NamedTheme[] {
  const themes: NamedTheme[] = [];
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".tokens.json")) continue;
    const name = file.slice(0, -".tokens.json".length);
    if (BUILT_IN.has(name)) continue;
    if (!NAME.test(name)) throw new Error(`tokens/themes/${file}: a theme's name is lowercase letters, digits and -`);
    const tree = readTokenFile(join(dir, file));
    const extension = (tree["$extensions"] as Record<string, unknown> | undefined)?.["dev.abgin.theme"] as
      ThemeExtension | undefined;
    if (!extension?.label || !["light", "dark"].includes(extension.scheme))
      throw new Error(`tokens/themes/${file}: "$extensions" needs "dev.abgin.theme" with a label and a scheme`);
    const resolved = resolveTokens({ "reference.tokens.json": reference, [file]: tree });
    const values: [string, string][] = [];
    for (const token of resolved.values()) {
      if (token.path.startsWith("palette.")) continue;
      if (token.path.startsWith("ink.")) {
        if (typeof token.value !== "number" || token.value < 0 || token.value > 1)
          throw new Error(`tokens/themes/${file}: ${token.path} is a share from 0 to 1`);
        values.push([`--ab-private-ink-${token.path.slice("ink.".length)}`, `${String(round(token.value * 100))}%`]);
      } else values.push([cssName(token.path), cssValue(token)]);
    }
    for (const [property, value] of Object.entries(extension.css ?? {})) values.push([property, value]);
    const others = Object.entries(extension.others ?? {}).map(([color, value]): [string, string] => {
      const property = `--ab-color-${color}`;
      if (!values.some(([name]) => name === property))
        throw new Error(`tokens/themes/${file}: "others" names ${color}, a color the theme doesn't set`);
      return [property, value];
    });
    themes.push({
      name,
      label: extension.label,
      ...(extension.native ? { native: extension.native } : {}),
      scheme: extension.scheme,
      description: typeof tree["$description"] === "string" ? tree["$description"] : "",
      values,
      others,
    });
    const other = extension.scheme === "light" ? extension.dark : extension.light;
    if (!other) throw new Error(`tokens/themes/${file}: a ${extension.scheme} theme names its other one`);
  }
  return themes;
}

const round = (n: number): number => Number(n.toFixed(2));

/** The themes in families, a light one with its dark one; each names the other. */
export function familiesOf(themes: readonly NamedTheme[], dir: string): ThemeFamily[] {
  const byName = new Map(themes.map((t) => [t.name, t]));
  const families: ThemeFamily[] = [];
  for (const light of themes.filter((t) => t.scheme === "light")) {
    const extension = (readTokenFile(join(dir, `${light.name}.tokens.json`))["$extensions"] as Record<string, unknown>)[
      "dev.abgin.theme"
    ] as ThemeExtension;
    const dark = byName.get(extension.dark ?? "");
    if (!dark || dark.scheme !== "dark")
      throw new Error(`tokens/themes/${light.name}.tokens.json: its dark theme "${extension.dark ?? ""}" is missing`);
    const back = (readTokenFile(join(dir, `${dark.name}.tokens.json`))["$extensions"] as Record<string, unknown>)[
      "dev.abgin.theme"
    ] as ThemeExtension;
    if (back.light !== light.name)
      throw new Error(
        `tokens/themes/${dark.name}.tokens.json: its light theme is "${back.light ?? ""}", not ${light.name}`,
      );
    families.push({ name: light.name, label: light.label, light, dark });
  }
  const paired = new Set(families.flatMap((f) => [f.light.name, f.dark.name]));
  for (const t of themes) if (!paired.has(t.name)) throw new Error(`tokens/themes/${t.name}.tokens.json: no family`);
  return families;
}

/** The declarations of the first block of a built-in theme body. */
function declarationsOf(body: string): [string, string][] {
  return body
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split(";")
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).trim()]);
}

/**
 * A family as a theme for any style: each of its themes is the built-in one of its scheme, complete, with the family's
 * values over it, and each of them again under its kept name (src/kept.ts), for a region of another design inside.
 * `builtIn` gives the declarations of a built-in theme block by scheme. Problems: a value that no theme sets.
 */
export function familyCss(
  family: ThemeFamily,
  builtIn: (scheme: "light" | "dark") => string,
  problems: string[],
  rules?: ThemeRules,
): string {
  const block = (theme: NamedTheme): string => {
    const values = new Map(declarationsOf(builtIn(theme.scheme)));
    const known = new Set([...values.keys(), ...EXTRA]);
    for (const [name] of theme.values)
      if (!known.has(name)) problems.push(`tokens/themes/${theme.name}.tokens.json: ${name} is no value of a theme`);
    for (const [name, value] of [...theme.values, ...theme.others]) values.set(name, value);
    if (rules) readable(values, rules, theme.scheme);
    for (const [name] of theme.values) {
      const kept = keptName(name);
      if (kept) values.set(kept, values.get(name) ?? "");
    }
    return `  [data-theme="${theme.name}"] {\n${[...values].map(([k, v]) => `    ${k}: ${v};`).join("\n")}\n  }`;
  };
  const kept = [...new Set([...family.light.values, ...family.dark.values].map(([name]) => keptName(name)))].filter(
    (k): k is string => k !== null,
  );
  const [light, dark] = [block(family.light), block(family.dark)];
  // A color with less room for light and shade says so (readable); another theme inside has all of it again.
  const shading = [...new Set(`${light}${dark}`.match(/--ab-private-shading-[a-z]+/g) ?? [])];
  return `/* ${family.label}: data-theme="${family.light.name}", and "${family.dark.name}" for dark. Generated from
   tokens/themes/${family.light.name}.tokens.json and ${family.dark.name}.tokens.json. */
@layer abgin.tokens {
  /* Another theme inside drops the second copies (kept.ts). */
  :where([data-theme]) {
${[...kept, ...shading].map((k) => `    ${k}: initial;`).join("\n")}
  }
${light}
${dark}
}
`;
}

/**
 * A theme as its own file: readable with any style. A style made in the theme keeps the values of the file as they are
 * (pairedValues), tuned for it; this file can be worn by any style, so each color whose text doesn't reach 4.5:1 on it
 * moves away from its text until it does, as the theme maker does it, and each share of the text color in a color used
 * as text is at least the one the theme maker derives (src/theme.ts). Nothing gets lighter than the file says.
 */
const WHITE: Oklch = { l: 1, c: 0, h: 0, alpha: 1 };
const BLACK: Oklch = { l: 0, c: 0, h: 0, alpha: 1 };
/** How much light or shade a style puts on a colored piece, at most. */
const SHADE = 0.2;
/** How much of its color a style puts in the wash of a soft piece, at most. */
const SOFT = 0.3;
/** How much of the text color a style mixes into a raised slab on a dark page, at most. */
const SLAB = 0.08;
/** How much shine a style puts on the top of a soft piece, at most. */
const SHINE = SHADE / 2;
/** How much deeper a dark theme's page may go to keep its words readable, at most. */
const DEEPER = 0.02;

function readable(values: Map<string, string>, rules: ThemeRules, scheme: "light" | "dark"): void {
  const color = (name: string): Oklch => {
    const parsed = parseColor(values.get(name) ?? "");
    if (!parsed) throw new Error(`a theme's ${name} is no color: ${values.get(name) ?? "unset"}`);
    return parsed;
  };
  const rgb = (c: Oklch): readonly [number, number, number] => oklchToSrgb(c).rgb;
  /** As a screen shows it: the color as the file writes it, in steps of 1/255. */
  const shown = (c: Oklch): readonly [number, number, number] => {
    const [r, g, b] = rgb(parseColor(formatOklch(c)) ?? c);
    return [r, g, b].map((v) => Math.round(v * 255) / 255) as [number, number, number];
  };
  // A style may raise its slabs a little above a dark page (Clay mixes in 8% of the text) and wash them with SOFT of a
  // color: the text keeps 4.5:1 there. If it doesn't, the page's grays go deeper, all three alike, by DEEPER at most: a
  // page that would need more keeps its color, and the styles deepen their own pieces on it (a lighter dark page).
  if (scheme === "dark") {
    const bases = ["base-100", "base-200", "base-300"].map((n) => `--ab-color-${n}`);
    const content = color("--ab-color-base-content");
    const share = (role: string): number =>
      Number(/^([\d.]+)%$/.exec(values.get(`--ab-private-ink-${role}`) ?? "")?.[1] ?? 100) / 100;
    // The text of a soft piece, and its wash with the shine a style puts on its top.
    const holds = (): boolean => {
      const slab = mixOklab(content, color("--ab-color-base-100"), SLAB);
      return ROLES.every((role) => {
        const ink = mixOklab(content, color(`--ab-color-${role}`), share(role));
        const wash = mixOklab(color(`--ab-color-${role}`), slab, SOFT);
        return [slab, wash, mixOklab(WHITE, wash, SHINE)].every((fill) => contrast(rgb(ink), rgb(fill)) >= 4.5);
      });
    };
    const before = bases.map((name) => values.get(name) ?? "");
    for (let i = 0; i < DEEPER / 0.005 && !holds(); i++)
      for (const name of bases) {
        const c = color(name);
        values.set(name, formatOklch(fitGamut({ ...c, l: Math.max(0, c.l - 0.005) })));
      }
    if (!holds()) bases.forEach((name, i) => values.set(name, before[i]!));
  }
  for (const role of ROLES) {
    const text = color(`--ab-color-${role}-content`);
    let fill = color(`--ab-color-${role}`);
    // The color stays as the theme says while its text reads on it flat, as a screen shows it: in steps of 1/255, and
    // two steps nearer to the text, as a browser's gradients and blurred shades land. Else it moves away from its text
    // by the least that does.
    const toward = text.l > fill.l ? WHITE : BLACK;
    const reads = (f: Oklch): boolean => {
      const step = toward === WHITE ? 2 / 255 : -2 / 255;
      const dithered = shown(f).map((v) => Math.min(1, Math.max(0, v + step))) as [number, number, number];
      return contrast(shown(text), dithered) >= 4.5;
    };
    if (!reads(fill)) {
      const step = toward === WHITE ? -0.0025 : 0.0025;
      for (let i = 0; i < 400 && !reads(fill); i++) fill = fitGamut({ ...fill, l: fill.l + step });
      values.set(`--ab-color-${role}`, formatOklch(fill));
    }
    // A style lights a colored piece at the top and shades it at the bottom (Standard's avatar is a fifth lighter at the
    // top), up to SHADE toward its text on the side that comes nearer to it. A color with less room than that says how
    // much of it the text still reads with, from 0 to 1, and the styles light and shade it only that much
    // (--ab-part-shading). A color that reads with all of it, worked out exactly, keeps all of it.
    let room = SHADE;
    if (contrast(rgb(text), rgb(mixOklab(toward, fill, SHADE))) < 4.5)
      while (room > 0 && !reads(mixOklab(toward, fill, room))) room = Math.max(0, room - 0.0025);
    if (room < SHADE) values.set(`--ab-private-shading-${role}`, String(Math.floor((room / SHADE) * 100) / 100));
  }
  const colors = Object.fromEntries([
    ...["base-100", "base-200", "base-300", "base-content", ...ROLES.flatMap((r) => [r, `${r}-content`])].map((n) => [
      n,
      color(`--ab-color-${n}`),
    ]),
    ["tint", color("--ab-material-tint")],
    ["focus", color("--ab-color-focus")],
    ["halo", color("--ab-focus-halo")],
  ]) as ThemeColors;
  const derived = deriveTheme(colors, rules);
  // Glass lets the page through a colored piece, which lights it too: a color with less room gets the floor its own
  // colors need, as a theme the maker builds does. A floor only rises.
  for (const role of ROLES) {
    if (!values.has(`--ab-private-shading-${role}`)) continue;
    for (const name of [`--ab-private-floor-${role}`, `--ab-material-legibility-floor-${role}`])
      if (Number(values.get(name) ?? 0) < derived.floors.roles[role])
        values.set(name, String(derived.floors.roles[role]));
  }
  for (const role of ROLES) {
    const name = `--ab-private-ink-${role}`;
    const share = /^([\d.]+)%$/.exec(values.get(name) ?? "")?.[1];
    const wanted = Math.round(derived.ink[role] * 100);
    if (share === undefined || Number(share) < wanted) values.set(name, `${String(wanted)}%`);
  }
}

/** Values a theme may set that the built-in themes derive in rules of their own (the lines and the muted text). */
const EXTRA = ["--ab-color-muted", "--ab-color-border-strong", "--ab-color-separator", "--ab-connector-color"] as const;

/**
 * A family's values for one region whose scheme can be either: a color the two set differently in one light-dark(), a
 * share as a sum that `--ab-private-dark` (0 or 1) picks the side of. For a style that pairs with the family.
 */
export function pairedValues(family: ThemeFamily): [string, string][] {
  const dark = new Map(family.dark.values);
  const names = [...new Set([...family.light.values.map(([n]) => n), ...family.dark.values.map(([n]) => n)])];
  const light = new Map(family.light.values);
  return names.map((name) => {
    const l = light.get(name);
    const d = dark.get(name);
    if (l === undefined || d === undefined)
      throw new Error(`theme ${family.name}: ${name} is set in only one of its themes`);
    if (l === d) return [name, l];
    const share = (v: string): number | null => (/^-?[\d.]+%$/.test(v) ? Number(v.slice(0, -1)) : null);
    const [ls, ds] = [share(l), share(d)];
    if (ls !== null && ds !== null)
      return [name, `calc(${String(ls)}% + ${String(round(ds - ls))}% * var(--ab-private-dark))`];
    return [name, `light-dark(${l}, ${d})`];
  });
}
