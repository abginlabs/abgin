// Optional class prefix (BUILD_AND_DISTRIBUTION.md section 5): rewrites class selectors (`.btn` -> `.ab-btn`)
// and configuration attribute selectors (`[data-theme]` -> `[data-ab-theme]`) with a Lightning CSS visitor,
// and declares the prefix in `--ab-prefix` so `@abgin/core` reads the same value. Custom properties keep `--ab-`.

import { transform, type Selector, type SelectorComponent } from "lightningcss";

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

function rewriteComponent(component: SelectorComponent, prefix: string): SelectorComponent {
  if (component.type === "class") {
    return component.name.startsWith(prefix) ? component : { ...component, name: `${prefix}${component.name}` };
  }
  if (component.type === "attribute" && CONFIG_ATTRIBUTES.includes(component.name)) {
    return { ...component, name: component.name.replace(/^data-/, `data-${prefix}`) };
  }
  if (component.type === "pseudo-class") {
    // :host() takes one selector; :is(), :where(), :not(), and :has() take selector lists.
    if (component.kind === "host") {
      return component.selectors
        ? { ...component, selectors: rewriteSelector(component.selectors, prefix) }
        : component;
    }
    if ("selectors" in component) {
      return { ...component, selectors: component.selectors.map((s) => rewriteSelector(s, prefix)) };
    }
    // :nth-child(1 of .x)
    if ((component.kind === "nth-child" || component.kind === "nth-last-child") && component.of) {
      return { ...component, of: component.of.map((s) => rewriteSelector(s, prefix)) };
    }
  }
  return component;
}

function rewriteSelector(selector: Selector, prefix: string): Selector {
  return selector.map((c) => rewriteComponent(c, prefix));
}

/** Returns `css` with the prefix applied; the input must be unprefixed Abgin CSS. */
export function prefixCss(css: string, prefix: string, filename = "abgin.css"): string {
  if (!PREFIX.test(prefix)) throw new TypeError(`Invalid prefix "${prefix}"`);
  // Lightning CSS shortens a leading layer statement followed by layer blocks; keep it out of the transform.
  const statement = /^@layer [^;{]+;\s*/.exec(css)?.[0] ?? "";
  const { code } = transform({
    filename,
    code: Buffer.from(css.slice(statement.length)),
    visitor: {
      Selector(selector) {
        return rewriteSelector(selector, prefix);
      },
    },
  });
  const out = statement + code.toString().replace(/--ab-prefix:\s*""/g, `--ab-prefix: "${prefix}"`);
  if (!out.includes(`--ab-prefix: "${prefix}"`) && css.includes("--ab-prefix"))
    throw new Error("--ab-prefix declaration not found");
  return out;
}
