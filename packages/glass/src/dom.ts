// Attribute names and small DOM helpers shared by the engine modules. Nothing here runs at import time.

import { assertPrefix, attributeName } from "@abgin/core/config";

/** Marks engine-owned layer elements; mutation records about them are ignored. Never prefixed. */
export const LAYER_ATTRIBUTE = "data-abgin-layer";

/**
 * Set by the engine on a surface whose material it draws itself (a glass group member or a morphing surface,
 * D-76); glass CSS hides the surface's CSS material while it is present. Never prefixed, never observed.
 */
export const SHARED_ATTRIBUTE = "data-abgin-shared";

/**
 * Set by the engine on a surface whose motion it drives (D-79), with what it does: `press`, `drag`, `drag-x`, `drag-y`,
 * `dragging`. Glass CSS uses it to leave the press response and touch dragging to the engine. Never prefixed, never
 * observed.
 */
export const MOTION_ATTRIBUTE = "data-abgin-motion";

/**
 * Set by the engine on a drawn surface that could scroll and whose content fits (D-96): glass CSS takes the scrollbars away, so
 * that the layer is no scrollable overflow of its own. Never prefixed, never observed.
 */
export const FITS_ATTRIBUTE = "data-abgin-fits";

/**
 * Elements that draw no child elements, so they cannot host a layer: form controls and replaced elements. They keep the
 * CSS material in every quality (D-90). The loader has its own copy: it must not load this module.
 */
export const HOSTLESS = "input, select, textarea, progress, meter, img, video, canvas, iframe, object, embed";

export interface Names {
  readonly prefix: string;
  readonly style: string;
  readonly quality: string;
  readonly transparency: string;
  readonly material: string;
  readonly motion: string;
  readonly theme: string;
  readonly surface: string;
  readonly source: string;
  /** Geometry attributes (D-76). */
  readonly group: string;
  readonly merge: string;
  readonly morph: string;
  readonly shape: string;
  /** Motion attributes (D-79): the preset, and whether a surface can be dragged. */
  readonly glassMotion: string;
  readonly drag: string;
}

export function names(prefix: string): Names {
  const p = assertPrefix(prefix);
  return {
    prefix: p,
    style: attributeName("style", p),
    quality: attributeName("quality", p),
    transparency: attributeName("transparency", p),
    material: attributeName("material", p),
    motion: attributeName("motion", p),
    theme: attributeName("theme", p),
    surface: `data-${p}surface`,
    source: `data-${p}backdrop-source`,
    group: `data-${p}glass-group`,
    merge: `data-${p}glass-merge`,
    morph: `data-${p}glass-morph`,
    shape: `data-${p}glass-shape`,
    glassMotion: `data-${p}glass-motion`,
    drag: `data-${p}glass-drag`,
  };
}

/** Applies the class prefix to the class selectors of a manifest selector (`.btn` becomes `.ab-btn`). */
export function prefixSelector(selector: string, prefix: string): string {
  return prefix ? selector.replace(/\.(-?[_a-zA-Z][\w-]*)/g, (_, name: string) => `.${prefix}${name}`) : selector;
}

export function isElement(node: unknown): node is Element {
  return typeof node === "object" && node !== null && (node as Node).nodeType === 1;
}

/** The engine's hidden SVG with the filters of the filter path (D-131): engine-owned, but it draws nothing itself. */
export const FILTERS_ATTRIBUTE = "data-abgin-filters";

export function isLayer(node: Node): boolean {
  return isElement(node) && (node.hasAttribute(LAYER_ATTRIBUTE) || node.hasAttribute(FILTERS_ATTRIBUTE));
}

/** The host of a shadow root; null for a document or the root of a detached tree (whose `host` can be a URL part). */
function hostOf(root: Node): Element | null {
  return root.nodeType === 11 && "host" in root ? (root as ShadowRoot).host : null;
}

/** The parent in the flat tree: shadow roots continue at their host. */
export function parentOf(element: Element): Element | null {
  if (element.parentElement) return element.parentElement;
  return hostOf(element.getRootNode());
}

/** `ancestor` contains `node` in the flat tree (shadow-including). */
export function containsFlat(ancestor: Element, node: Element): boolean {
  for (let n: Element | null = node; n; n = hostOf(n.getRootNode())) if (ancestor.contains(n)) return true;
  return false;
}
