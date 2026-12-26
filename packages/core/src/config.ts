// Configuration model (ARCHITECTURE.md section 6.1, DESIGN_TOKENS.md "Dimensions").
//
// The DOM is the only source of truth: configuration lives in attributes, CSS resolves design and theme
// through custom-property inheritance, and these functions read the same attributes. Nothing here keeps
// state, and nothing touches a browser global until a function is called, so importing this module is safe
// in Node.js and in server-rendered pages.

/** Built-in design languages plus any pack an application loads (D-113). */
export type Design = "standard" | "glass" | (string & {});
export type Quality = "lite" | "balanced" | "ultra" | "auto";
export type Direction = "ltr" | "rtl";
export type Preference = "auto" | "reduced";
/** Built-in themes plus any custom theme name defined in CSS. */
export type ThemeName = "light" | "dark" | "auto" | (string & {});
/** Built-in material presets plus any custom preset defined in CSS. */
export type MaterialName = "regular" | "clear" | "frosted" | "vivid" | (string & {});

/** The shape dial (D-113): how round corners are, from square to twice the built-in radii. */
export type Shape = "square" | "soft" | "regular" | "round";
/** The density dial (D-113): control heights, padding, and spacing, a step down or up. */
export type Density = "compact" | "regular" | "roomy";

export type Dimension =
  | "style"
  | "theme"
  | "shape"
  | "density"
  | "quality"
  | "material"
  | "transparency"
  | "motion"
  | "taste"
  | "taste-template"
  | "taste-effect";

export const BUILT_IN_DESIGNS: readonly Design[] = ["standard", "glass"];
export const SHAPES: readonly Shape[] = ["square", "soft", "regular", "round"];
export const DENSITIES: readonly Density[] = ["compact", "regular", "roomy"];
export const QUALITIES: readonly Quality[] = ["lite", "balanced", "ultra", "auto"];
export const PREFERENCES: readonly Preference[] = ["auto", "reduced"];
export const BUILT_IN_THEMES: readonly ThemeName[] = ["light", "dark", "auto"];
export const BUILT_IN_MATERIALS: readonly MaterialName[] = ["regular", "clear", "frosted", "vivid"];

/** Values in effect when no element sets an attribute. */
export const DEFAULTS: Readonly<{
  style: Design;
  theme: ThemeName;
  shape: Shape;
  density: Density;
  quality: Quality;
  material: MaterialName;
  direction: Direction;
}> = Object.freeze({
  style: "standard",
  theme: "auto",
  shape: "regular",
  density: "regular",
  quality: "auto",
  material: "regular",
  direction: "ltr",
});

/** Media queries that reduce transparency or motion regardless of attributes (D-27: pages can only reduce). */
export const MEDIA: Readonly<{
  dark: string;
  reducedMotion: string;
  reducedTransparency: string;
  moreContrast: string;
  forcedColors: string;
}> = Object.freeze({
  dark: "(prefers-color-scheme: dark)",
  reducedMotion: "(prefers-reduced-motion: reduce)",
  reducedTransparency: "(prefers-reduced-transparency: reduce)",
  moreContrast: "(prefers-contrast: more)",
  forcedColors: "(forced-colors: active)",
});

/** Theme and material names follow the class-name rules, so they are safe in attribute selectors. */
const NAME = /^[a-z][a-z0-9-]*$/;
const PREFIX = /^(?:[a-z][a-z0-9]*-)?$/;

/** The minimal node shape resolution needs; DOM elements satisfy it. */
export interface ConfigNode {
  getAttribute(name: string): string | null;
  readonly parentElement: ConfigNode | null;
  getRootNode?(): unknown;
}

export interface ResolveOptions {
  /** Class and attribute prefix, for example `"ab-"`; empty by default (COMPONENT_STANDARD.md section 2.7). */
  prefix?: string;
  /** Media-query evaluator; defaults to `matchMedia` where it exists and to "no match" elsewhere. */
  media?: (query: string) => boolean;
  /** Computed `direction` for `dir="auto"`; defaults to `getComputedStyle` where it exists. */
  computedDirection?: (node: ConfigNode) => string | undefined;
}

export interface ResolvedConfig {
  style: Design;
  /** The nearest `data-theme` value (`auto` when none); see `colorScheme` for the scheme in effect. */
  theme: ThemeName;
  /** `light` or `dark` for built-in themes (`auto` follows the system); `null` for a custom theme. */
  colorScheme: "light" | "dark" | null;
  /** The nearest `data-shape` (`regular` when none). A design pack may set its own roundness under it. */
  shape: Shape;
  /** The nearest `data-density` (`regular` when none). */
  density: Density;
  direction: Direction;
  quality: Quality;
  material: MaterialName;
  reducedTransparency: boolean;
  reducedMotion: boolean;
}

export function assertPrefix(prefix: string): string {
  if (!PREFIX.test(prefix)) {
    throw new TypeError(`Invalid Abgin prefix "${prefix}": use lowercase letters and digits ending in "-", or "".`);
  }
  return prefix;
}

/** Attribute name of a dimension, with the optional prefix (`dir` is never prefixed). */
export function attributeName(dimension: Dimension, prefix = ""): string {
  return `data-${assertPrefix(prefix)}${dimension}`;
}

function isShape(value: string): value is Shape {
  return (SHAPES as readonly string[]).includes(value);
}
function isDensity(value: string): value is Density {
  return (DENSITIES as readonly string[]).includes(value);
}
function isQuality(value: string): value is Quality {
  return (QUALITIES as readonly string[]).includes(value);
}
function isPreference(value: string): value is Preference {
  return (PREFERENCES as readonly string[]).includes(value);
}
function isName(value: string): boolean {
  return NAME.test(value);
}

/** The parent in the flat tree: shadow roots continue at their host, as CSS inheritance does. */
function parentOf(node: ConfigNode): ConfigNode | null {
  if (node.parentElement) return node.parentElement;
  const root = node.getRootNode?.() as { host?: ConfigNode } | undefined;
  return root && root !== node && root.host ? root.host : null;
}

/** Ancestors including the node itself, nearest first. */
export function* ancestry(node: ConfigNode): Generator<ConfigNode> {
  for (let n: ConfigNode | null = node; n; n = parentOf(n)) yield n;
}

/**
 * The nearest recognized value of a dimension on the node or an ancestor. Unrecognized values are skipped,
 * because CSS ignores them too (no selector matches them).
 */
function nearest<T extends string>(
  node: ConfigNode,
  name: string,
  accept: (value: string) => value is T,
): T | undefined;
function nearest(node: ConfigNode, name: string, accept: (value: string) => boolean): string | undefined;
function nearest(node: ConfigNode, name: string, accept: (value: string) => boolean): string | undefined {
  for (const n of ancestry(node)) {
    const value = n.getAttribute(name);
    if (value !== null && accept(value)) return value;
  }
  return undefined;
}

/** Whether the node or an ancestor sets the preference to `reduced` (a nested `auto` cannot undo it). */
function reducedByAttribute(node: ConfigNode, name: string): boolean {
  for (const n of ancestry(node)) if (n.getAttribute(name) === "reduced") return true;
  return false;
}

function defaultMedia(query: string): boolean {
  const match = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
  return typeof match === "function" ? match.call(globalThis, query).matches : false;
}

function defaultComputedDirection(node: ConfigNode): string | undefined {
  const computed = (globalThis as { getComputedStyle?: (e: unknown) => { direction: string } }).getComputedStyle;
  return typeof computed === "function" ? computed.call(globalThis, node).direction : undefined;
}

function resolveDirection(node: ConfigNode, options: ResolveOptions): Direction {
  for (const n of ancestry(node)) {
    const value = n.getAttribute("dir")?.toLowerCase();
    if (value === "ltr" || value === "rtl") return value;
    if (value === "auto") {
      const computed = (options.computedDirection ?? defaultComputedDirection)(node);
      return computed === "rtl" ? "rtl" : "ltr";
    }
  }
  return DEFAULTS.direction;
}

/** Resolves every configuration dimension for an element, as CSS does for the same element. */
export function resolve(node: ConfigNode, options: ResolveOptions = {}): ResolvedConfig {
  const prefix = options.prefix ?? "";
  const media = options.media ?? defaultMedia;
  const theme = nearest(node, attributeName("theme", prefix), isName) ?? DEFAULTS.theme;
  const colorScheme =
    theme === "light" || theme === "dark" ? theme : theme === "auto" ? (media(MEDIA.dark) ? "dark" : "light") : null;
  return {
    style: nearest(node, attributeName("style", prefix), isName) ?? DEFAULTS.style,
    theme,
    colorScheme,
    shape: nearest(node, attributeName("shape", prefix), isShape) ?? DEFAULTS.shape,
    density: nearest(node, attributeName("density", prefix), isDensity) ?? DEFAULTS.density,
    direction: resolveDirection(node, options),
    quality: nearest(node, attributeName("quality", prefix), isQuality) ?? DEFAULTS.quality,
    material: nearest(node, attributeName("material", prefix), isName) ?? DEFAULTS.material,
    reducedTransparency:
      reducedByAttribute(node, attributeName("transparency", prefix)) ||
      media(MEDIA.reducedTransparency) ||
      media(MEDIA.moreContrast),
    reducedMotion: reducedByAttribute(node, attributeName("motion", prefix)) || media(MEDIA.reducedMotion),
  };
}

/** The minimal element shape `configure()` writes to; DOM elements satisfy it. */
export interface ConfigTarget {
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

/** `null` removes the attribute (the element then inherits); omitted dimensions are left unchanged. */
export interface ConfigureOptions {
  style?: Design | null;
  theme?: ThemeName | null;
  shape?: Shape | null;
  density?: Density | null;
  quality?: Quality | null;
  material?: MaterialName | null;
  transparency?: Preference | null;
  motion?: Preference | null;
  direction?: Direction | "auto" | null;
  /** A taste of `@abgin/taste`: `"off"` shows nothing of the one the page imports, `null` shows it again. */
  taste?: "off" | (string & {}) | null;
  /** The template of the taste: `"off"` gives the page its own theme back, and the pictures stay. */
  tasteTemplate?: "off" | (string & {}) | null;
  /** The effect of the taste: with `"off"` nothing falls, and the rest stays. */
  tasteEffect?: "off" | (string & {}) | null;
}

export interface ConfigureTarget {
  /** Element to configure; defaults to `document.documentElement`. */
  root?: ConfigTarget;
  prefix?: string;
}

/** Every dimension that can be set, and the values it takes. */
const ACCEPTS: Readonly<Record<keyof ConfigureOptions, (value: string) => boolean>> = {
  style: isName,
  theme: isName,
  shape: isShape,
  density: isDensity,
  quality: isQuality,
  material: isName,
  transparency: isPreference,
  motion: isPreference,
  direction: (value) => value === "ltr" || value === "rtl" || value === "auto",
  taste: isName,
  tasteTemplate: isName,
  tasteEffect: isName,
};

/**
 * Writes configuration attributes on an element (the document root by default). It keeps no hidden state:
 * the attributes are the configuration, and CSS applies them without JavaScript. It never loads glass code.
 *
 * The prefix, the root, every dimension name, and every value are validated before the first write, so
 * invalid input throws a `TypeError` and leaves the element unchanged. An error thrown by the element itself
 * while an attribute is written (for example by a custom setter) is not rolled back.
 */
export function configure(options: ConfigureOptions, target: ConfigureTarget = {}): void {
  const prefix = assertPrefix(target.prefix ?? "");
  const root =
    target.root ?? (globalThis as { document?: { documentElement: ConfigTarget } }).document?.documentElement;
  if (!root) throw new TypeError("configure() needs a root element outside a browser document.");
  const writes: { name: string; value: string | null }[] = [];
  for (const [dimension, value] of Object.entries(options) as [keyof ConfigureOptions, string | null | undefined][]) {
    if (value === undefined) continue;
    if (!Object.hasOwn(ACCEPTS, dimension)) throw new TypeError(`Unknown configuration dimension "${dimension}".`);
    if (value !== null && (typeof value !== "string" || !ACCEPTS[dimension](value)))
      throw new TypeError(`Invalid value ${JSON.stringify(value)} for ${dimension}.`);
    // Words in an attribute have a hyphen between them: tasteTemplate is data-taste-template.
    const name = dimension.replace(/[A-Z]/, "-$&").toLowerCase() as Dimension;
    writes.push({ name: dimension === "direction" ? "dir" : attributeName(name, prefix), value });
  }
  for (const { name, value } of writes) {
    if (value === null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  }
}

/** The prefixes read in this task. */
let prefixes: Map<unknown, string> | null = null;

/**
 * Reads the class prefix that the loaded CSS declares (`--ab-prefix`), so JavaScript and CSS cannot disagree
 * (BUILD_AND_DISTRIBUTION.md section 5). Returns `""` outside a browser or when the CSS sets none.
 *
 * An answer holds until the current task ends. Behaviors start one after another and each writes to the page, so asking
 * the browser every time would cost a style pass of the whole page for each component.
 */
export function readPrefix(root?: unknown): string {
  const g = globalThis as {
    document?: { documentElement: unknown };
    getComputedStyle?: (e: unknown) => { getPropertyValue(name: string): string };
  };
  const element = root ?? g.document?.documentElement;
  if (!element || typeof g.getComputedStyle !== "function") return "";
  const known = prefixes?.get(element);
  if (known !== undefined) return known;
  const raw = g.getComputedStyle.call(globalThis, element).getPropertyValue("--ab-prefix").trim();
  const value = raw.replace(/^(["'])(.*)\1$/, "$2");
  const prefix = PREFIX.test(value) ? value : "";
  if (!prefixes) {
    prefixes = new Map();
    queueMicrotask(() => {
      prefixes = null;
    });
  }
  prefixes.set(element, prefix);
  return prefix;
}
