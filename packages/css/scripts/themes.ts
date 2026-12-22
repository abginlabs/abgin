// The color themes besides the built-in light and dark ones: one DTCG file each in tokens/themes, found by their names.
// A theme sets some of the colors of a built-in theme, the one of its scheme, and leaves it the rest. Two themes make a
// family, a light one and its dark one, published together as themes/<light name>.css and listed in themes.json, which
// the gallery, the checks and `selectCss` read: a new file is a new theme everywhere, with nothing else to change.
//
//   tokens/themes/clay.tokens.json        "$extensions": { "dev.abgin.theme": { "label": "Clay", "scheme": "light",
//                                            "dark": "clay-dark" } }, and the colors and ink shares it sets
//   tokens/themes/clay-dark.tokens.json   the same with "scheme": "dark" and "light": "clay"
//
// A style can pair with a family (its manifest names it): in the style's region the family's colors take the place of
// the built-in themes', so the style looks as it was made. Any other theme still reaches the style.

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { keptName } from "../src/kept.ts";
import { cssName, cssValue, readTokenFile, resolveTokens } from "./tokens.ts";

/** The extension a theme file carries, under `$extensions["dev.abgin.theme"]`. */
interface ThemeExtension {
  readonly label: string;
  readonly scheme: "light" | "dark";
  /** The dark theme of a light one. */
  readonly dark?: string;
  /** The light theme of a dark one. */
  readonly light?: string;
  /** Values no token type can say, such as a mix of two of the theme's colors, by their custom property. */
  readonly css?: Readonly<Record<string, string>>;
}

export interface NamedTheme {
  /** The value of `data-theme`. */
  readonly name: string;
  readonly label: string;
  readonly scheme: "light" | "dark";
  readonly description: string;
  /** What it sets, as custom properties, in the order of the file. */
  readonly values: readonly (readonly [string, string])[];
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
    themes.push({
      name,
      label: extension.label,
      scheme: extension.scheme,
      description: typeof tree["$description"] === "string" ? tree["$description"] : "",
      values,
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
): string {
  const block = (theme: NamedTheme): string => {
    const values = new Map(declarationsOf(builtIn(theme.scheme)));
    const known = new Set([...values.keys(), ...EXTRA]);
    for (const [name] of theme.values)
      if (!known.has(name)) problems.push(`tokens/themes/${theme.name}.tokens.json: ${name} is no value of a theme`);
    for (const [name, value] of theme.values) values.set(name, value);
    for (const [name, value] of theme.values) {
      const kept = keptName(name);
      if (kept) values.set(kept, value);
    }
    return `  [data-theme="${theme.name}"] {\n${[...values].map(([k, v]) => `    ${k}: ${v};`).join("\n")}\n  }`;
  };
  const kept = [...new Set([...family.light.values, ...family.dark.values].map(([name]) => keptName(name)))].filter(
    (k): k is string => k !== null,
  );
  return `/* ${family.label}: data-theme="${family.light.name}", and "${family.dark.name}" for dark. Generated from
   tokens/themes/${family.light.name}.tokens.json and ${family.dark.name}.tokens.json. */
@layer abgin.tokens {
  /* Another theme inside drops the second copies (kept.ts). */
  :where([data-theme]) {
${kept.map((k) => `    ${k}: initial;`).join("\n")}
  }
${block(family.light)}
${block(family.dark)}
}
`;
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
