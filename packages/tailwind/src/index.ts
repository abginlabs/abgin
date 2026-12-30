// `@abgin/tailwind`: the Tailwind CSS 4 plugin (D-101). `@plugin "@abgin/tailwind";` adds the tokens and themes as base
// styles, the color tokens as Tailwind colors (`bg-primary`), and every component class as a Tailwind component: emitted
// only when Tailwind finds the class in the sources, and usable with variants (`md:btn-lg`). Options select the
// components, add design packs, and set a class prefix. The CSS comes from @abgin/css when this package is built
// (scripts/build.ts); the plugin needs nothing else at run time.

import plugin from "tailwindcss/plugin";
import data, { type CssObject, type Entry, type GlobalEntry, type Place } from "#data";
import { themeFileStyles } from "./theme-file.ts";

export interface AbginTailwindOptions {
  /** Components to include, by name (`button`, `modal`), as a list or a comma-separated string. Default: all. */
  readonly components?: readonly string[] | string;
  /**
   * Design packs to add (D-113), as a list or a comma-separated string: `glass` adds `data-style="glass"`, its tokens
   * and its patches for the components. The styles of @abgin/styles (preview) come the same way, by name: `clay`,
   * `jelly`, `neumorphism`, `skeuo`. Default: none, so the plugin builds Standard only.
   */
  readonly languages?: readonly string[] | string;
  /**
   * Ready-made themes of @abgin/css to add, as a list or a comma-separated string: `sadaf` adds `data-theme="sadaf"`
   * and `"sadaf-dark"`. Default: none; the built-in light and dark are always in.
   */
  readonly themes?: readonly string[] | string;
  /**
   * Theme files of your own to add (`@abgin/css/theme.schema.json`), one or a list, as JSON: `{ themeFile: brand }`
   * after `import brand from "./brand.theme.json" with { type: "json" }` adds `data-theme="brand"`. Options written in
   * CSS can't hold one: put the plugin in a file of your own and load that (THEMES.md).
   */
  readonly themeFile?: object | readonly object[];
  /** A class prefix, as `@abgin/css` applies it (`ab-` -> `.ab-btn`, `[data-ab-theme]`). Default: none. */
  readonly prefix?: string;
}

export interface Styles {
  readonly base: CssObject[];
  readonly components: CssObject[];
}

const PREFIX = /^(?:[a-z][a-z0-9]*-)?$/;

/** The component names `selection` selects, with what they require, in the order of @abgin/css. */
export function selectComponents(selection: AbginTailwindOptions["components"]): string[] {
  const names = Object.keys(data.components);
  const wanted =
    selection === undefined || selection === "all"
      ? names
      : (typeof selection === "string" ? selection.split(/[\s,]+/) : [...selection]).filter(Boolean);
  const chosen = new Set<string>();
  const add = (name: string): void => {
    const component = data.components[name];
    if (!component) throw new Error(`@abgin/tailwind: unknown component "${name}" (known: ${names.join(", ")})`);
    if (chosen.has(name)) return;
    chosen.add(name);
    component.requires.forEach(add);
  };
  wanted.forEach(add);
  return names.filter((n) => chosen.has(n));
}

/** Replaces the prefix placeholder in every key and value. */
function prefixed<T>(value: T, prefix: string): T {
  if (typeof value === "string") return value.replaceAll(data.prefix, prefix) as T;
  if (Array.isArray(value)) return value.map((v: unknown) => prefixed(v, prefix)) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]: [string, unknown]) => [prefixed(k, prefix), prefixed(v, prefix)]),
    ) as T;
  return value;
}

/**
 * The rules, each inside the layer `abgin` of Tailwind's utilities layer and one `lower` layer deeper for every level
 * below the highest: a deeper layer loses to its parent whatever the order (scripts/convert.ts). Only the levels of the
 * rules written count, so a build without the styles nests no deeper for them. A rule of level -1 stands in no layer of
 * Abgin: it wins over a utility that has no specificity (scripts/build.ts, FREE).
 */
function rules(entries: readonly Entry[]): CssObject[] {
  const used = [...new Set(entries.map(([, level]) => level))].filter((level) => level >= 0).sort((a, b) => a - b);
  const rank = new Map(used.map((level, index) => [level, index]));
  return entries.map(([selector, level, conditions, declarations]) => {
    let body: CssObject = declarations;
    for (const condition of [...conditions].reverse()) body = { [condition]: body };
    if (level < 0) return { [selector]: body };
    for (let i = rank.get(level) ?? 0; i < used.length - 1; i++) body = { "@layer lower": body };
    return { [selector]: { "@layer abgin": body } };
  });
}

/** The global rules of a style that a place needs, once for each of its anchors. */
const globals = (list: readonly GlobalEntry[], { anchors, needs }: Place): Entry[] =>
  anchors.flatMap((anchor, index) =>
    needs.flatMap((need): Entry[] => {
      const entry = list[need];
      if (!entry) return [];
      const [selector, level, conditions, declarations, keyed] = entry;
      if (keyed && index > 0) return [];
      return [[selector.replaceAll(data.anchors, anchor), level, conditions, declarations]];
    }),
  );

/** The base styles and components that `options` select, with the prefix applied. */
export function styles(options: AbginTailwindOptions = {}): Styles {
  const prefix = options.prefix ?? "";
  if (!PREFIX.test(prefix))
    throw new Error(`@abgin/tailwind: invalid prefix "${prefix}" (lowercase letters and digits, then "-")`);
  const selected = selectComponents(options.components).flatMap((name) => data.components[name] ?? []);
  const base: CssObject[] = [...data.base];
  const seen = new Set<string>();
  for (const def of selected.flatMap((c) => c.defs)) {
    const id = JSON.stringify(def);
    if (!seen.has(id)) base.push(def);
    seen.add(id);
  }
  const entries: Entry[] = selected.flatMap((c) => c.standard);
  const { languages = [] } = options;
  const packs = (typeof languages === "string" ? languages.split(/[\s,]+/) : [...languages]).filter(Boolean);
  for (const name of packs)
    if (name !== "glass" && !data.styles[name])
      throw new Error(
        `@abgin/tailwind: unknown design pack "${name}" (known: ${["glass", ...Object.keys(data.styles)].join(", ")})`,
      );
  if (packs.includes("glass")) {
    base.push(...data.glassBase);
    // Global glass rules that can conflict with the rules of a component come with it, registered where its rules are
    // (scripts/build.ts); for everything else they are base styles, written once.
    for (const place of [...data.glassRegions, ...selected]) entries.push(...globals(data.glassGlobal, place));
    entries.push(...selected.flatMap((c) => c.glass));
  }
  // A style: its global rules as base styles, and its patches for the components included, each with the global rules
  // that can conflict with them registered under the component, as for Glass.
  for (const name of new Set(packs)) {
    const stored = data.styles[name];
    if (!stored) continue;
    // The rules name the style's gate; it is written once in the data.
    const gate = JSON.stringify(stored.gate).slice(1, -1);
    const style = JSON.parse(JSON.stringify(stored).replaceAll(data.gate, gate)) as typeof stored;
    base.push(...style.base);
    for (const place of style.regions) entries.push(...globals(style.global, place));
    for (const component of selectComponents(options.components)) {
      const patch = style.components[component];
      if (!patch) continue;
      entries.push(...globals(style.global, patch), ...patch.rules);
    }
  }
  entries.push(...data.utilities);
  // A theme comes after everything that sets tokens, so its values win.
  const { themes = [] } = options;
  for (const name of new Set((typeof themes === "string" ? themes.split(/[\s,]+/) : [...themes]).filter(Boolean))) {
    const theme = data.themes[name];
    if (!theme)
      throw new Error(`@abgin/tailwind: unknown theme "${name}" (known: ${Object.keys(data.themes).join(", ")})`);
    base.push(...theme.base);
  }
  // A theme file of your own comes last, so it wins over a ready-made one.
  const files = options.themeFile ?? [];
  base.push(...themeFileStyles(Array.isArray(files) ? files : [files]));
  return prefixed({ base, components: rules(entries) }, prefix);
}

const colors = Object.fromEntries(data.colors.map((name) => [name, `var(--ab-color-${name})`]));
/** The five gaps and the corners of the theme: `gap-related`, `p-group`, `rounded-box`, by the names of a theme file. */
const spacing = Object.fromEntries(
  ["tight", "related", "group", "section", "page"].map((name) => [name, `var(--ab-gap-${name})`]),
);
const borderRadius = {
  small: "var(--ab-radius-indicator)",
  control: "var(--ab-radius-control)",
  box: "var(--ab-radius-container)",
};
/** The fonts of the theme. Tailwind's reset gives the page `sans`, so the page keeps Abgin's letters. */
const fontFamily = {
  sans: "var(--ab-theme-font-text, var(--ab-font-sans))",
  mono: "var(--ab-theme-font-code, var(--ab-font-mono))",
};

/**
 * `@plugin "@abgin/tailwind";`, or with options: `@plugin "@abgin/tailwind" { languages: glass, clay; themes: nilufar; prefix: "ab-"; }`.
 */
const abgin: ReturnType<typeof plugin.withOptions<AbginTailwindOptions>> = plugin.withOptions<AbginTailwindOptions>(
  (options) => (api) => {
    const { base, components } = styles(options);
    // Tailwind reads an array as rules in order, which keeps rules with the same selector apart.
    api.addBase(base as unknown as CssObject);
    api.addComponents(components as Record<string, CssObject>[]);
  },
  () => ({ theme: { extend: { colors, spacing, borderRadius, fontFamily } } }),
);

export default abgin;
export const version: string = data.version;
