// Background paint that is absent from hit testing. The scene's stacking context is the paint boundary.

import { containsFlat, isLayer, parentOf } from "./dom.ts";
import {
  containsRect,
  intersect,
  isUsableRect,
  scrollRelation,
  toRect,
  type DrawnImage,
  type Rect,
} from "./geometry.ts";
import { colorAlpha, type SourceRecord, type SourceRegistry } from "./sources.ts";
import type { MediaGeometry, PointResult, SampleCache } from "./classify.ts";

/** The nearest scene owns the backdrop even if that scene has no declared media. */
export function backgroundSceneOf(element: Element, prefix: string): Element | null {
  for (let current: Element | null = element; current; current = parentOf(current)) {
    if (current.classList.contains(`${prefix}background`)) return current;
  }
  return null;
}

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
  "meter",
  "progress",
  "math",
  "hr",
]);

// Bound the extra paint proof to the local scene. Large or opaque component trees keep their CSS material.
const SCENE_ELEMENT_LIMIT = 192;

interface ScenePaint {
  readonly elements: readonly Element[] | null;
}

interface PaintBounds {
  /** A generated or encapsulated element whose paint bounds cannot be established. */
  readonly unknown: boolean;
  readonly rects: readonly Rect[];
}

function effect(value: string): boolean {
  return value !== "" && value !== "none";
}

function outlineWidth(style: CSSStyleDeclaration): number {
  return style.outlineStyle === "none" ? 0 : Number.parseFloat(style.outlineWidth) || 0;
}

function clipped(style: CSSStyleDeclaration): boolean {
  const legacyClip = style.getPropertyValue("clip");
  return (
    effect(style.clipPath) ||
    effect(style.getPropertyValue("mask-image")) ||
    effect(style.getPropertyValue("-webkit-mask-image")) ||
    (legacyClip !== "" && legacyClip !== "auto")
  );
}

function composited(style: CSSStyleDeclaration): boolean {
  return (
    style.opacity !== "1" ||
    style.mixBlendMode !== "normal" ||
    effect(style.filter) ||
    effect(style.getPropertyValue("backdrop-filter")) ||
    effect(style.perspective)
  );
}

function rounded(style: CSSStyleDeclaration): boolean {
  return [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ].some((radius) => radius.split(" ").some((value) => Number.parseFloat(value) !== 0));
}

function generatedPaint(element: Element, pseudo: "::before" | "::after"): boolean {
  const style = getComputedStyle(element, pseudo);
  // Firefox exposes an alternative-text placeholder even when the decoded image supplies the paint.
  const image = element as HTMLImageElement;
  if (style.content === "-moz-alt-content" && element.localName === "img" && image.complete && image.naturalWidth > 0)
    return false;
  return (
    style.content !== "" &&
    style.content !== "none" &&
    style.content !== "normal" &&
    style.display !== "none" &&
    style.visibility === "visible" &&
    style.opacity !== "0" &&
    (style.content !== '""' ||
      boxPaint(style) ||
      outlineWidth(style) > 0 ||
      effect(style.boxShadow) ||
      composited(style) ||
      clipped(style))
  );
}

function boxPaint(style: CSSStyleDeclaration): boolean {
  return (
    colorAlpha(style.backgroundColor) > 0 ||
    effect(style.backgroundImage) ||
    effect(style.borderImageSource) ||
    [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].some(
      (width) => Number.parseFloat(width) > 0,
    ) ||
    effect(style.getPropertyValue("backdrop-filter"))
  );
}

/** Conservative exterior expansion for CSS box/text shadows; inset shadows stay in the box. */
function shadowExtent(value: string): number {
  let extent = 0;
  for (const shadow of value.split(/,(?![^()]*\))/)) {
    if (/\binset\b/.test(shadow)) continue;
    const [x = 0, y = 0, blur = 0, spread = 0] = [...shadow.matchAll(/(-?[\d.]+)px/g)].map((length) =>
      Number(length[1]),
    );
    extent = Math.max(extent, Math.abs(x) + Math.abs(y) + 2 * blur + Math.abs(spread));
  }
  return extent;
}

function expand(rect: Rect, extent: number): Rect {
  return { x: rect.x - extent, y: rect.y - extent, width: rect.width + 2 * extent, height: rect.height + 2 * extent };
}

function topLayer(element: Element): boolean {
  return (
    element.ownerDocument.fullscreenElement === element ||
    element.matches(":modal") ||
    (CSS.supports("selector(:popover-open)") && element.matches(":popover-open"))
  );
}

function fallback(reason: string, sourceId?: number): PointResult {
  return { kind: "unknown", reason, ...(sourceId === undefined ? {} : { sourceId }) };
}

export interface BackgroundCache {
  sceneOf(element: Element): Element | null;
  mediaOwner(element: Element): Element | null;
  hasMedia(scene: Element): boolean;
  clip(record: SourceRecord, image: DrawnImage): DrawnImage | null;
  point(surface: Element, scene: Element, rect: Rect, sources: SourceRegistry): PointResult;
}

export function createBackgroundCache(
  prefix: string,
  cache: Pick<SampleCache, "style" | "scale" | "anchor">,
  media: (record: SourceRecord) => MediaGeometry,
  viewport?: Rect,
): BackgroundCache {
  const scenes = new Map<Element, Element | null>();
  const owners = new Map<Element, Element | null>();
  const sceneMedia = new Map<Element, readonly Element[]>();
  const paints = new Map<Element, ScenePaint>();
  const bounds = new Map<Element, PaintBounds>();
  const sceneComposition = new Map<Element, string | null>();
  const sceneClass = `${prefix}background`;
  const mediaClass = `${prefix}background-media`;
  const contentClass = `${prefix}background-content`;
  const viewportClass = `${prefix}background-viewport`;
  let range: Range | null = null;

  function sceneOf(element: Element): Element | null {
    const known = scenes.get(element);
    if (known !== undefined) return known;
    const parent = parentOf(element);
    const scene = element.classList.contains(sceneClass) ? element : parent && sceneOf(parent);
    scenes.set(element, scene);
    return scene;
  }

  function mediaOwner(element: Element): Element | null {
    const known = owners.get(element);
    if (known !== undefined) return known;
    const wrapper =
      element.localName === "img" && element.parentElement?.localName === "picture" ? element.parentElement : element;
    const scene = wrapper.parentElement;
    const owner = wrapper.classList.contains(mediaClass) && scene?.classList.contains(sceneClass) ? scene : null;
    owners.set(element, owner);
    return owner;
  }

  function mediaIn(scene: Element): readonly Element[] {
    let own = sceneMedia.get(scene);
    if (!own) {
      own = [...scene.children].filter((child) => child.classList.contains(mediaClass));
      sceneMedia.set(scene, own);
    }
    return own;
  }

  function readScene(scene: Element): ScenePaint {
    const known = paints.get(scene);
    if (known) return known;
    const elements: Element[] = [];
    const pending = [...scene.children].filter((child) => !child.classList.contains(mediaClass) && !isLayer(child));
    while (pending.length && pending.length + elements.length <= SCENE_ELEMENT_LIMIT) {
      const element = pending.pop();
      if (!element) break;
      if (cache.style(element).display === "none") continue;
      elements.push(element);
      if (pending.length + elements.length + element.childElementCount > SCENE_ELEMENT_LIMIT) {
        pending.push(element);
        break;
      }
      for (const child of element.children) if (!isLayer(child)) pending.push(child);
    }
    const paint = { elements: pending.length ? null : elements };
    paints.set(scene, paint);
    return paint;
  }

  function textRects(element: Element, style: CSSStyleDeclaration): Rect[] {
    const rects: Rect[] = [];
    for (const node of element.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !/\S/.test(node.nodeValue ?? "")) continue;
      range ??= element.ownerDocument.createRange();
      range.selectNodeContents(node);
      const { x, y } = cache.scale(element);
      const extent = Math.max(x, y) * shadowExtent(style.textShadow);
      for (const rect of range.getClientRects()) rects.push(expand(toRect(rect), extent));
    }
    return rects;
  }

  function readBounds(element: Element): PaintBounds {
    const known = bounds.get(element);
    if (known) return known;
    const style = cache.style(element);
    const rects: Rect[] = [];
    let unknown = element.getAnimations().some((animation) => animation.pending || animation.playState === "running");
    if (!unknown && style.visibility === "visible" && style.opacity !== "0") {
      // Their children or generated paint can escape their measured boxes.
      unknown =
        element.childNodes.length > SCENE_ELEMENT_LIMIT ||
        element.localName.includes("-") ||
        element.localName === "slot" ||
        Boolean(element.shadowRoot) ||
        style.display === "list-item" ||
        effect(style.filter) ||
        effect(style.perspective) ||
        generatedPaint(element, "::before") ||
        generatedPaint(element, "::after");
      if (!unknown) {
        const width = outlineWidth(style);
        const outline = width > 0 ? width + Math.abs(Number.parseFloat(style.outlineOffset) || 0) : 0;
        const { x, y } = cache.scale(element);
        const extra = Math.max(outline, shadowExtent(style.boxShadow)) * Math.max(x, y);
        if (extra > 0 || REPLACED.has(element.localName) || boxPaint(style)) {
          for (const rect of element.getClientRects()) rects.push(expand(toRect(rect), extra));
        }
        rects.push(...textRects(element, style));
      }
    }
    const result = { unknown, rects };
    bounds.set(element, result);
    return result;
  }

  function clipBox(element: Element): Rect {
    const rect = toRect(element.getBoundingClientRect());
    const scale = cache.scale(element);
    const style = cache.style(element);
    const left = Number.parseFloat(style.borderLeftWidth) * scale.x || 0;
    const top = Number.parseFloat(style.borderTopWidth) * scale.y || 0;
    const right = Number.parseFloat(style.borderRightWidth) * scale.x || 0;
    const bottom = Number.parseFloat(style.borderBottomWidth) * scale.y || 0;
    const padding = {
      x: rect.x + left,
      y: rect.y + top,
      width: rect.width - left - right,
      height: rect.height - top - bottom,
    };
    if (!/^(auto|scroll|overlay)$/.test(style.overflowX) && !/^(auto|scroll|overlay)$/.test(style.overflowY))
      return padding;
    // Client sizes omit scrollbars. Round the reported clip inwards to allow subpixel layout sizes.
    return intersect(padding, {
      x: rect.x + (element.clientLeft + 0.5) * scale.x,
      y: rect.y + (element.clientTop + 0.5) * scale.y,
      width: (element.clientWidth - 1) * scale.x,
      height: (element.clientHeight - 1) * scale.y,
    });
  }

  /** `own`: the surface itself, whose mask or clip cuts its layer (a child) the same way as its CSS material. */
  function geometrySupported(element: Element, own = false): boolean {
    const style = cache.style(element);
    const containment = style.contain.split(" ");
    const clipMargin = style.getPropertyValue("overflow-clip-margin");
    // The image rectangle is already clipped to its content box, including the browser's default image clip.
    const clipsOverflow = element.localName !== "img" && (style.overflowX === "clip" || style.overflowY === "clip");
    return (
      (own || !clipped(style)) &&
      !containment.some((value) => value === "paint" || value === "strict" || value === "content") &&
      (!clipsOverflow || clipMargin === "" || clipMargin === "0px") &&
      style.transformStyle !== "preserve-3d" &&
      (!style.contentVisibility || style.contentVisibility === "visible") &&
      cache.scale(element).ok
    );
  }

  function clip(record: SourceRecord, image: DrawnImage): DrawnImage | null {
    const scene = mediaOwner(record.element);
    if (!scene) return image;
    const imageElement = record.media;
    if (!imageElement || rounded(cache.style(record.element)) || rounded(cache.style(imageElement))) return null;
    let visible = image.visible;
    if (viewport) visible = intersect(visible, viewport);
    if (record.element !== imageElement) visible = intersect(visible, clipBox(record.element));
    for (let element: Element | null = scene; element; element = parentOf(element)) {
      const style = cache.style(element);
      const scroller =
        element !== scene.ownerDocument.documentElement &&
        element !== scene.ownerDocument.body &&
        (style.overflowX !== "visible" || style.overflowY !== "visible");
      if (!geometrySupported(element) || ((element === scene || scroller) && rounded(style))) return null;
      if (element === scene || scroller) visible = intersect(visible, clipBox(element));
    }
    return isUsableRect(visible) ? { drawn: image.drawn, visible } : null;
  }

  function composition(scene: Element, element: Element, image: Element): string | null {
    if (sceneComposition.has(scene)) return sceneComposition.get(scene) ?? null;
    const sceneStyle = cache.style(scene);
    const style = cache.style(element);
    const imageStyle = cache.style(image);
    const orientation = imageStyle.getPropertyValue("image-orientation");
    let reason = null;
    if (scene.classList.contains(viewportClass) || imageStyle.position === "fixed") reason = "background-viewport";
    else if (
      sceneStyle.position !== "relative" ||
      sceneStyle.isolation !== "isolate" ||
      style.position !== "absolute" ||
      style.zIndex !== "-2" ||
      style.pointerEvents !== "none" ||
      imageStyle.pointerEvents !== "none" ||
      !["cover", "contain"].includes(imageStyle.objectFit) ||
      (element !== image && imageStyle.position !== "static")
    )
      reason = "background-geometry";
    else if (
      generatedPaint(scene, "::before") ||
      generatedPaint(scene, "::after") ||
      (element !== image && (generatedPaint(element, "::before") || generatedPaint(element, "::after"))) ||
      [scene, element, image].some((node) => composited(cache.style(node)) || node.getAnimations().length > 0) ||
      [sceneStyle, style, imageStyle].some((value) => value.content !== "normal") ||
      imageStyle.getPropertyValue("image-rendering") !== "auto" ||
      (orientation !== "" && orientation !== "from-image") ||
      effect(imageStyle.getPropertyValue("object-view-box")) ||
      imageStyle.visibility !== "visible" ||
      imageStyle.display === "none"
    )
      reason = "background-composition";
    else if (!geometrySupported(element) || !geometrySupported(image)) reason = "background-geometry";
    sceneComposition.set(scene, reason);
    return reason;
  }

  function surfacePath(surface: Element, scene: Element, image: Element): string | null {
    if (surface === scene || surface.getRootNode() !== scene.getRootNode()) return "background-ownership";
    let inside = true;
    for (let element: Element | null = surface; element; element = parentOf(element)) {
      const s = cache.style(element);
      if (element.assignedSlot || topLayer(element)) return "background-ownership";
      // Glass letters are cut to their own shape with a mask (D-112).
      if (s.position === "fixed" || s.position === "sticky" || !geometrySupported(element, element === surface))
        return "background-geometry";
      if (element !== surface && (composited(s) || element.getAnimations().length > 0)) return "background-composition";
      if (inside && element !== scene && element.parentElement === scene && !element.classList.contains(contentClass))
        return "background-ownership";
      if (element === scene) inside = false;
    }
    return inside || scrollRelation(cache.anchor(surface), cache.anchor(image)) !== "together"
      ? "background-geometry"
      : null;
  }

  function point(surface: Element, scene: Element, rect: Rect, sources: SourceRegistry): PointResult {
    if (scene.childElementCount > SCENE_ELEMENT_LIMIT) return fallback("background-intervening-paint");
    const [element, second] = mediaIn(scene);
    if (!element || second) return fallback("background-composition");
    const record = sources.get(element);
    if (!record) return fallback("background-source-undeclared");
    if (record.state !== "ready") return fallback(`source-${record.state}`, record.id);
    if (!sources.imageIsCurrent(record)) return fallback("source-pending", record.id);
    const image = record.media;
    if (
      !image ||
      record.kind !== "image" ||
      image.localName !== "img" ||
      (element !== image &&
        (element.localName !== "picture" ||
          image.parentElement !== element ||
          [...element.children].some((child) => child !== image && child.localName !== "source")))
    )
      return fallback("background-geometry", record.id);
    const reason = composition(scene, element, image) ?? surfacePath(surface, scene, image);
    if (reason) return fallback(reason, record.id);
    const geometry = media(record).image;
    if (!geometry) return fallback("background-geometry", record.id);
    if (!containsRect(geometry.visible, rect, 0)) return fallback("partial-overlap", record.id);
    const { elements } = readScene(scene);
    const overlaps = (box: Rect): boolean => isUsableRect(intersect(box, rect));
    if (
      !elements ||
      scene.childNodes.length > SCENE_ELEMENT_LIMIT ||
      textRects(scene, cache.style(scene)).some(overlaps)
    )
      return fallback("background-intervening-paint", record.id);
    for (const foreground of elements) {
      if (containsFlat(surface, foreground)) continue;
      const evidence = readBounds(foreground);
      if (evidence.unknown || evidence.rects.some(overlaps))
        return { kind: "unknown", reason: "background-intervening-paint", element: foreground, sourceId: record.id };
    }
    switch (sources.imageOpacity(record)) {
      case "pending":
        return fallback("background-opacity-pending", record.id);
      case "transparent":
        return fallback("background-image-transparency", record.id);
      case "unverified":
        return fallback("background-image-unverified", record.id);
      case "opaque":
        return { kind: "source", sourceId: record.id };
    }
  }

  return {
    sceneOf,
    mediaOwner,
    hasMedia: (scene) => scene.childElementCount > SCENE_ELEMENT_LIMIT || mediaIn(scene).length > 0,
    clip,
    point,
  };
}
