// Surface manifest and the nested-surface block (COMPONENT_STANDARD.md section 4, D-17, D-55). The block is
// generated from the manifest so its selectors always match the shipped components. Its structure is the one
// Phase 01 (E11) verified in Chrome, Edge, and Firefox.

/** `text`: letters the Optical engine draws in their own shape (D-112); they get none of the box rules below. */
export type SurfaceRole = "bar" | "control" | "overlay" | "container" | "text";

export interface SurfaceEntry {
  readonly selector: string;
  readonly role: SurfaceRole;
  /** `false`: a native control without child elements. Its material is CSS in every quality; it hosts no layer (D-90). */
  readonly layer?: boolean;
  /** `false`: the engine bends its rim in pure glass (D-131), but a style doesn't draw it by its role. */
  readonly look?: boolean;
}

export interface ComponentMeta {
  readonly name: string;
  readonly surfaces: readonly SurfaceEntry[];
}

const ROLES = new Set<string>(["bar", "control", "overlay", "container", "text"]);
const CLASS_SELECTOR = /^\.[a-z][a-z0-9-]*$/;

export function validateComponent(meta: ComponentMeta, file: string): void {
  if (!/^[a-z][a-z0-9-]*$/.test(meta.name)) throw new Error(`${file}: invalid component name "${meta.name}"`);
  for (const s of meta.surfaces) {
    if (!ROLES.has(s.role)) throw new Error(`${file}: unknown surface role "${s.role}"`);
    if (!CLASS_SELECTOR.test(s.selector))
      throw new Error(`${file}: surface selector must be one class, got "${s.selector}"`);
  }
}

/**
 * Whether a surface has the glass material of a box: every role except `container` (the content layer is opaque) and
 * `text` (letters have their own material), and only hosts of layers.
 */
export function hostsMaterial(s: SurfaceEntry): boolean {
  return s.role !== "container" && s.role !== "text" && s.layer !== false;
}

/** Surfaces the engine draws on as boxes, which get the glass token, shape, and nesting rules. */
export function materialSurfaces(components: readonly ComponentMeta[]): SurfaceEntry[] {
  return manifest(components).surfaces.filter(hostsMaterial);
}

export function manifest(components: readonly ComponentMeta[]): { version: 1; surfaces: SurfaceEntry[] } {
  const surfaces = components.flatMap((c) => c.surfaces).sort((a, b) => a.selector.localeCompare(b.selector));
  return { version: 1, surfaces };
}

/** `:where(:is(<classes>):not([data-surface]), <roles>)`, without an empty `:is()` when no class has a role. */
function roleSelector(entries: readonly SurfaceEntry[], roles: readonly SurfaceRole[]): string {
  const classes = entries.filter((e) => roles.includes(e.role)).map((e) => e.selector);
  const attributes = roles.map((r) => `[data-surface="${r}"]`);
  const parts = classes.length ? [`:is(${classes.join(", ")}):not([data-surface])`, ...attributes] : attributes;
  return `:where(${parts.join(", ")})`;
}

/**
 * The nested-surface rules of COMPONENT_STANDARD.md section 4 for the given manifest. Without `boundaries`, only the
 * rules of these surfaces, for an opt-in component whose stylesheet is added to a glass base that has the rest.
 */
export function nestedSurfaceCss(entries: readonly SurfaceEntry[], boundaries = true): string {
  const surfaces = roleSelector(entries, ["bar", "control", "overlay"]);
  const overlays = entries.some((e) => e.role === "overlay") ? roleSelector(entries, ["overlay"]) : null;
  const top = overlays
    ? `
  /* Overlays in the top layer start a new glass layer (emitted after the rule above: equal specificity). */
  ${overlays}:where(:popover-open, :modal),
  :where(:popover-open, :modal) > ${overlays} { --ab-private-in-glass: initial; }`
    : "";
  if (!boundaries)
    return `@layer abgin.design {
  ${surfaces} > * { --ab-private-in-glass: var(--ab-private-parent-glass); }
  [data-style]:not([data-style="glass"]) { --ab-private-in-glass: initial; }${top}
}
`;
  return `/* Nested surfaces (no glass on glass), generated from the surface manifest. */
@layer abgin.design {
  /* Design of the parent element, set on the children of every design boundary. */
  :root { --ab-private-parent-glass: initial; --ab-private-in-glass: initial; }
  [data-style="glass"] > * { --ab-private-parent-glass: ; }
  [data-style]:not([data-style="glass"]) > * { --ab-private-parent-glass: initial; }
  /* Children of a glass surface (every role except container) are inside glass. */
  ${surfaces} > * { --ab-private-in-glass: var(--ab-private-parent-glass); }
  /* Any other design restores rendering without glass for its subtree. */
  [data-style]:not([data-style="glass"]) { --ab-private-in-glass: initial; }${
    top ||
    `
  /* Overlays in the top layer start a new glass layer (emitted after the rule above: equal specificity). */
  ${roleSelector(entries, ["overlay"])}:where(:popover-open, :modal),
  :where(:popover-open, :modal) > ${roleSelector(entries, ["overlay"])} { --ab-private-in-glass: initial; }`
  }
}
`;
}
