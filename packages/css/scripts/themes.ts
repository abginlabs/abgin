// The color themes besides the built-in light and dark ones: one theme file each in themes/ (<name>.theme.json, the
// format of theme.schema.json and src/theme-file.ts), found by their names. A theme sets the colors of both its modes:
// <name> follows the device, <name>-light and <name>-dark hold a mode; published as themes/<name>.css and listed in themes.json,
// which the gallery, the checks and `selectCss` read: a new file is a new theme everywhere, with nothing else to change.
// The files ship too, for a theme file that starts from one (`"extends": "sadaf"`).
//
// A style can pair with a family (its manifest names it): in the style's region the family's colors take the place of
// the built-in themes', so the style looks as it was made. Those colors are the file's `styles.<style>`; every other
// style wears the file's own. Any other theme still reaches the style.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { keptName } from "../src/kept.ts";
import { readable } from "../src/readable.ts";
import type { ThemeRules } from "../src/theme.ts";
import { checkThemeFile, COLOR_KEYS, lineValue, type ModeColors, type ThemeFile } from "../src/theme-file.ts";

export interface NamedTheme {
  /** The value of `data-theme`. */
  readonly name: string;
  readonly label: string;
  readonly native?: string;
  readonly scheme: "light" | "dark";
  readonly description: string;
  /** What it sets, as custom properties, in the order of the file. */
  readonly values: readonly (readonly [string, string])[];
  /** What the styles other than the one made in the theme wear in place of some of `values`, as custom properties. */
  readonly others: readonly (readonly [string, string])[];
}

export interface ThemeFamily {
  /** The light theme's name, which names the family's file too. */
  readonly name: string;
  readonly label: string;
  readonly light: NamedTheme;
  readonly dark: NamedTheme;
  /** The file it is read from. */
  readonly file: ThemeFile;
}

const COLORS = new Set<string>(COLOR_KEYS);

/** Every theme file of `dir`, read and checked, as families. */
export function readFamilies(dir: string): ThemeFamily[] {
  const families: ThemeFamily[] = [];
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith(".theme.json")) continue;
    const where = `themes/${name}`;
    const { file, problems } = checkThemeFile(JSON.parse(readFileSync(join(dir, name), "utf8")));
    if (!file) throw new Error(`${where}:\n- ${problems.map((p) => `${p.path}: ${p.message}`).join("\n- ")}`);
    if (`${file.name}.theme.json` !== name) throw new Error(`${where}: its name is "${file.name}"`);
    if (!file.label || !file.light || !file.dark || (file.scheme ?? "auto") !== "auto")
      throw new Error(`${where}: a ready-made theme has a label and both modes, and its name follows the device`);
    // The one style the theme is made in, if any: its colors are the theme's own, the file's are the others'.
    const made = Object.entries(file.styles ?? {}).filter(([, o]) => o.light ?? o.dark);
    if (made.length > 1) throw new Error(`${where}: a ready-made theme is made in one style at most`);
    const own = made[0]?.[1];
    const theme = (scheme: "light" | "dark", colors: ModeColors, style?: ModeColors): NamedTheme => {
      const values: [string, string][] = [];
      const others: [string, string][] = [];
      for (const [key, value] of Object.entries(colors)) {
        if (key === "ink")
          for (const [role, share] of Object.entries(value as Record<string, number>))
            values.push([`--ab-private-ink-${role}`, `${String(round(share * 100))}%`]);
        else if (key === "separator") values.push(["--ab-color-separator", lineValue(value as string)]);
        else if (key === "connector") values.push(["--ab-connector-color", lineValue(value as string)]);
        else if (COLORS.has(key)) {
          const made = (style as Record<string, string | undefined> | undefined)?.[key];
          values.push([`--ab-color-${key}`, made ?? (value as string)]);
          if (made !== undefined) others.push([`--ab-color-${key}`, value as string]);
        }
      }
      for (const key of Object.keys(style ?? {}))
        if (!(key in colors)) throw new Error(`${where}: styles: ${key} is a color the theme doesn't set`);
      return {
        name: `${file.name}-${scheme}`,
        label: file.label ?? file.name,
        ...(file.native ? { native: file.native } : {}),
        scheme,
        description: file.description ?? "",
        values,
        others,
      };
    };
    families.push({
      name: file.name,
      label: file.label,
      light: theme("light", file.light, own?.light),
      dark: theme("dark", file.dark, own?.dark),
      file,
    });
  }
  return families;
}

const round = (n: number): number => Number(n.toFixed(2));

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
  const valuesOf = (theme: NamedTheme): Map<string, string> => {
    const values = new Map(declarationsOf(builtIn(theme.scheme)));
    const known = new Set([...values.keys(), ...EXTRA]);
    for (const [name] of theme.values)
      if (!known.has(name)) problems.push(`themes/${family.name}.theme.json: ${name} is no value of a theme`);
    for (const [name, value] of [...theme.values, ...theme.others]) values.set(name, value);
    if (rules) readable(values, rules, theme.scheme);
    for (const [name] of theme.values) {
      const kept = keptName(name);
      if (kept) values.set(kept, values.get(name) ?? "");
    }
    return values;
  };
  const block = (selector: string, values: Iterable<[string, string]>, indent = "  "): string =>
    `${indent}${selector} {\n${[...values].map(([k, v]) => `${indent}  ${k}: ${v};`).join("\n")}\n${indent}}`;
  const kept = [...new Set([...family.light.values, ...family.dark.values].map(([name]) => keptName(name)))].filter(
    (k): k is string => k !== null,
  );
  const [lightValues, darkValues] = [valuesOf(family.light), valuesOf(family.dark)];
  const at = (name: string): string => `[data-theme="${name}"]`;
  // The name follows the device: light, and in a dark one only what its dark mode says differently (and nothing of
  // what only the light mode says).
  const light = block(`${at(family.name)}, ${at(family.light.name)}`, lightValues);
  const dark = block(at(family.dark.name), darkValues);
  const followed = block(
    at(family.name),
    [
      ...[...darkValues].filter(([name, value]) => lightValues.get(name) !== value),
      ...[...lightValues.keys()]
        .filter((name) => !darkValues.has(name))
        .map((name): [string, string] => [name, "initial"]),
    ],
    "    ",
  );
  // A color with less room for light and shade says so (readable); another theme inside has all of it again.
  const shading = [...new Set(`${light}${dark}`.match(/--ab-private-shading-[a-z]+/g) ?? [])];
  return `/* ${family.label}: data-theme="${family.name}" follows the device, "${family.light.name}" and "${family.dark.name}" hold
   a mode. Generated from themes/${family.name}.theme.json. */
@layer abgin.tokens {
  /* Another theme inside drops the second copies (kept.ts). */
  :where([data-theme]) {
${[...kept, ...shading].map((k) => `    ${k}: initial;`).join("\n")}
  }
${light}
${dark}
  @media (prefers-color-scheme: dark) {
${followed}
  }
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
