// `@abgin/tailwind`: the Tailwind CSS 4 plugin (D-101). `@plugin "@abgin/tailwind";` adds the tokens and themes as base
// styles, the color tokens as Tailwind colors (`bg-primary`), and every component class as a Tailwind component: emitted
// only when Tailwind finds the class in the sources, and usable with variants (`md:btn-lg`). Options select the
// components, add design packs, and set a class prefix. The CSS comes from @abgin/css when this package is built
// (scripts/build.ts); the plugin needs nothing else at run time.

import plugin from "tailwindcss/plugin";
import data, { type CssObject, type Entry } from "#data";

export interface AbginTailwindOptions {
  /** Components to include, by name (`button`, `modal`), as a list or a comma-separated string. Default: all. */
  readonly components?: readonly string[] | string;
  /**
   * Design packs to add (D-113), as a list or a comma-separated string: `glass` adds `data-design="glass"`, its tokens
   * and its patches for the components. Default: none, so the plugin builds Standard only.
   */
  readonly languages?: readonly string[] | string;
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
 * A rule of cascade level `level`, inside the layer `abgin` of Tailwind's utilities layer and one `lower` layer deeper for
 * every level below the highest: a deeper layer loses to its parent whatever the order (scripts/convert.ts).
 */
function rule([selector, level, conditions, declarations]: Entry): CssObject {
  let body: CssObject = declarations;
  for (const condition of [...conditions].reverse()) body = { [condition]: body };
  for (let i = level; i < data.depth - 1; i++) body = { "@layer lower": body };
  return { [selector]: { "@layer abgin": body } };
}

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
    if (name !== "glass") throw new Error(`@abgin/tailwind: unknown design pack "${name}" (known: glass)`);
  if (packs.includes("glass")) {
    base.push(...data.glassBase);
    // Global glass rules that can conflict with component rules come with every glass component, registered under its
    // base class; a page that uses several of them has identical copies (scripts/build.ts).
    for (const component of selected.filter((c) => c.glass.length)) {
      const anchor = `.${data.prefix}${component.base}:not(*)`;
      for (const [selector, ...rest] of data.glassGlobal)
        entries.push([selector.replaceAll(data.anchors, anchor), ...rest]);
    }
    entries.push(...selected.flatMap((c) => c.glass));
  }
  entries.push(...data.utilities);
  return prefixed({ base, components: entries.map(rule) }, prefix);
}

const colors = Object.fromEntries(data.colors.map((name) => [name, `var(--ab-color-${name})`]));

/** `@plugin "@abgin/tailwind";`, or with options: `@plugin "@abgin/tailwind" { languages: glass; prefix: "ab-"; }`. */
const abgin: ReturnType<typeof plugin.withOptions<AbginTailwindOptions>> = plugin.withOptions<AbginTailwindOptions>(
  (options) => (api) => {
    const { base, components } = styles(options);
    // Tailwind reads an array as rules in order, which keeps rules with the same selector apart.
    api.addBase(base as unknown as CssObject);
    api.addComponents(components as Record<string, CssObject>[]);
  },
  () => ({ theme: { extend: { colors } } }),
);

export default abgin;
export const version: string = data.version;
