// Optional class prefix (BUILD_AND_DISTRIBUTION.md section 5): rewrites class selectors (`.btn` -> `.ab-btn`)
// and configuration attribute selectors (`[data-theme]` -> `[data-ab-theme]`) with a Lightning CSS visitor,
// and declares the prefix in `--ab-prefix` so `@abgin/core` reads the same value. Custom properties keep `--ab-`.
// Lightning CSS comes from the caller: @abgin/css has no dependencies, and Vite brings its own.

/** One part of a selector as Lightning CSS gives it, with what is needed here. */
interface Part {
  readonly type: string;
  readonly kind?: string;
  readonly name?: string;
  /** One selector in `:host()`, a list of them in `:is()` and the like. */
  readonly selectors?: readonly (Part & readonly Part[])[] | null;
  readonly of?: readonly Selector[] | null;
}
type Selector = readonly Part[];

/** `transform` of Lightning CSS. */
export type Transform = (options: {
  readonly filename: string;
  readonly code: Uint8Array;
  readonly visitor: { readonly Selector: (selector: unknown) => never };
}) => { readonly code: Uint8Array };

export const CONFIG_ATTRIBUTES: readonly string[] = [
  "data-theme",
  "data-style",
  "data-shape",
  "data-density",
  "data-quality",
  "data-material",
  "data-transparency",
  "data-motion",
  "data-taste",
  "data-taste-template",
  "data-taste-effect",
  "data-placement",
  "data-surface",
  "data-backdrop-source",
  "data-glass-drag",
  "data-glass-group",
  "data-glass-id",
  "data-glass-merge",
  "data-glass-morph",
  "data-glass-motion",
  "data-glass-shape",
  "data-window-bar",
  "data-window-bar-auto",
  "data-menubar-moving",
];

const PREFIX = /^[a-z][a-z0-9]*-$/;

function rewritePart(part: Part, prefix: string): Part {
  const { type, kind, name = "", selectors, of } = part;
  if (type === "class") return name.startsWith(prefix) ? part : { ...part, name: `${prefix}${name}` };
  if (type === "attribute" && CONFIG_ATTRIBUTES.includes(name))
    return { ...part, name: name.replace(/^data-/, `data-${prefix}`) };
  if (type !== "pseudo-class") return part;
  // :host() takes one selector; :is(), :where(), :not(), and :has() take selector lists.
  if (selectors)
    return {
      ...part,
      selectors: (kind === "host"
        ? rewriteSelector(selectors, prefix)
        : selectors.map((one) => rewriteSelector(one, prefix))) as NonNullable<Part["selectors"]>,
    };
  // :nth-child(1 of .x)
  return of ? { ...part, of: of.map((one) => rewriteSelector(one, prefix)) } : part;
}

function rewriteSelector(selector: Selector, prefix: string): Selector {
  return selector.map((part) => rewritePart(part, prefix));
}

/** Returns `css` with the prefix applied; the input must be unprefixed Abgin CSS. */
export function prefixCss(css: string, prefix: string, transform: Transform, filename = "abgin.css"): string {
  if (!PREFIX.test(prefix)) throw new TypeError(`Invalid prefix "${prefix}"`);
  // Lightning CSS shortens a leading layer statement followed by layer blocks; keep it out of the transform.
  const statement = /^@layer [^;{]+;\s*/.exec(css)?.[0] ?? "";
  const { code } = transform({
    filename,
    code: Buffer.from(css.slice(statement.length)),
    visitor: {
      Selector: (selector) => rewriteSelector(selector as Selector, prefix) as never,
    },
  });
  const out =
    statement +
    Buffer.from(code)
      .toString()
      .replace(/--ab-prefix:\s*""/g, `--ab-prefix: "${prefix}"`);
  if (!out.includes(`--ab-prefix: "${prefix}"`) && css.includes("--ab-prefix"))
    throw new Error("--ab-prefix declaration not found");
  return out;
}
