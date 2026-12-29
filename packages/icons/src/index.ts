// Icon rendering for any icon set (Icon component, docs/components/icon.md). The framework draws no icons of its own:
// an application registers the set it uses, and every set renders to the same accessible SVG with the `icon` class.
// The functions build strings and touch no DOM, so they run in a browser, in Node, and during server rendering.
//
// Icon data is code: it becomes markup as it is. Register icons from your dependencies or your own files, never from
// user input.

/** SVG attributes. Names may be written as in SVG (`stroke-width`) or as in React (`strokeWidth`). */
export type IconAttributes = Readonly<Record<string, string | number | boolean | null | undefined>>;

/** One element of an icon: tag, attributes, and optional children. Hugeicons and Lucide publish icons as lists of these. */
export type IconNode = readonly [tag: string, attributes: IconAttributes, children?: readonly IconNode[]];

/** An icon as Font Awesome publishes it (`faHouse` from `@fortawesome/free-solid-svg-icons`). */
export interface FontAwesomeDefinition {
  readonly icon: readonly [
    width: number,
    height: number,
    ligatures: readonly unknown[],
    unicode: string,
    path: string | readonly string[],
  ];
}

/** An icon described by its parts: a view box and attributes of the `<svg>`, and its elements or its inner markup. */
export interface IconSource {
  readonly viewBox?: string;
  readonly attributes?: IconAttributes;
  readonly nodes?: readonly IconNode[];
  /** Inner SVG markup, as an icon file has it between `<svg>` and `</svg>`. */
  readonly body?: string;
}

/** Any supported icon: SVG markup, a list of elements, a description, or a Font Awesome definition. */
export type IconData = string | readonly IconNode[] | IconSource | FontAwesomeDefinition;

export type IconSize = "xs" | "sm" | "md" | "lg" | "xl";
export type IconColor = "primary" | "secondary" | "accent" | "neutral" | "info" | "success" | "warning" | "error";

export interface IconOptions {
  /** Accessible name. Without it the icon is decorative and hidden from assistive technology. */
  readonly label?: string;
  /** Further classes, after `icon`. */
  readonly class?: string;
  readonly size?: IconSize;
  readonly color?: IconColor;
  /** Mirror in right-to-left text (arrows, chevrons). */
  readonly flip?: boolean;
  readonly spin?: boolean;
  /** Replaces the stroke width of every element that has one, for outline sets. */
  readonly strokeWidth?: number | string;
  /** Attributes of the `<svg>`; they win over the set's defaults and the icon's own. */
  readonly attributes?: IconAttributes;
}

/** Defaults of an icon set: attributes every `<svg>` of the set needs, and the names it accepts. */
export interface IconSetPreset {
  /** Attributes of the `<svg>` for icons that do not carry their own (`fill="none"` for outline sets). */
  readonly svg?: IconAttributes;
  /** Other spellings to try for a name, in order: `home-01` → `Home01Icon`. */
  readonly names?: (name: string) => readonly string[];
}

export interface IconSetOptions extends IconSetPreset {
  /** The icons by name, as a module namespace (`import * as icons from "..."`), an object, or a lookup function. */
  readonly icons: Readonly<Record<string, unknown>> | ((name: string) => IconData | undefined);
  /** Options every icon of the set gets, such as a stroke width; the options of a call win. */
  readonly defaults?: IconOptions;
}

/** An icon before it is written: the attributes of the `<svg>`, by their names in SVG, and what is in it as markup. */
export interface IconParts {
  readonly attributes: Readonly<Record<string, string>>;
  readonly body: string;
}

export interface IconSet {
  /** Renders a named icon. Throws when the set has no icon of that name, so a typo fails the build. */
  render(name: string, options?: IconOptions): string;
  /** The same icon in parts, for a framework that makes its own elements (`@abgin/icons/react`). */
  parts(name: string, options?: IconOptions): IconParts;
  /** Whether the set has an icon of that name, in any spelling it accepts. */
  has(name: string): boolean;
  /** The icon data of a name, or `undefined`. */
  get(name: string): IconData | undefined;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const DEFAULT_VIEW_BOX = "0 0 24 24";

/** Hugeicons (`@hugeicons/core-free-icons` and the Pro packages): outline icons on a 24 by 24 grid. */
export const hugeicons: IconSetPreset = {
  svg: { viewBox: DEFAULT_VIEW_BOX, fill: "none" },
  names: (name) => [`${pascal(name)}Icon`, pascal(name)],
};

/** Lucide (`lucide`): the elements carry no paint, so the `<svg>` sets it. */
export const lucide: IconSetPreset = {
  svg: {
    viewBox: DEFAULT_VIEW_BOX,
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 2,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  },
  names: (name) => [pascal(name), `${pascal(name)}Icon`],
};

/** Font Awesome SVG packages (`@fortawesome/free-solid-svg-icons` and others): `house` → `faHouse`. */
export const fontAwesome: IconSetPreset = {
  names: (name) => [`fa${pascal(name)}`],
};

/** Renders one icon as an `<svg class="icon">` string. */
export function renderIcon(data: IconData, options: IconOptions = {}, preset: IconSetPreset = {}): string {
  const { attributes, body } = partsOf(data, options, preset);
  return `<svg${attributeText(attributes)}>${body}</svg>`;
}

function partsOf(data: IconData, options: IconOptions, preset: IconSetPreset): IconParts {
  const source = toSource(data);
  const attributes: Record<string, string> = {
    xmlns: SVG_NS,
    viewBox: source.viewBox ?? DEFAULT_VIEW_BOX,
    ...normalize(preset.svg),
    ...normalize(source.attributes),
    ...normalize(options.attributes),
  };
  // A drawing's own size would fight the icon class, which sizes it with the text.
  delete attributes["width"];
  delete attributes["height"];
  if (options.attributes?.["width"] !== undefined) attributes["width"] = String(options.attributes["width"]);
  if (options.attributes?.["height"] !== undefined) attributes["height"] = String(options.attributes["height"]);
  attributes["class"] = classes(options, attributes["class"]);
  if (options.label) {
    attributes["role"] = "img";
    attributes["aria-label"] = options.label;
    delete attributes["aria-hidden"];
  } else {
    attributes["aria-hidden"] = "true";
  }
  attributes["focusable"] = "false";
  const stroke = options.strokeWidth === undefined ? undefined : String(options.strokeWidth);
  if (stroke !== undefined && "stroke-width" in attributes) attributes["stroke-width"] = stroke;
  const body = source.nodes ? source.nodes.map((node) => element(node, stroke)).join("") : (source.body ?? "");
  return { attributes, body };
}

/** Makes a set from an icon package or your own icons; `render("home-01")` then finds `Home01Icon` with the Hugeicons preset. */
export function createIconSet(options: IconSetOptions): IconSet {
  const { icons, defaults = {}, svg, names } = options;
  const preset: IconSetPreset = { ...(svg ? { svg } : {}), ...(names ? { names } : {}) };
  const lookup = (key: string): IconData | undefined => {
    const value = typeof icons === "function" ? icons(key) : Object.hasOwn(icons, key) ? icons[key] : undefined;
    return isIconData(value) ? value : undefined;
  };
  const get = (name: string): IconData | undefined => {
    for (const key of [name, ...(names?.(name) ?? [])]) {
      const found = lookup(key);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  const make =
    <T>(write: (data: IconData, options: IconOptions, preset: IconSetPreset) => T) =>
    (name: string, own: IconOptions = {}): T => {
      const data = get(name);
      if (data === undefined) throw new Error(`Abgin icons: the set has no icon named "${name}".`);
      return write(data, { ...defaults, ...own, attributes: { ...defaults.attributes, ...own.attributes } }, preset);
    };
  return { get, has: (name) => get(name) !== undefined, render: make(renderIcon), parts: make(partsOf) };
}

/** Whether a value has the shape of icon data. */
export function isIconData(value: unknown): value is IconData {
  if (typeof value === "string") return /<svg[\s>]/i.test(value);
  if (Array.isArray(value)) return value.every(isNode);
  if (typeof value !== "object" || value === null) return false;
  if ("icon" in value) {
    const { icon } = value;
    return Array.isArray(icon) && typeof icon[0] === "number" && typeof icon[1] === "number";
  }
  return "nodes" in value || "body" in value;
}

function isNode(value: unknown): value is IconNode {
  return (
    Array.isArray(value) &&
    typeof value[0] === "string" &&
    typeof value[1] === "object" &&
    value[1] !== null &&
    (value[2] === undefined || (Array.isArray(value[2]) && value[2].every(isNode)))
  );
}

interface Source {
  viewBox?: string;
  attributes?: IconAttributes;
  nodes?: readonly IconNode[];
  body?: string;
}

function toSource(data: IconData): Source {
  if (typeof data === "string") return fromMarkup(data);
  if (Array.isArray(data)) return { nodes: data as readonly IconNode[] };
  if ("icon" in data) {
    const [width, height, , , path] = data.icon;
    const paths = typeof path === "string" ? [path] : path;
    return {
      viewBox: `0 0 ${String(width)} ${String(height)}`,
      // Duotone icons have two paths; the first is the secondary layer.
      nodes: paths.map((d, index): IconNode => ["path", paths.length > 1 && index === 0 ? { d, opacity: 0.4 } : { d }]),
    };
  }
  return data as IconSource;
}

const OPEN_TAG = /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg(\s[^>]*)?>([\s\S]*)<\/svg>\s*$/i;
const ATTRIBUTE = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

function fromMarkup(markup: string): Source {
  const match = OPEN_TAG.exec(markup);
  if (!match) throw new Error("Abgin icons: icon markup must be one <svg> element.");
  const attributes: Record<string, string> = {};
  for (const [, name = "", double, single, bare] of (match[1] ?? "").matchAll(ATTRIBUTE))
    attributes[name] = decode(double ?? single ?? bare ?? "");
  const { viewBox, ...rest } = attributes;
  return { ...(viewBox ? { viewBox } : {}), attributes: rest, body: match[2] ?? "" };
}

function element([tag, attributes, children = []]: IconNode, stroke: string | undefined): string {
  if (!/^[A-Za-z][\w:-]*$/.test(tag)) throw new Error(`Abgin icons: invalid element name "${tag}".`);
  const own = normalize(attributes);
  if (stroke !== undefined && "stroke-width" in own) own["stroke-width"] = stroke;
  const inner = children.map((child) => element(child, stroke)).join("");
  return `<${tag}${attributeText(own)}>${inner}</${tag}>`;
}

function classes(options: IconOptions, own: string | undefined): string {
  return [
    "icon",
    options.size ? `icon-${options.size}` : "",
    options.color ? `icon-${options.color}` : "",
    options.flip ? "icon-flip" : "",
    options.spin ? "icon-spin" : "",
    own ?? "",
    options.class ?? "",
  ]
    .filter(Boolean)
    .join(" ")
    .split(/\s+/)
    .filter((name, index, all) => all.indexOf(name) === index)
    .join(" ");
}

/** SVG attributes whose names are camel case in SVG itself. */
const CAMEL = new Set([
  "viewBox",
  "preserveAspectRatio",
  "gradientUnits",
  "gradientTransform",
  "patternUnits",
  "patternContentUnits",
  "patternTransform",
  "clipPathUnits",
  "maskUnits",
  "maskContentUnits",
  "markerUnits",
  "markerWidth",
  "markerHeight",
  "refX",
  "refY",
  "spreadMethod",
  "stdDeviation",
  "pathLength",
  "textLength",
  "lengthAdjust",
  "startOffset",
  "filterUnits",
  "primitiveUnits",
]);

function normalize(attributes: IconAttributes | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(attributes ?? {})) {
    // React list keys and missing values are not attributes.
    if (name === "key" || value === undefined || value === null || value === false) continue;
    const svgName =
      name === "className"
        ? "class"
        : name === "xlinkHref"
          ? "href"
          : CAMEL.has(name) || name.startsWith("aria") || name.startsWith("data")
            ? name.replace(/^(aria|data)([A-Z])/, (_, prefix: string, letter: string) => `${prefix}-${letter}`)
            : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    if (!/^[A-Za-z_][\w:.-]*$/.test(svgName) || /^on/i.test(svgName))
      throw new Error(`Abgin icons: attribute "${name}" is not allowed.`);
    out[svgName] = value === true ? "" : String(value);
  }
  return out;
}

function attributeText(attributes: Readonly<Record<string, string>>): string {
  return Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${escape(value)}"`)
    .join("");
}

const escape = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const decode = (value: string): string =>
  value
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

/** `home-01`, `home_01`, or `home 01` → `Home01`. */
function pascal(name: string): string {
  return name
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => (part[0] ?? "").toUpperCase() + part.slice(1))
    .join("");
}
