// Component registry (COMPONENT_STANDARD.md sections 2 and 13, D-88). Every component has a metadata file next to its
// stylesheet. It is the single source for the class API: the modifier families are validated against the shared
// vocabularies, repeated rules (semantic colors, sizes) are generated from it, and `components.json` publishes it.
//
// Stylesheets mark generated rules with comments, so the sources stay plain CSS:
//   /* @colors */         one rule per semantic color, setting the color tokens of the component
//   /* @sizes */          one rule per size, from the control scale
//   /* @floors */         one rule per semantic color with its legibility floor (glass stylesheets)
//   /* @include name */   src/shared/name.css, with NAME replaced by the component's base class
//   /* @include name class */   the same, with CLASS replaced by a class of the component (`.dropdown-menu`), or by
//                                one of its pseudo-elements (`segmented::before`)
//   /* @include name {selector} */   the same, with .CLASS replaced by a whole selector, for a part that has no class of
//                                    its own (`{.pagination li > a}`)

import type { Pseudo } from "./pseudo.ts";
import { validateComponent, type ComponentMeta } from "./surfaces.ts";

export const SEMANTIC_ROLES = [
  "primary",
  "secondary",
  "accent",
  "neutral",
  "info",
  "success",
  "warning",
  "error",
] as const;
export const SIZES = ["xs", "sm", "md", "lg", "xl"] as const;
export const VARIANTS = ["soft", "outline", "ghost", "link"] as const;
export const SHAPES = ["pill", "square", "circle"] as const;
export const LAYOUTS = ["block", "wide"] as const;
export const CATEGORIES = ["actions", "forms", "data", "navigation", "feedback", "overlays", "layout"] as const;

export interface Modifiers {
  /** The component takes the semantic colors. */
  readonly color?: boolean;
  readonly size?: readonly string[];
  readonly variant?: readonly string[];
  readonly shape?: readonly string[];
  readonly layout?: readonly string[];
  /** Modifiers of this component only (COMPONENT_STANDARD.md section 11). */
  readonly own?: readonly string[];
}

export interface Component extends ComponentMeta {
  /** The base class; every other class of the component starts with it, except those of `classes`. */
  readonly base: string;
  readonly category: (typeof CATEGORIES)[number];
  readonly native: string;
  /** Opt-in presentation component with its own stylesheet outside the default bundles. */
  readonly optional?: true;
  readonly parts?: readonly string[];
  /** Further classes of the component whose names the catalog fixes (`tab` of the tabs). */
  readonly classes?: readonly string[];
  readonly modifiers?: Modifiers;
  /**
   * JavaScript the component needs, in both designs, and the module of `@abgin/ui` that has it: `countdown`. A script
   * that names the styles can't be in `@abgin/ui` (LOOK_CONTRACT.md section 7): its whole name, `@abgin/styles/look`.
   */
  readonly javascript?: "none" | "optional" | "required";
  readonly module?: string;
  /** Components whose classes its JavaScript writes, so a scan of an application's sources cannot see them. */
  readonly requires?: readonly string[];
  /**
   * The classes its JavaScript writes, by the words in an application's sources that tell it runs: the class of the
   * element (`gallery`), or a function (`openGallery`), several with a space between them. The Tailwind plugin adds
   * their rules when Tailwind finds such a word, because it can't find the classes themselves.
   */
  readonly created?: Readonly<Record<string, readonly string[]>>;
  /**
   * What a semantic color sets besides `--ab-<base>-color`: `content` (`--ab-<base>-content`, the color on it), `ink`
   * (how much of the text color is mixed into the color so it is legible as text), and `shading` (`--ab-part-shading`,
   * how much of the light and shade a style puts on a colored piece its text still reads with, from the theme).
   */
  readonly color?: readonly ("content" | "ink" | "shading")[];
  /** Component tokens a size sets from the control scale: `height`, `padding`, `font-size`. */
  readonly scale?: readonly ("height" | "padding" | "font-size")[];
  /**
   * What the component looks like without a modifier. `color` is a semantic role, or `none` when the component uses the
   * theme's base colors until you pick one (an input, an alert). Every component that takes colors names it.
   */
  readonly defaults?: Defaults;
  /** Why the component does not take the colors or the sizes, in a sentence for the reader of the standard. */
  readonly exceptions?: Exceptions;
  /**
   * Parts that are not surfaces but that a style draws by their role (docs/LOOK_CONTRACT.md, section 3): `item`, a row
   * or link of a list or bar that can be the chosen one.
   */
  readonly roles?: readonly LookRole[];
}

/** The roles of the Look Contract that are not surfaces. */
export const LOOK_ROLES = ["item"] as const;
export interface LookRole {
  readonly selector: string;
  readonly role: (typeof LOOK_ROLES)[number];
}

export type DefaultColor = (typeof SEMANTIC_ROLES)[number] | "none";

export interface Defaults {
  readonly color?: DefaultColor;
}

/** The families every component takes unless it gives a reason (COMPONENT_STANDARD.md section 2.8). */
export const CORE_FAMILIES = ["color", "size"] as const;

export type Exceptions = Readonly<Partial<Record<(typeof CORE_FAMILIES)[number], string>>>;

const VOCABULARY: Readonly<Record<string, readonly string[]>> = {
  size: SIZES,
  variant: VARIANTS,
  shape: SHAPES,
  layout: LAYOUTS,
};
const RESERVED = new Set<string>([...SEMANTIC_ROLES, ...SIZES, ...VARIANTS, ...SHAPES, ...LAYOUTS]);
/** Parts of the approved catalog that are reserved words; their components do not have that family (D-88). */
const APPROVED_PARTS: ReadonlySet<string> = new Set(["field-error", "navbar-link"]);
const WORD = /^[a-z][a-z0-9-]*$/;

/** Checks a metadata file against the grammar of COMPONENT_STANDARD.md section 2. */
export function validate(meta: Component, file: string): void {
  validateComponent(meta, file);
  const problem = (text: string): never => {
    throw new Error(`${file}: ${text}`);
  };
  if (!WORD.test(meta.base)) problem(`invalid base class "${meta.base}"`);
  if (!CATEGORIES.includes(meta.category)) problem(`unknown category "${meta.category}"`);
  if (!meta.native) problem("no native basis");
  for (const word of meta.classes ?? []) if (!WORD.test(word)) problem(`invalid class "${word}"`);
  if ((meta.javascript ?? "none") !== "none" && !meta.module) problem("`javascript` without a module");
  if (meta.module && (meta.javascript ?? "none") === "none") problem("a module without `javascript`");
  if (meta.module?.startsWith("@abgin/ui/")) problem(`write the module as "${meta.module.slice(10)}"`);
  if (meta.module?.startsWith("@") && !meta.module.startsWith("@abgin/styles/"))
    problem("a module outside @abgin/ui is one of @abgin/styles");
  for (const [family, words] of Object.entries(VOCABULARY))
    for (const word of meta.modifiers?.[family as "size"] ?? [])
      if (!words.includes(word)) problem(`"${word}" is not in the ${family} vocabulary`);
  for (const word of [...(meta.parts ?? []), ...(meta.modifiers?.own ?? [])]) {
    if (!WORD.test(word)) problem(`invalid class part "${word}"`);
    if (RESERVED.has(word) && !APPROVED_PARTS.has(`${meta.base}-${word}`)) problem(`"${word}" is a reserved modifier`);
  }
  if (Boolean(meta.color) !== Boolean(meta.modifiers?.color)) problem("`color` and `modifiers.color` disagree");
  if (meta.scale && !meta.modifiers?.size) problem("`scale` without sizes");
  const fallback = meta.defaults?.color;
  if (meta.modifiers?.color && fallback === undefined) problem("a component with colors names its default color");
  if (fallback !== undefined && !meta.modifiers?.color) problem("a default color without colors");
  if (fallback !== undefined && fallback !== "none" && !SEMANTIC_ROLES.includes(fallback))
    problem(`unknown default color "${fallback}"`);
  for (const [family, reason] of Object.entries(meta.exceptions ?? {})) {
    if (!(CORE_FAMILIES as readonly string[]).includes(family)) problem(`no exception is possible for "${family}"`);
    if (typeof reason !== "string" || reason.trim().length < 20) problem(`the ${family} exception needs a reason`);
    const has = family === "color" ? Boolean(meta.modifiers?.color) : (meta.modifiers?.size ?? []).length > 0;
    if (has) problem(`an exception for ${family}, which the component takes`);
  }
  for (const s of meta.surfaces)
    if (!isOwn(s.selector.slice(1), meta)) problem(`surface ${s.selector} is not a class of ${meta.base}`);
  for (const r of meta.roles ?? []) {
    if (!(LOOK_ROLES as readonly string[]).includes(r.role)) problem(`unknown role "${r.role}"`);
    if (!/^\.[a-z][a-z0-9-]*$/.test(r.selector) || !isOwn(r.selector.slice(1), meta))
      problem(`role ${r.selector} is not a class of ${meta.base}`);
  }
}

/** Whether a class belongs to the component. */
export const isOwn = (name: string, meta: Component): boolean =>
  name === meta.base || name.startsWith(`${meta.base}-`) || (meta.classes ?? []).includes(name);

/** Every class of a component, the base class first. */
export function classesOf(meta: Component): string[] {
  const m = meta.modifiers ?? {};
  const words = [
    ...(meta.parts ?? []),
    ...(m.color ? SEMANTIC_ROLES : []),
    ...(m.size ?? []),
    ...(m.variant ?? []),
    ...(m.shape ?? []),
    ...(m.layout ?? []),
    ...(m.own ?? []),
  ];
  return [meta.base, ...(meta.classes ?? []), ...words.map((word) => `${meta.base}-${word}`)];
}

function colors(meta: Component, css: string): string {
  const { base } = meta;
  // Neutral has no hue of its own: where a color must stand out from the page, its text color takes the place.
  const vivid = `--ab-private-${base}-vivid`;
  return SEMANTIC_ROLES.map(
    (role) =>
      `.${base}-${role} {\n` +
      `  --ab-${base}-color: var(--ab-color-${role});\n` +
      (meta.color?.includes("content") ? `  --ab-${base}-content: var(--ab-color-${role}-content);\n` : "") +
      (meta.color?.includes("ink") ? `  --ab-private-${base}-ink: var(--ab-private-ink-${role});\n` : "") +
      (meta.color?.includes("shading") ? `  --ab-part-shading: var(--ab-private-shading-${role}, 1);\n` : "") +
      (role === "neutral" && css.includes(`var(${vivid}`) ? `  ${vivid}: var(--ab-${base}-text);\n` : "") +
      "}",
  ).join("\n");
}

function sizes(meta: Component): string {
  const token = { height: "height", padding: "padding", "font-size": "text" } as const;
  return SIZES.map(
    (size) =>
      `.${meta.base}-${size} {\n` +
      (meta.scale ?? [])
        .map((name) => `  --ab-${meta.base}-${name}: var(--ab-control-${token[name]}-${size});\n`)
        .join("") +
      "}",
  ).join("\n");
}

function floors(meta: Component): string {
  return SEMANTIC_ROLES.map(
    (role) =>
      `.${meta.base}-${role} {\n  --ab-private-${meta.base}-floor: max(var(--ab-material-legibility-floor-${role}), var(--ab-private-floor-${role}));\n}`,
  ).join("\n");
}

/** Puts the shared pieces in place of their markers; `shared` reads a file of src/shared, and `base` is the class. */
export function include(css: string, base: string, shared: (name: string) => string): string {
  const marker = /\/\* @include ([a-z-]+)(?: ([a-z-]+(?:::[a-z-]+)?|\{[^}]+\}))? \*\//g;
  return css.replace(marker, (_, name: string, cls?: string) => {
    const selector = cls?.startsWith("{") ? cls.slice(1, -1).trim() : undefined;
    const text = shared(name)
      .replaceAll("NAME", base)
      .replaceAll(selector === undefined ? "CLASS" : ".CLASS", selector ?? cls ?? base);
    return include(text, base, shared);
  });
}

/** Replaces all markers of a component stylesheet; `shared` reads a file of src/shared. */
export function expand(css: string, meta: Component, shared: (name: string) => string): string {
  return include(css, meta.base, shared).replace(/\/\* @(colors|sizes|floors) \*\//g, (_, kind: string) => {
    if (kind === "colors") return colors(meta, css);
    return kind === "sizes" ? sizes(meta) : floors(meta);
  });
}

/** A component as `components.json` publishes it: the class API, for documentation, tools, and tests. */
export interface PublishedComponent {
  readonly name: string;
  readonly base: string;
  readonly category: string;
  readonly native: string;
  readonly optional?: true;
  readonly parts: readonly string[];
  /** Classes that do not start with the base class. */
  readonly classes: readonly string[];
  readonly modifiers: Required<Modifiers>;
  readonly defaults: Defaults;
  readonly exceptions: Exceptions;
  readonly surfaces: ComponentMeta["surfaces"];
  readonly roles: readonly LookRole[];
  /** JavaScript the component needs, and the entry point that has it (`@abgin/ui/tabs`). */
  readonly javascript: "none" | "optional" | "required";
  readonly module: string | null;
  readonly requires: readonly string[];
  /** The classes its JavaScript writes, by the words in the sources that tell it runs. */
  readonly created: Readonly<Record<string, readonly string[]>>;
  readonly css: string;
  /**
   * The pseudo-elements each part leaves free for a style (docs/LOOK_CONTRACT.md, section 4, rule 2), for the parts
   * that draw with one of their own: `"tab": ["after"]`. A part that isn't listed leaves both free.
   */
  readonly free: Readonly<Record<string, readonly Pseudo[]>>;
}

export function publish(meta: Component, free: ReadonlyMap<string, readonly Pseudo[]> = new Map()): PublishedComponent {
  const m = meta.modifiers ?? {};
  return {
    name: meta.name,
    base: meta.base,
    category: meta.category,
    native: meta.native,
    ...(meta.optional ? { optional: meta.optional } : {}),
    parts: meta.parts ?? [],
    classes: meta.classes ?? [],
    modifiers: {
      color: m.color ?? false,
      size: m.size ?? [],
      variant: m.variant ?? [],
      shape: m.shape ?? [],
      layout: m.layout ?? [],
      own: m.own ?? [],
    },
    defaults: meta.defaults ?? {},
    exceptions: meta.exceptions ?? {},
    surfaces: meta.surfaces,
    roles: meta.roles ?? [],
    javascript: meta.javascript ?? "none",
    module: meta.module ? (meta.module.startsWith("@") ? meta.module : `@abgin/ui/${meta.module}`) : null,
    requires: meta.requires ?? [],
    created: meta.created ?? {},
    css: `components/${meta.name}.css`,
    free: Object.fromEntries(
      classesOf(meta)
        .sort()
        .flatMap((c) => (free.has(c) ? [[c, free.get(c)!]] : [])),
    ),
  };
}
