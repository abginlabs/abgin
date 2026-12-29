// Backdrop classification (RENDERING_STRATEGY.md section 4). A surface is sampled on a 3 x 3 grid with
// `elementsFromPoint`; each sample reports the first thing painted under the surface. For Background, the scene
// can establish the paint of its pointer-transparent media. A declared source counts as B1 only when every
// sample hits it, it is ready, and the surface lies entirely over its visible image.

import { createBackgroundCache, type BackgroundCache } from "./background.ts";
import { containsFlat } from "./dom.ts";
import {
  anchorOf,
  containsRect,
  drawnImage,
  intersect,
  scaleOf,
  toRect,
  type Anchor,
  type DrawnImage,
  type ElementScale,
  type Rect,
} from "./geometry.ts";
import { colorAlpha, type SourceRecord, type SourceRegistry } from "./sources.ts";
import type { Classification } from "./types.ts";

/** Reason of a surface no sample could be taken of. */
export const NOT_IN_VIEWPORT = "not-in-viewport";

export type PointResult =
  | { readonly kind: "source"; readonly sourceId: number }
  | { readonly kind: "uniform"; readonly color: string; readonly declared: boolean }
  | { readonly kind: "unknown"; readonly reason: string; readonly element?: Element; readonly sourceId?: number }
  | { readonly kind: "outside" };

/** Combines the samples of one surface (pure; unit-tested). */
export function combine(points: readonly PointResult[]): Classification {
  const inside = points.filter((p) => p.kind !== "outside");
  if (!inside.length) return { class: "B0", reason: NOT_IN_VIEWPORT };
  const unknown = inside.find((p) => p.kind === "unknown");
  if (unknown)
    return {
      class: "B0",
      reason: unknown.reason,
      ...(unknown.sourceId === undefined ? {} : { sourceId: unknown.sourceId }),
    };
  const first = inside[0];
  if (first?.kind === "source") {
    return inside.every((p) => p.kind === "source" && p.sourceId === first.sourceId)
      ? { class: "B1", reason: "declared-source", sourceId: first.sourceId }
      : { class: "B0", reason: "mixed" };
  }
  if (first?.kind === "uniform") {
    const same = inside.every((p) => p.kind === "uniform" && p.color === first.color);
    if (!same) return { class: "B0", reason: "mixed" };
    const declared = inside.every((p) => p.kind === "uniform" && p.declared);
    return { class: "B2", reason: declared ? "declared-uniform" : "uniform", color: first.color, declared };
  }
  return { class: "B0", reason: "unknown-content" };
}

/** Sample positions as fractions of the surface's width and height. */
export const GRID: readonly number[] = [1 / 6, 1 / 2, 5 / 6];

/** Reason of a sample that did not hit the surface itself. */
export const MISSED = "surface-not-hit-testable";

const REPLACED = new Set([
  "img",
  "video",
  "canvas",
  "svg",
  "iframe",
  "object",
  "embed",
  "input",
  "textarea",
  "select",
  "audio",
  "picture",
  "meter",
  "progress",
  "math",
]);

/** What an element paints under a surface, apart from the sample position. */
interface Paint {
  /** What makes the backdrop non-uniform wherever the element is hit, or `null`. */
  readonly reason: string | null;
  /** The padding box in viewport px, if the element has borders: a sample outside it hits a border. */
  readonly inner: Readonly<{ left: number; top: number; right: number; bottom: number }> | null;
  readonly color: string;
  readonly alpha: number;
}

/** Where a source's media is and which part of its image shows, in viewport px. */
export interface MediaGeometry {
  readonly rect: Rect;
  readonly scale: ElementScale;
  /** `null` when the geometry is not supported (`drawnImage`). */
  readonly image: DrawnImage | null;
}

/**
 * Per-pass caches: however many surfaces and samples a pass has, it reads the style, text, box, and anchor of an element
 * they share once (D-83). Nothing is kept between passes.
 */
export interface SampleCache {
  style(element: Element): CSSStyleDeclaration;
  paint(element: Element): Paint;
  scale(element: Element): ElementScale;
  anchor(element: Element): Anchor;
  media(record: SourceRecord): MediaGeometry;
  readonly background: BackgroundCache;
  /** Whether a media query matches. */
  readonly matches: (query: string) => boolean;
  /** Whether a modal dialog makes the rest of the page inert: hit testing sees nothing of it. */
  readonly modal: () => boolean;
  /** Per surface: the element whose paint made the backdrop unknown in the last classification (D-81). */
  readonly blockers: Map<Element, Element>;
}

export function createSampleCache(prefix = "", viewport?: Rect): SampleCache {
  const styles = new Map<Element, CSSStyleDeclaration>();
  const paints = new Map<Element, Paint>();
  const scales = new Map<Element, ElementScale>();
  const anchors = new Map<Element, Anchor>();
  const media = new Map<SourceRecord, MediaGeometry>();
  const queries = new Map<string, boolean>();
  let modal: boolean | null = null;
  const style = (element: Element): CSSStyleDeclaration => {
    let value = styles.get(element);
    if (!value) styles.set(element, (value = getComputedStyle(element)));
    return value;
  };
  const scale = (element: Element): ElementScale => scaleOf(element, scales);
  const anchor = (element: Element): Anchor => anchorOf(element, anchors);
  const background = createBackgroundCache(prefix, { style, scale, anchor }, readMedia, viewport);
  function readMedia(record: SourceRecord): MediaGeometry {
    let geometry = media.get(record);
    if (!geometry) {
      const element = record.media ?? record.element;
      const rect = toRect(element.getBoundingClientRect());
      const k = scale(element);
      const image = drawnImage(rect, style(element), record.width, record.height, k);
      media.set(record, (geometry = { rect, scale: k, image: image && background.clip(record, image) }));
    }
    return geometry;
  }
  return {
    blockers: new Map<Element, Element>(),
    background,
    style,
    scale,
    anchor,
    paint(element) {
      let paint = paints.get(element);
      if (!paint) paints.set(element, (paint = readPaint(element, style(element), scale)));
      return paint;
    },
    media: readMedia,
    // The live list of dialogs, which costs nothing while there is none: this is asked in every pass.
    modal: () => (modal ??= [...document.getElementsByTagName("dialog")].some((d) => d.open && d.matches(":modal"))),
    matches(query) {
      let result = queries.get(query);
      if (result === undefined) queries.set(query, (result = matchMedia(query).matches));
      return result;
    },
  };
}

function hasText(element: Element): boolean {
  for (const node of element.childNodes) if (node.nodeType === 3 && /\S/.test(node.nodeValue ?? "")) return true;
  return false;
}

/** What an element paints that would make the backdrop non-uniform. */
function readPaint(element: Element, style: CSSStyleDeclaration, scale: (element: Element) => ElementScale): Paint {
  const color = style.backgroundColor;
  const alpha = colorAlpha(color);
  const paint = (reason: string | null, inner: Paint["inner"] = null): Paint => ({ reason, inner, color, alpha });
  if (REPLACED.has(element.localName)) return paint("replaced-content");
  if (style.backgroundImage !== "none") return paint("background-image");
  if (style.filter !== "none" || style.mixBlendMode !== "normal") return paint("effect");
  if (style.backdropFilter && style.backdropFilter !== "none") return paint("backdrop-filter");
  if (hasText(element)) return paint("text");
  const px = (v: string): number => Number.parseFloat(v) || 0;
  const top = px(style.borderTopWidth);
  const right = px(style.borderRightWidth);
  const bottom = px(style.borderBottomWidth);
  const left = px(style.borderLeftWidth);
  if (!(top > 0 || right > 0 || bottom > 0 || left > 0)) return paint(null);
  const r = element.getBoundingClientRect();
  const k = scale(element);
  return paint(null, {
    left: r.left + left * k.x,
    top: r.top + top * k.y,
    right: r.right - right * k.x,
    bottom: r.bottom - bottom * k.y,
  });
}

interface BackgroundSample {
  readonly scene: Element;
  readonly point: () => PointResult;
}

/** The first thing painted under `surface` at viewport point (x, y). */
export function samplePoint(
  root: DocumentOrShadowRoot,
  surface: Element,
  x: number,
  y: number,
  sources: SourceRegistry,
  cache: SampleCache,
  background?: BackgroundSample,
): PointResult {
  const stack = root.elementsFromPoint(x, y);
  const at = stack.indexOf(surface);
  if (at < 0) return { kind: "unknown", reason: MISSED };
  for (let i = at + 1; i < stack.length; i++) {
    const element = stack[i] as Element;
    if (containsFlat(surface, element)) continue;
    // Reaching the isolated scene proves the position of its unseen media in the hit-test stack. The scene
    // also supplies bounds for foreground paint that is pointer-transparent or lies between grid samples.
    if (background?.scene === element) return background.point();
    if (background && containsFlat(background.scene, element)) continue;
    const source = sources.lookup(element);
    if (source) {
      if (cache.background.mediaOwner(source.element)) return { kind: "unknown", reason: "background-ownership" };
      if (source.kind === "uniform" && source.state === "ready")
        return { kind: "uniform", color: source.color, declared: true };
      if (source.kind === "unsupported" || source.kind === "uniform")
        return { kind: "unknown", reason: "unsupported-source" };
      return { kind: "source", sourceId: source.id };
    }
    const { reason, inner, color, alpha } = cache.paint(element);
    if (reason) return { kind: "unknown", reason, element };
    if (inner && (x < inner.left || x > inner.right || y < inner.top || y > inner.bottom))
      return { kind: "unknown", reason: "border", element };
    if (alpha >= 1) {
      cache.blockers.set(surface, element);
      return { kind: "uniform", color, declared: false };
    }
    if (alpha > 0) return { kind: "unknown", reason: "translucent-background", element };
  }
  return { kind: "unknown", reason: "canvas-background" };
}

/**
 * Samples of earlier passes that may be used again while a drawn surface moves in every frame (D-83). A sample stands for
 * its cell of the 3 x 3 grid, so it is as good as a new one while it has moved less than half a cell over the source since
 * it was taken, and only for a few passes: every pass takes at least three new samples, one in each row and column, and a
 * sample that is not the same source makes the pass take all nine.
 */
export interface SampleEvidence {
  readonly sourceId: number;
  readonly points: readonly PointResult[];
  readonly taken: readonly SamplePlace[];
  /** Size of the source's media on screen. */
  readonly mediaWidth: number;
  readonly mediaHeight: number;
}

/** Where a sample was taken, relative to the source's media, and when. */
export interface SamplePlace {
  readonly x: number;
  readonly y: number;
  readonly pass: number;
  readonly time: number;
}

const SAMPLES = GRID.length ** 2;
/** Passes a sample can be used in, its own included, and milliseconds after which it is not used at all. */
export const REUSE_PASSES: number = GRID.length;
export const REUSE_MS = 64;

/** Whether sample `index` (row by row) is taken again in `pass`, however little the surface moved. */
export function sampledIn(index: number, pass: number): boolean {
  const row = Math.floor(index / GRID.length);
  return ((index % GRID.length) + row + pass) % GRID.length === 0;
}

/** Whether a sample taken at `from` still stands for its cell at `to`. */
export function reusable(from: SamplePlace, to: SamplePlace, width: number, height: number): boolean {
  const half = GRID.length * 2;
  return (
    to.pass - from.pass < REUSE_PASSES &&
    to.time - from.time <= REUSE_MS &&
    Math.abs(to.x - from.x) <= width / half &&
    Math.abs(to.y - from.y) <= height / half
  );
}

/** The samples of earlier passes that may be used, and those to keep for the next one. */
export interface SampleReuse {
  readonly pass: number;
  readonly time: number;
  readonly previous: SampleEvidence | null;
  /** Filled in by `classify()` when the surface is over a declared source. */
  next: SampleEvidence | null;
  /** Samples of earlier passes were used: the surface is sampled completely once it rests. */
  partial: boolean;
}

/**
 * Classifies one surface. `rect` is its border box in viewport pixels; `viewport` the visible area. `outline` is the
 * signed distance of the surface's shape at a point relative to `rect` (negative inside): hit testing follows rounded
 * corners, so a sample in a corner the shape cuts off misses the surface and says nothing about what lies under it.
 */
export function classify(
  surface: HTMLElement,
  rect: Rect,
  viewport: Rect,
  sources: SourceRegistry,
  cache: SampleCache,
  outline?: (x: number, y: number) => number,
  reuse?: SampleReuse,
): Classification {
  if (rect.width <= 0 || rect.height <= 0) return { class: "B0", reason: "empty" };
  const root = surface.getRootNode() as unknown as DocumentOrShadowRoot;
  const scene = cache.background.sceneOf(surface);
  let backgroundPoint: PointResult | null = null;
  const background =
    scene && cache.background.hasMedia(scene)
      ? { scene, point: () => (backgroundPoint ??= cache.background.point(surface, scene, rect, sources)) }
      : undefined;
  // With no declared source and no background with media, no sample can find something to draw: the hit tests, the
  // dearest work of a scroll, are skipped.
  if (!background && sources.all().length === 0) return { class: "B0", reason: "no-source" };
  // The samples are spread over the part on the screen, so a surface is known as soon as its edge scrolls in.
  const seen = intersect(rect, viewport);
  if (!(seen.width > 0 && seen.height > 0)) return combine([]);
  const px = (index: number): number => seen.x + seen.width * (GRID[index % GRID.length] ?? 0);
  const py = (index: number): number => seen.y + seen.height * (GRID[Math.floor(index / GRID.length)] ?? 0);
  const sample = (index: number): PointResult => {
    const x = px(index);
    const y = py(index);
    const point = samplePoint(root, surface, x, y, sources, cache, background);
    if (point.kind === "unknown" && point.element) cache.blockers.set(surface, point.element);
    // Within a pixel of the edge the browser's hit test may differ from the field.
    const cut = point.kind === "unknown" && point.reason === MISSED && outline && outline(x - rect.x, y - rect.y) > -1;
    return cut ? { kind: "outside" } : point;
  };
  const place = (index: number, media: Rect): SamplePlace => ({
    x: px(index) - media.x,
    y: py(index) - media.y,
    pass: reuse?.pass ?? 0,
    time: reuse?.time ?? 0,
  });
  const points: PointResult[] = [];
  const taken: SamplePlace[] = [];
  const previous = reuse?.previous ?? null;
  const record = previous ? sources.byId(previous.sourceId) : undefined;
  const over = record && cache.media(record).rect;
  let complete = true;
  if (!background && reuse && previous && over?.width === previous.mediaWidth && over.height === previous.mediaHeight) {
    complete = false;
    for (let i = 0; i < SAMPLES; i++) {
      const now = place(i, over);
      const before = previous.taken[i];
      const known = previous.points[i];
      if (
        before &&
        known?.kind === "source" &&
        !sampledIn(i, reuse.pass) &&
        reusable(before, now, rect.width, rect.height)
      ) {
        points.push(known);
        taken.push(before);
        reuse.partial = true;
        continue;
      }
      const point = sample(i);
      points.push(point);
      taken.push(now);
      if (point.kind === "source" ? point.sourceId !== previous.sourceId : point.kind !== "outside") {
        complete = true;
        break;
      }
    }
  }
  if (complete) {
    // Nothing to use again, or the backdrop changed: all samples are taken now.
    points.length = 0;
    taken.length = 0;
    if (reuse) reuse.partial = false;
    for (let i = 0; i < SAMPLES; i++) points.push(sample(i));
  }
  const result = combine(points);
  if (result.class !== "B1" || result.sourceId === undefined) {
    // A declared source anywhere under a surface rules out B2: it may paint where no sample landed.
    if (result.class === "B2") {
      for (const record of sources.all()) {
        if (record.kind === "uniform" || !record.element.isConnected) continue;
        const r = record.element.getBoundingClientRect();
        if (intersect(rect, { x: r.left, y: r.top, width: r.width, height: r.height }).width > 0)
          return { class: "B0", reason: "source-overlap" };
      }
    }
    return result;
  }
  if (background && cache.background.mediaOwner(sources.byId(result.sourceId)?.element ?? surface) === background.scene)
    return { ...result, reason: "background-source" };
  const checked = overSource(rect, result, result.sourceId, sources, cache);
  if (checked.class === "B1" && reuse) {
    const media = cache.media(sources.byId(result.sourceId) as SourceRecord);
    reuse.next = {
      sourceId: result.sourceId,
      points,
      taken: points.map((_, i) => taken[i] ?? place(i, media.rect)),
      mediaWidth: media.rect.width,
      mediaHeight: media.rect.height,
    };
  }
  return checked;
}

/** Whether a surface over a source lies entirely over its visible image, and the source is ready. */
export function overSource(
  rect: Rect,
  result: Classification,
  sourceId: number,
  sources: SourceRegistry,
  cache: SampleCache,
): Classification {
  const found = sources.byId(sourceId);
  if (!found) return { class: "B0", reason: "source-unregistered" };
  if (cache.background.mediaOwner(found.element)) return { class: "B0", reason: "background-ownership", sourceId };
  if (found.state !== "ready") return { class: "B0", reason: `source-${found.state}`, sourceId };
  const media = cache.media(found);
  if (!(media.rect.width > 0 && media.rect.height > 0)) return { class: "B0", reason: "partial-overlap", sourceId };
  if (!media.image) return { class: "B0", reason: "geometry-unsupported", sourceId };
  return containsRect(media.image.visible, rect) ? result : { class: "B0", reason: "partial-overlap", sourceId };
}
