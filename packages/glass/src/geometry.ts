// Scene geometry (RENDERING_STRATEGY.md sections 4 and 9). Everything is in physical viewport CSS pixels as the
// DOM reports them, so RTL and LTR need no separate code: a mirrored layout produces mirrored rectangles.
// The pure functions are unit-tested in Node; the DOM readers run only when the engine measures.

import { parentOf } from "./dom.ts";
import type { ScrollRelation, SourceRegion } from "./types.ts";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const EMPTY_RECT: Rect = Object.freeze({ x: 0, y: 0, width: 0, height: 0 });

export function toRect(r: { left: number; top: number; width: number; height: number }): Rect {
  return { x: r.left, y: r.top, width: r.width, height: r.height };
}

export function intersect(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : EMPTY_RECT;
}

/** `inner` lies inside `outer`, allowing sub-pixel rounding. */
export function containsRect(outer: Rect, inner: Rect, tolerance = 0.5): boolean {
  return (
    inner.x >= outer.x - tolerance &&
    inner.y >= outer.y - tolerance &&
    inner.x + inner.width <= outer.x + outer.width + tolerance &&
    inner.y + inner.height <= outer.y + outer.height + tolerance
  );
}

/** One `object-position` offset: `percent`% of the free space plus `px` pixels. */
export interface PositionOffset {
  readonly percent: number;
  readonly px: number;
}

export interface ObjectPosition {
  readonly x: PositionOffset;
  readonly y: PositionOffset;
}

const NUMBER = String.raw`[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?`;
const TERM = new RegExp(`^(${NUMBER})(%|px)$`, "i");
const HORIZONTAL: Readonly<Record<string, number>> = { left: 0, center: 50, right: 100 };
const VERTICAL: Readonly<Record<string, number>> = { top: 0, center: 50, bottom: 100 };

/** Splits at whitespace outside parentheses; null when parentheses do not balance. */
function components(value: string): string[] | null {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of value.trim()) {
    if (ch === "(") depth++;
    else if (ch === ")" && --depth < 0) return null;
    if (depth === 0 && /\s/.test(ch)) {
      if (current) parts.push(current);
      current = "";
    } else current += ch;
  }
  if (depth !== 0) return null;
  if (current) parts.push(current);
  return parts;
}

/** A length-percentage: `N%`, `Npx`, `0`, or `calc()` of a sum of such terms. Anything else is null. */
function offset(token: string): PositionOffset | null {
  const calc = /^calc\((.*)\)$/i.exec(token);
  // Inside calc(), CSS requires whitespace around + and -, so terms and operators alternate.
  const parts = calc ? (calc[1] ?? "").trim().split(/\s+/) : [token];
  if (parts.length % 2 === 0) return null;
  let percent = 0;
  let px = 0;
  for (let i = 0; i < parts.length; i += 2) {
    const sign = i === 0 || parts[i - 1] === "+" ? 1 : parts[i - 1] === "-" ? -1 : 0;
    const term = parts[i] === "0" ? ["0", "0", "px"] : TERM.exec(parts[i] ?? "");
    if (!sign || !term) return null;
    const n = sign * Number.parseFloat(term[1] ?? "");
    if (term[2] === "%") percent += n;
    else px += n;
  }
  // `+ 0` turns -0 into 0.
  return Number.isFinite(percent) && Number.isFinite(px) ? { percent: percent + 0, px: px + 0 } : null;
}

/**
 * Parses a computed `object-position`. Browsers serialize it as two offsets, horizontal then vertical, with
 * keywords and the four-value syntax resolved: `right 10px top 5px` becomes `calc(100% - 10px) 5px`. Accepted
 * offsets are percentages, pixels, and `calc()` sums of them; one- and two-keyword forms are accepted too.
 * Returns null for anything else (for example `min()` inside `calc()`), so callers can fall back instead of
 * producing wrong or non-finite geometry. The value is physical: `left` and `right` do not depend on direction.
 */
export function parseObjectPosition(value: string): ObjectPosition | null {
  const parts = components(value.toLowerCase());
  if (!parts || parts.length < 1 || parts.length > 2) return null;
  const [first = "", second = "center"] = parts;
  // Keyword pairs may come in either order ("top right"); a vertical keyword first means swapped axes.
  const swapped = (first in VERTICAL && !(first in HORIZONTAL)) || (second in HORIZONTAL && !(second in VERTICAL));
  const [xs, ys] = swapped ? [second, first] : [first, second];
  const keyword = (token: string, table: Readonly<Record<string, number>>): PositionOffset | null =>
    token in table ? { percent: table[token] ?? 50, px: 0 } : null;
  if (swapped && (!(xs in HORIZONTAL) || !(ys in VERTICAL))) return null;
  const x = xs in HORIZONTAL ? keyword(xs, HORIZONTAL) : xs in VERTICAL ? null : offset(xs);
  const y = ys in VERTICAL ? keyword(ys, VERTICAL) : ys in HORIZONTAL ? null : offset(ys);
  return x && y ? { x, y } : null;
}

const finite = (...values: number[]): boolean => values.every((v) => Number.isFinite(v));

/** True when every coordinate is finite and the size is positive. */
export function isUsableRect(r: Rect): boolean {
  return finite(r.x, r.y, r.width, r.height) && r.width > 0 && r.height > 0;
}

/**
 * Where the media's intrinsic image is drawn, given the content box, the intrinsic size, and computed
 * `object-fit` and `object-position`. Null when the inputs are not finite and positive or the position is not
 * supported (see `parseObjectPosition`): callers keep the CSS material then.
 */
export function objectFitRect(
  content: Rect,
  naturalWidth: number,
  naturalHeight: number,
  fit: string,
  objectPosition = "50% 50%",
): Rect | null {
  if (!isUsableRect(content) || !finite(naturalWidth, naturalHeight) || naturalWidth <= 0 || naturalHeight <= 0)
    return null;
  const position = parseObjectPosition(objectPosition);
  if (!position) return null;
  let width = content.width;
  let height = content.height;
  const ratio = naturalWidth / naturalHeight;
  const boxRatio = content.width / content.height;
  if (fit === "contain" || fit === "cover") {
    const wide = fit === "contain" ? ratio > boxRatio : ratio < boxRatio;
    if (wide) height = content.width / ratio;
    else width = content.height * ratio;
  } else if (fit === "none" || fit === "scale-down") {
    width = naturalWidth;
    height = naturalHeight;
    if (fit === "scale-down" && (naturalWidth > content.width || naturalHeight > content.height)) {
      if (ratio > boxRatio) {
        width = content.width;
        height = content.width / ratio;
      } else {
        height = content.height;
        width = content.height * ratio;
      }
    }
  }
  const at = (o: PositionOffset, free: number): number => (free * o.percent) / 100 + o.px;
  const drawn = {
    x: content.x + at(position.x, content.width - width),
    y: content.y + at(position.y, content.height - height),
    width,
    height,
  };
  return isUsableRect(drawn) ? drawn : null;
}

/**
 * The part of the source's intrinsic image behind `surface`, in source pixels. Null unless every value is finite
 * and the size is positive, so a backend never receives NaN or Infinity.
 */
export function regionInSource(
  surface: Rect,
  drawn: Rect,
  naturalWidth: number,
  naturalHeight: number,
): SourceRegion | null {
  if (!isUsableRect(surface) || !isUsableRect(drawn)) return null;
  const sx = naturalWidth / drawn.width;
  const sy = naturalHeight / drawn.height;
  const region = {
    x: (surface.x - drawn.x) * sx,
    y: (surface.y - drawn.y) * sy,
    width: surface.width * sx,
    height: surface.height * sy,
  };
  return isUsableRect(region) ? region : null;
}

/** A 2D affine matrix (CSS `matrix(a, b, c, d, e, f)`) is a scale plus a translation. */
export function isAxisAligned(m: { is2D: boolean; b: number; c: number; a: number; d: number }): boolean {
  return m.is2D && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && m.a > 0 && m.d > 0;
}

/** How an element moves when the page or a container scrolls. */
export type Anchor =
  | { readonly kind: "root" }
  | { readonly kind: "fixed" }
  | { readonly kind: "sticky" }
  | { readonly kind: "container"; readonly container: Element };

/** D-54: GPU layers only where surface and source cannot move relative to each other. */
export function scrollRelation(surface: Anchor, source: Anchor): ScrollRelation {
  if (surface.kind === "sticky" || source.kind === "sticky") return "independent";
  if (surface.kind === "container" && source.kind === "container")
    return surface.container === source.container ? "together" : "independent";
  return surface.kind === source.kind ? "together" : "independent";
}

// DOM readers (engine only).

export const SCROLLING: RegExp = /^(auto|scroll|hidden|overlay)$/;

const ROOT_ANCHOR: Anchor = Object.freeze({ kind: "root" });
const FIXED_ANCHOR: Anchor = Object.freeze({ kind: "fixed" });
const STICKY_ANCHOR: Anchor = Object.freeze({ kind: "sticky" });

/** The nearest thing that moves the element when something scrolls. `memo` caches the ancestors' part for one pass. */
export function anchorOf(element: Element, memo: Map<Element, Anchor>): Anchor {
  const { position } = getComputedStyle(element);
  if (position === "fixed") return FIXED_ANCHOR;
  if (position === "sticky") return STICKY_ANCHOR;
  return insideAnchor(parentOf(element), memo);
}

/** The anchor of the content of `node`. */
function insideAnchor(node: Element | null, memo: Map<Element, Anchor>): Anchor {
  if (!node) return ROOT_ANCHOR;
  const known = memo.get(node);
  if (known) return known;
  const style = getComputedStyle(node);
  let anchor: Anchor;
  if (style.position === "fixed") anchor = FIXED_ANCHOR;
  else if (style.position === "sticky") anchor = STICKY_ANCHOR;
  else if (
    node !== node.ownerDocument.documentElement &&
    node !== node.ownerDocument.body &&
    (SCROLLING.test(style.overflowX) || SCROLLING.test(style.overflowY))
  )
    anchor = { kind: "container", container: node };
  else anchor = insideAnchor(parentOf(node), memo);
  memo.set(node, anchor);
  return anchor;
}

/**
 * How an element's own CSS pixels map to viewport CSS pixels (D-78): viewport = layout x scale + translation, from the
 * transforms, individual `scale`, and `zoom` of the element and its ancestors. `ok` is false for anything that is not a
 * positive scale with a translation (rotation, skew, mirroring, 3D, a motion path): such surfaces keep the CSS material.
 */
export interface ElementScale {
  readonly x: number;
  readonly y: number;
  readonly ok: boolean;
}

export const UNIT_SCALE: ElementScale = Object.freeze({ x: 1, y: 1, ok: true });
const UNSUPPORTED_SCALE: ElementScale = Object.freeze({ x: 1, y: 1, ok: false });

/** Factors of a computed individual `scale` (`none`, `1.5`, `1.5 2`); null for 3D or unknown values. */
export function parseScale(value: string): readonly [number, number] | null {
  const v = value.trim();
  if (!v || v === "none") return [1, 1];
  const parts = v.split(/\s+/).map((part) => Number(part.endsWith("%") ? Number.parseFloat(part) / 100 : part));
  if (parts.length > 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [x = 1, y = x, z = 1] = parts;
  return z === 1 ? [x, y] : null;
}

/** The scale one element's own computed style adds; null when it is not a positive scale with a translation. */
export function ownScale(style: {
  transform: string;
  scale?: string;
  rotate?: string;
  zoom?: string;
  offsetPath?: string;
}): readonly [number, number] | null {
  if (style.rotate && style.rotate !== "none") return null;
  if (style.offsetPath && style.offsetPath !== "none") return null;
  let x = 1;
  let y = 1;
  if (style.transform && style.transform !== "none") {
    const m = /^matrix\(([^)]+)\)$/.exec(style.transform)?.[1]?.split(",").map(Number) ?? [];
    const [a = Number.NaN, b = Number.NaN, c = Number.NaN, d = Number.NaN] = m;
    // A computed `matrix3d()` is never matched.
    if (!isAxisAligned({ is2D: m.length === 6, a, b, c, d })) return null;
    x = a;
    y = d;
  }
  const scale = parseScale(style.scale ?? "");
  const zoom = style.zoom ? Number.parseFloat(style.zoom) : 1;
  const z = Number.isFinite(zoom) && zoom > 0 ? zoom * (style.zoom?.endsWith("%") ? 0.01 : 1) : 1;
  if (!scale || !(scale[0] > 0) || !(scale[1] > 0)) return null;
  return [x * scale[0] * z, y * scale[1] * z];
}

/** The scale of an element, with its ancestors in the flat tree. `memo` caches results for one pass. */
export function scaleOf(element: Element | null, memo: Map<Element, ElementScale>): ElementScale {
  if (!element) return UNIT_SCALE;
  const known = memo.get(element);
  if (known) return known;
  const parent = scaleOf(parentOf(element), memo);
  let result = parent;
  if (parent.ok) {
    const own = ownScale(getComputedStyle(element));
    result =
      own === null
        ? UNSUPPORTED_SCALE
        : own[0] === 1 && own[1] === 1
          ? parent
          : { x: parent.x * own[0], y: parent.y * own[1], ok: true };
  }
  memo.set(element, result);
  return result;
}

/**
 * Whether a measured box agrees with the scale computed from styles. Layout sizes (`offsetWidth`) are rounded to whole
 * pixels. A mismatch means something else transforms the element (for example an engine with a different `zoom`), so
 * the box cannot be used.
 */
export function scaleAgrees(rect: Rect, layoutWidth: number, layoutHeight: number, scale: ElementScale): boolean {
  return (
    Math.abs(rect.width - layoutWidth * scale.x) <= 0.5 * scale.x + 0.75 &&
    Math.abs(rect.height - layoutHeight * scale.y) <= 0.5 * scale.y + 0.75
  );
}

// Animated properties that repaint an element without moving or resizing anything (normalized: no hyphens, lower
// case). Keyframe metadata keys are ignored as well. An outline never takes up room, so the focus ring can fade in and
// grow (base.css) without sending a surface back to its CSS material.
const PAINT_ONLY = new Set([
  "opacity",
  "color",
  "backgroundcolor",
  "bordercolor",
  "bordertopcolor",
  "borderrightcolor",
  "borderbottomcolor",
  "borderleftcolor",
  "outline",
  "outlinecolor",
  "outlineoffset",
  "outlinestyle",
  "outlinewidth",
  "textdecorationcolor",
  "caretcolor",
  "accentcolor",
  "boxshadow",
  "textshadow",
  "fill",
  "stroke",
]);
const KEYFRAME_KEYS = new Set(["offset", "easing", "composite", "computedoffset"]);
export const STATE_COLOR_MIX = "--ab-private-state-mix";

/** Whether animating this CSS property (any spelling) can move or resize content. */
export function movesGeometry(property: string): boolean {
  if (property === STATE_COLOR_MIX) return false;
  const name = property.replace(/-/g, "").toLowerCase();
  return !PAINT_ONLY.has(name) && !KEYFRAME_KEYS.has(name);
}

/** Properties that move or resize only the element itself (and its content), never other elements. */
const SELF_ONLY =
  /^(transform|transformorigin|translate|rotate|scale|perspective|perspectiveorigin|offset.*|filter|backdropfilter|clippath|zindex|cursor|visibility|willchange|mask.*|.*color|background.*|textdecoration.*|outline.*|borderradius|border.*radius|cornershape|accentcolor|opacity)$/;

/** Whether animating this CSS property (any spelling) can move elements other than the animated one (D-81). */
export function movesOthers(property: string): boolean {
  return movesGeometry(property) && !SELF_ONLY.test(property.replace(/-/g, "").toLowerCase());
}

function animationMoves(animation: Animation, moves: (property: string) => boolean): boolean {
  if (animation.playState !== "running") return false;
  if ("transitionProperty" in animation) return moves((animation as CSSTransition).transitionProperty);
  const effect = animation.effect as KeyframeEffect | null;
  // An effect whose properties cannot be read counts as moving: the CSS material is the safe choice.
  if (typeof effect?.getKeyframes !== "function") return true;
  return effect.getKeyframes().some((frame) => Object.keys(frame).some(moves));
}

function ownGeometryAnimation(element: Element): boolean {
  return element.getAnimations().some((animation) => animationMoves(animation, movesGeometry));
}

/** Whether one of an element's own animations is a CSS animation or Web Animation that moves or resizes it. */
export function keyframesMove(animations: readonly Animation[]): boolean {
  return animations.some((a) => !("transitionProperty" in a) && animationMoves(a, movesGeometry));
}

/** Whether a running animation or transition of the element can move other elements. */
export function animationMovesOthers(element: Element): boolean {
  return element.getAnimations().some((animation) => animationMoves(animation, movesOthers));
}

/**
 * True if a running CSS transition, CSS animation, or Web Animation of `element` or of an ancestor (flat tree) can
 * move or resize it. Measured geometry would be outdated within a frame, so such surfaces keep the CSS material.
 * `memo` caches results per element for one pass.
 */
export function animatesGeometry(element: Element | null, memo: Map<Element, boolean>): boolean {
  if (!element) return false;
  const known = memo.get(element);
  if (known !== undefined) return known;
  const result = ownGeometryAnimation(element) || animatesGeometry(parentOf(element), memo);
  memo.set(element, result);
  return result;
}

/** The content box of an element in its own CSS pixels, relative to its border box (`r`, in viewport px). */
export function contentBox(r: Rect, style: CSSStyleDeclaration, scale: ElementScale): Rect {
  const px = (v: string): number => Number.parseFloat(v) || 0;
  const left = px(style.borderLeftWidth) + px(style.paddingLeft);
  const top = px(style.borderTopWidth) + px(style.paddingTop);
  const right = px(style.borderRightWidth) + px(style.paddingRight);
  const bottom = px(style.borderBottomWidth) + px(style.paddingBottom);
  return {
    x: left,
    y: top,
    width: Math.max(0, r.width / scale.x - left - right),
    height: Math.max(0, r.height / scale.y - top - bottom),
  };
}

/** A rectangle in an element's own CSS pixels (relative to its border box `r`) in viewport CSS pixels. */
export function toViewport(local: Rect, r: Rect, scale: ElementScale): Rect {
  return {
    x: r.x + local.x * scale.x,
    y: r.y + local.y * scale.y,
    width: local.width * scale.x,
    height: local.height * scale.y,
  };
}

/** Where a media element shows its image, in viewport CSS pixels: the drawn image and its visible part. */
export interface DrawnImage {
  readonly drawn: Rect;
  readonly visible: Rect;
}

/**
 * The image of a media element on screen; `rect` is its border box in viewport px. `object-fit` and `object-position` are resolved in the element's own CSS
 * pixels (intrinsic sizes and offsets are lengths there) and then scaled. Null when the geometry is not supported.
 */
export function drawnImage(
  rect: Rect,
  style: CSSStyleDeclaration,
  naturalWidth: number,
  naturalHeight: number,
  scale: ElementScale,
): DrawnImage | null {
  const box = contentBox(rect, style, scale);
  const drawn = objectFitRect(box, naturalWidth, naturalHeight, style.objectFit, style.objectPosition);
  if (!drawn) return null;
  return {
    drawn: toViewport(drawn, rect, scale),
    visible: toViewport(intersect(drawn, box), rect, scale),
  };
}
