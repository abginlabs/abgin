// Engine-owned rendering layers (D-51, BUILD_AND_DISTRIBUTION.md section 8.7). A layer is a canvas inserted as
// the surface's first child, so it stacks correctly with the top layer and moves with the surface on the
// compositor. It is hidden from assistive technology and from hit testing. The surface gets `position: relative`
// (only if it was static) and `isolation: isolate` while a layer exists; both inline values are restored on
// removal. A framework or morphing library may remove the layer; the engine puts it back once per pass.
//
// A glass group's shared layer (D-76) is a canvas inserted as the first child of the group element. The group
// element gets only `isolation: isolate` (its stacking context keeps the layer behind the members); its
// `position` is left alone, so absolutely positioned members keep their containing block, and the layer is placed
// relative to its own containing block, which is measured (`placeLayerAt`).

import { LAYER_ATTRIBUTE } from "./dom.ts";
import type { ElementScale, Rect } from "./geometry.ts";
import type { Shape } from "./shape.ts";

export interface Layer {
  readonly surface: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  pixelWidth: number;
  pixelHeight: number;
  /** Inline values found on the surface before the engine changed them (`null`: not changed). */
  savedPosition: string | null;
  savedIsolation: string | null;
  /** Whether the surface had a `style` attribute before the engine first changed it. */
  hadStyle: boolean;
  /** Hidden because its geometry is stale; shown again when it is redrawn (`resumeLayer`). */
  suspended: boolean;
  /** A glass group's shared layer: no `position` claim, no corner clip. */
  readonly group: boolean;
  /** Where the canvas was placed last (own CSS px of its parent), so unchanged styles are not written again. */
  placed: readonly [left: number, top: number, width: number, height: number, clip: boolean] | null;
  /** Throws the surface's shadow while the drawn shape is not its box (`castShadow`). */
  cast: HTMLElement | null;
  /** The engine wrote inline styles to the surface since the controller last asked. */
  wrote: boolean;
}

/** `position`: the computed position of the surface at its last measurement. */
function claimSurface(layer: Layer, position: string): void {
  const { style } = layer.surface;
  if (!layer.group && layer.savedPosition === null && position === "static") {
    layer.savedPosition = style.position;
    style.position = "relative";
    layer.wrote = true;
  }
  if (layer.savedIsolation === null) {
    layer.savedIsolation = style.isolation;
    style.isolation = "isolate";
    layer.wrote = true;
  }
}

export function createLayer(surface: HTMLElement, position: string, group = false): Layer {
  const canvas = surface.ownerDocument.createElement("canvas");
  canvas.setAttribute(LAYER_ATTRIBUTE, "");
  canvas.setAttribute("aria-hidden", "true");
  const { style } = canvas;
  style.position = "absolute";
  style.zIndex = "-1";
  style.pointerEvents = "none";
  // A surface layer is clipped like its surface (corner shape included where supported); a group layer is not.
  style.borderRadius = group ? "0" : "inherit";
  if (!group) style.setProperty("corner-shape", "inherit");
  style.display = "block";
  style.margin = "0";
  style.padding = "0";
  style.border = "0";
  const layer: Layer = {
    surface,
    canvas,
    pixelWidth: 0,
    pixelHeight: 0,
    savedPosition: null,
    savedIsolation: null,
    hadStyle: surface.hasAttribute("style"),
    suspended: false,
    group,
    placed: null,
    cast: null,
    wrote: false,
  };
  claimSurface(layer, position);
  surface.prepend(canvas);
  return layer;
}

/**
 * Hides a layer whose pixels were drawn for geometry that is no longer current, so the CSS material shows until the
 * layer is redrawn. Cheaper than removing it: the canvas and the backend's resources for it are kept.
 */
export function suspendLayer(layer: Layer): void {
  if (layer.suspended) return;
  layer.suspended = true;
  castShadow(layer, null);
  layer.canvas.style.visibility = "hidden";
}

/** Shows a suspended layer again; called only after it was redrawn with current geometry. */
export function resumeLayer(layer: Layer): void {
  if (!layer.suspended) return;
  layer.suspended = false;
  layer.canvas.style.visibility = "";
}

/**
 * The shadow of a pressed or stretched surface. Its own is hidden with its CSS material, and would stand around the
 * smaller shape; this box is as large as the shape and has the same shadow, so the shadow goes along (D-144).
 * `origin`: the border box's corner in own CSS px of the padding box. `null`: the surface shows its own again.
 */
export function castShadow(
  layer: Layer,
  shape: Shape | null,
  shadow = "",
  scale: { x: number; y: number } = { x: 1, y: 1 },
  left = 0,
  top = 0,
): void {
  if (!shape || !shadow) {
    layer.cast?.remove();
    layer.cast = null;
    return;
  }
  if (!layer.cast) {
    layer.cast = layer.canvas.cloneNode() as HTMLElement;
    layer.canvas.after(layer.cast);
  }
  const { cx, cy, hw, hh, radii } = shape;
  const { style } = layer.cast;
  style.left = `${(cx - hw) / scale.x - left}px`;
  style.top = `${(cy - hh) / scale.y - top}px`;
  style.width = `${(2 * hw) / scale.x}px`;
  style.height = `${(2 * hh) / scale.y}px`;
  style.borderRadius = radii.map((r) => `${r / scale.x}px`).join(" ");
  style.boxShadow = shadow;
}

/** Lets a layer appear over the CSS material that was shown until now. */
export function fadeIn(layer: Layer): void {
  layer.canvas.animate({ opacity: [0, 1] }, { duration: 240, easing: "ease-out" });
}

/** Writes the canvas position and size that changed. */
function place(layer: Layer, left: number, top: number, width: number, height: number, clip: boolean): void {
  const { style } = layer.canvas;
  const p = layer.placed;
  if (left !== p?.[0]) style.left = `${left}px`;
  if (top !== p?.[1]) style.top = `${top}px`;
  if (width !== p?.[2]) style.width = `${width}px`;
  if (height !== p?.[3]) style.height = `${height}px`;
  if (clip !== p?.[4]) style.borderRadius = clip ? "inherit" : "0";
  layer.placed = [left, top, width, height, clip];
}

/**
 * Sizes the layer to the surface's border box, extended by `pad` viewport px on every side (a deformed shape may leave
 * the box). Three kinds of pixels meet here (D-78): `rect` is in viewport CSS px, as the DOM reports it; the canvas is a
 * child of the surface, so its styles are in the surface's own CSS px and `scale` (viewport px per own px) applies to
 * it again; the bitmap is in device px. `borderLeft` and `borderTop` (own px) offset it from the padding box, the
 * containing block of an absolutely positioned child. Returns whether the bitmap was resized.
 */
export function placeLayer(
  layer: Layer,
  rect: Rect,
  scale: ElementScale,
  borderLeft: number,
  borderTop: number,
  dpr: number,
  pad = 0,
): boolean {
  place(
    layer,
    -borderLeft - pad / scale.x,
    -borderTop - pad / scale.y,
    (rect.width + 2 * pad) / scale.x,
    (rect.height + 2 * pad) / scale.y,
    // The corner clip belongs to the border box; an extended layer is shaped by its own pixels only.
    pad <= 0,
  );
  const width = Math.max(1, Math.round((rect.width + 2 * pad) * dpr));
  const height = Math.max(1, Math.round((rect.height + 2 * pad) * dpr));
  if (width === layer.pixelWidth && height === layer.pixelHeight) return false;
  layer.canvas.width = layer.pixelWidth = width;
  layer.canvas.height = layer.pixelHeight = height;
  return true;
}

/**
 * Places a group layer over `rect` (viewport CSS px). Its containing block is found by placing the canvas at its
 * origin and measuring it, so the group element's `position` never has to change. `scale` is the group element's, as in
 * `placeLayer`. Returns whether the bitmap was resized.
 */
export function placeLayerAt(layer: Layer, rect: Rect, scale: ElementScale, dpr: number): boolean {
  const { style } = layer.canvas;
  style.left = "0px";
  style.top = "0px";
  const origin = layer.canvas.getBoundingClientRect();
  style.left = `${(rect.x - origin.left) / scale.x}px`;
  style.top = `${(rect.y - origin.top) / scale.y}px`;
  style.width = `${rect.width / scale.x}px`;
  style.height = `${rect.height / scale.y}px`;
  const width = Math.max(1, Math.round(rect.width * dpr));
  const height = Math.max(1, Math.round(rect.height * dpr));
  if (width === layer.pixelWidth && height === layer.pixelHeight) return false;
  layer.canvas.width = layer.pixelWidth = width;
  layer.canvas.height = layer.pixelHeight = height;
  return true;
}

/** Puts a removed layer back and re-applies the surface styles; returns true if it had been removed. */
export function ensureAttached(layer: Layer, position: string): boolean {
  const removed = layer.canvas.parentNode !== layer.surface;
  if (removed) {
    layer.surface.prepend(layer.canvas);
    layer.placed = null;
  }
  let current = position;
  // A morph may also have reset the surface's inline style, since it was measured.
  if (layer.savedIsolation !== null && layer.surface.style.isolation !== "isolate") {
    layer.savedIsolation = null;
    layer.savedPosition = null;
    layer.hadStyle = layer.surface.hasAttribute("style");
    if (!layer.group) current = getComputedStyle(layer.surface).position;
  }
  claimSurface(layer, current);
  return removed;
}

export function removeLayer(layer: Layer): void {
  castShadow(layer, null);
  layer.canvas.remove();
  layer.canvas.width = 0;
  layer.canvas.height = 0;
  const { style } = layer.surface;
  if (layer.savedPosition !== null) style.position = layer.savedPosition;
  if (layer.savedIsolation !== null) style.isolation = layer.savedIsolation;
  layer.savedPosition = null;
  layer.savedIsolation = null;
  // Leave the markup as it was: no empty style attribute where there was none. Reading the attribute first
  // flushes the browser's pending CSSOM-to-attribute sync; otherwise Chromium can write `style=""` back later.
  if (!layer.hadStyle && style.length === 0) {
    layer.surface.getAttribute("style");
    layer.surface.removeAttribute("style");
  }
}
