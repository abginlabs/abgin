// Declared backdrop sources (RENDERING_STRATEGY.md section 4, D-63, D-64, D-72). A source has a stable identity
// (the registered element) and a content version that increases whenever its pixels change or become invalid. Every
// acquisition attempt runs in its own child scope: a new change disposes the previous attempt, so a late `load`,
// `decode()`, or `loadeddata` can never revive content that was already invalidated.
//
// The media element can change while the identity stays: when the `<img>` of a declared `<picture>` is replaced,
// removed, or inserted, the record is rebound. Listeners on the previous element live in a binding scope that is
// disposed at once, and the size observation follows the new element. The registry owns that observation: every
// path that releases a record (removal, undeclaring, explicit unregistration, disposal) stops observing it.

import { createScope, isDisposedError, type Scope } from "@abgin/core/lifecycle";
import type { SourceInfo, SourceKind, SourceState } from "./types.ts";

/** Size observation for source elements; the controller passes its shared, reference-counted ResizeObserver. */
export interface SizeObserver {
  observe(target: Element): void;
  unobserve(target: Element): void;
}

export interface SourceRecord {
  readonly id: number;
  /** The element carrying `data-backdrop-source`. */
  readonly element: Element;
  /**
   * The element whose pixels are used: the element itself, or the `<img>` child of a declared `<picture>` (null
   * while the picture has none). Changes only by rebinding.
   */
  media: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null;
  /** `uniform` or `unsupported` can change for a declared non-media element when its background changes. */
  kind: SourceKind;
  state: SourceState;
  version: number;
  reason: string;
  width: number;
  height: number;
  url: string;
  /** Uniform sources: the computed background color. */
  color: string;
  /** Whether frames are currently requested from a playing video. */
  framesWanted: boolean;
  readonly scope: Scope;
  /** Listeners on the current media element (a child of `scope`); replaced when the record is rebound. */
  binding: Scope | null;
  /** The element whose size is observed for this record: the media element, or the declared element without one. */
  observed: Element | null;
  attempt: Scope | null;
  frameHandle: number | null;
}

export interface SourceEvents {
  /** The source's usable content changed: it became ready, invalid, failed, or was removed. */
  changed(record: SourceRecord, cause: string): void;
  /** A playing video delivered a new frame. */
  frame(record: SourceRecord): void;
}

export interface SourceRegistry {
  register(element: Element): SourceRecord;
  unregister(element: Element, cause: string): void;
  get(element: Element): SourceRecord | undefined;
  /** The record a hit-tested element belongs to (the declared element or the `<img>` of a declared picture). */
  lookup(element: Element): SourceRecord | undefined;
  byId(id: number): SourceRecord | undefined;
  all(): readonly SourceRecord[];
  /** Whether this source is the image of a Background scene. */
  isBackgroundImage(record: SourceRecord): boolean;
  /** Whether the decoded version still matches the browser's selected, complete image. */
  imageIsCurrent(record: SourceRecord): boolean;
  /** Opacity of the decoded Background image for this content version. */
  imageOpacity(record: SourceRecord): ImageOpacity;
  /** Rechecks browser-driven image selection without invalidating unchanged textures. */
  refreshImages(): void;
  /** An attribute of a registered source (or of a `<source>` inside one) changed. */
  attributeChanged(target: Element, name: string): void;
  /** Children of a registered `<picture>` or `<video>` changed. */
  childrenChanged(target: Element): void;
  /**
   * The source's presentation (style, class, an ancestor's style or class) may have changed. Media sources keep
   * their content and version (only their geometry changed). A declared uniform element is re-read: its version
   * changes only when its color or eligibility did. Returns whether the content changed.
   */
  presentationChanged(record: SourceRecord): boolean;
  /** Explicit invalidation (canvas drawing, application-driven updates). */
  invalidate(element: Element, cause: string): boolean;
  /** Releases sources whose element left the document; returns how many. */
  checkConnected(): number;
  /** Requests or cancels video frame callbacks. */
  setFramesWanted(record: SourceRecord, wanted: boolean): void;
  readonly invalidations: number;
  /** Live acquisition resources: pending attempts, frame callbacks, and the probe canvas. */
  readonly resources: number;
  dispose(): void;
}

const IMAGE_ATTRIBUTES = new Set(["src", "srcset", "sizes", "crossorigin", "referrerpolicy"]);
const VIDEO_ATTRIBUTES = new Set(["src", "crossorigin"]);
const SOURCE_CHILD_ATTRIBUTES = new Set(["src", "srcset", "sizes", "media", "type"]);
const MAX_OPACITY_PIXELS = 4_194_304;
/** `HTMLMediaElement.HAVE_CURRENT_DATA`: a frame is available. */
const HAVE_CURRENT_DATA = 2;

type ImageOpacity = "pending" | "opaque" | "transparent" | "unverified";

interface OpacityCheck {
  attempt: Scope | null;
  result: ImageOpacity;
}

/** The `<img>` child of a `<picture>`, the only image the picture's sources apply to. */
function pictureImage(picture: Element): HTMLImageElement | null {
  for (const child of picture.children) if (child.localName === "img") return child as HTMLImageElement;
  return null;
}

/** Alpha of a computed CSS color; 1 when the format has no alpha component. */
export function colorAlpha(css: string): number {
  const value = css.trim();
  if (value === "transparent") return 0;
  const slash = /\/\s*([\d.]+)(%?)\s*\)$/.exec(value);
  if (slash) return Number.parseFloat(slash[1] ?? "1") / (slash[2] ? 100 : 1);
  const legacy = /^rgba?\(([^)]*)\)$/.exec(value);
  if (legacy) {
    const parts = (legacy[1] ?? "").split(",");
    if (parts.length === 4) return Number.parseFloat(parts[3] ?? "1");
  }
  return 1;
}

function kindOf(element: Element): { kind: SourceKind; media: SourceRecord["media"] } {
  switch (element.localName) {
    case "img":
      return { kind: "image", media: element as HTMLImageElement };
    case "picture": {
      const img = pictureImage(element);
      return img ? { kind: "image", media: img } : { kind: "unsupported", media: null };
    }
    case "video":
      return { kind: "video", media: element as HTMLVideoElement };
    case "canvas":
      return { kind: "canvas", media: element as HTMLCanvasElement };
    default:
      return { kind: "uniform", media: null };
  }
}

/** The author supplies a static raster image. Vector and known animated formats have no stable texel grid. */
function staticRaster(url: string): boolean {
  if (url.startsWith("data:")) return /^data:image\/(?:png|jpeg|bmp)[;,]/i.test(url);
  const src = new URL(url);
  return (src.protocol === "https:" || src.protocol === "http:") && /\.(?:png|jpe?g|bmp)$/i.test(src.pathname);
}

export function createSourceRegistry(
  doc: Document,
  events: SourceEvents,
  resize?: SizeObserver,
  prefix = "",
): SourceRegistry {
  const records = new Map<Element, SourceRecord>();
  const byMedia = new Map<Element, SourceRecord>();
  const opacity = new Map<SourceRecord, OpacityCheck>();
  const sourceAttribute = `data-${prefix}backdrop-source`;
  let nextId = 1;
  let invalidations = 0;
  let probe: HTMLCanvasElement | null = null;

  function isBackgroundMedia(element: Element): boolean {
    return (
      element.classList.contains(`${prefix}background-media`) &&
      element.parentElement?.classList.contains(`${prefix}background`) === true
    );
  }

  function backgroundPictureOf(element: Element): Element | null {
    const picture = element.parentElement;
    return element.localName === "img" && picture?.localName === "picture" && isBackgroundMedia(picture)
      ? picture
      : null;
  }

  function imageIsCurrent(record: SourceRecord): boolean {
    const img = record.media as HTMLImageElement | null;
    return (
      record.kind === "image" &&
      record.state === "ready" &&
      !!img?.isConnected &&
      img.complete &&
      img.currentSrc === record.url &&
      img.naturalWidth === record.width &&
      img.naturalHeight === record.height &&
      (record.element.localName !== "picture" || pictureImage(record.element) === img)
    );
  }

  function forgetOpacity(record: SourceRecord): void {
    opacity.get(record)?.attempt?.dispose();
    opacity.delete(record);
  }

  /** The element to observe for a record: its media, or the declared element itself (not an empty picture). */
  const sizeTarget = (record: SourceRecord): Element | null =>
    record.media ?? (record.element.localName === "picture" ? null : record.element);

  /** Moves the record's size observation to `target` (null stops it). Each record observes at most one element. */
  function track(record: SourceRecord, target: Element | null): void {
    const previous = record.observed;
    if (previous === target) return;
    record.observed = target;
    if (previous) resize?.unobserve(previous);
    if (target) resize?.observe(target);
  }

  /**
   * Origin-clean check: draws the source into a private 1 x 1 canvas and reads that pixel back. The browser
   * throws a SecurityError for a cross-origin source without CORS approval or a tainted canvas, so no
   * cross-origin pixel is ever read. A redirect to another origin is caught too, which a URL check would miss.
   */
  function originClean(media: CanvasImageSource): boolean {
    probe ??= Object.assign(doc.createElement("canvas"), { width: 1, height: 1 });
    const context = probe.getContext("2d", { willReadFrequently: true });
    if (!context) return false;
    try {
      context.clearRect(0, 0, 1, 1);
      context.drawImage(media, 0, 0, 1, 1);
      context.getImageData(0, 0, 1, 1);
      return true;
    } catch {
      // The failed draw tainted the probe canvas itself; a tainted canvas stays tainted, so replace it.
      probe.width = 0;
      probe = null;
      return false;
    }
  }

  /** Inspect actual bitmap texels. naturalWidth and naturalHeight can be density-corrected for srcset. */
  function bitmapOpacity(bitmap: ImageBitmap): Exclude<ImageOpacity, "pending"> {
    const { width, height } = bitmap;
    if (!width || !height || width * height > MAX_OPACITY_PIXELS) return "unverified";
    probe ??= doc.createElement("canvas");
    probe.width = width;
    probe.height = height;
    try {
      const context = probe.getContext("2d", { willReadFrequently: true });
      if (!context) return "unverified";
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return "transparent";
      return "opaque";
    } finally {
      probe.width = 1;
      probe.height = 1;
    }
  }

  async function checkOpacity(record: SourceRecord, check: OpacityCheck, attempt: Scope, view: Window): Promise<void> {
    const img = record.media as HTMLImageElement;
    let bitmap: ImageBitmap | undefined;
    let result: Exclude<ImageOpacity, "pending"> = "unverified";
    try {
      bitmap = await attempt.settle(view.createImageBitmap(img), {
        discard(late) {
          late.close();
        },
      });
      if (!attempt.disposed && imageIsCurrent(record)) result = bitmapOpacity(bitmap);
    } catch {
      // If pixels cannot be verified, the CSS material keeps the image's native composition.
    } finally {
      bitmap?.close();
      attempt.dispose();
      check.attempt = null;
      check.result = result;
      if (opacity.get(record) === check && imageIsCurrent(record)) events.changed(record, "image-opacity");
    }
  }

  function cancelFrames(record: SourceRecord): void {
    if (record.frameHandle !== null && record.media?.localName === "video") {
      (record.media as HTMLVideoElement).cancelVideoFrameCallback(record.frameHandle);
    }
    record.frameHandle = null;
  }

  function settleState(record: SourceRecord, state: SourceState, reason: string, cause: string): void {
    if (record.state === "disposed") return;
    record.state = state;
    record.reason = reason;
    record.version++;
    events.changed(record, cause);
  }

  /** Content is no longer valid: drop it at once, before any further frame can use it. */
  function invalidateRecord(record: SourceRecord, cause: string): void {
    if (record.state === "disposed") return;
    invalidations++;
    forgetOpacity(record);
    record.attempt?.dispose();
    record.attempt = null;
    cancelFrames(record);
    settleState(record, "pending", cause, cause);
  }

  function ready(record: SourceRecord, width: number, height: number, url: string): void {
    record.width = width;
    record.height = height;
    record.url = url;
    settleState(record, "ready", "ready", "ready");
  }

  async function acquireImage(record: SourceRecord, img: HTMLImageElement, attempt: Scope): Promise<void> {
    if (!img.getAttribute("src") && !img.getAttribute("srcset") && !img.closest("picture")?.querySelector("source")) {
      settleState(record, "error", "no-source", "no-source");
      return;
    }
    try {
      // A src, srcset, or <source> change is applied by the element later ("update the image data"; Chromium
      // reselects a <picture> source after more than one task), and decoding earlier would resolve with the
      // previous image. Unless a different image is already complete, wait for the element's own load or error;
      // a change that starts no new load (the same URL set again) is accepted after a short timeout. The CSS
      // material shows meanwhile, so nothing stale is ever drawn.
      const previous = record.url;
      await attempt.settle(
        new Promise<void>((resolve, reject) => {
          attempt.listen(attempt.signal, "abort", () => {
            reject(new Error("aborted"));
          });
          setTimeout(resolve, 0);
        }),
      );
      if (!img.complete || (previous && img.currentSrc === previous)) {
        await attempt.settle(
          new Promise<void>((resolve, reject) => {
            const timer = setTimeout(resolve, img.complete ? 1000 : 30_000);
            attempt.onDispose(() => {
              clearTimeout(timer);
            });
            attempt.listen(img, "load", () => {
              resolve();
            });
            attempt.listen(img, "error", () => {
              reject(new Error("load-failed"));
            });
            attempt.listen(attempt.signal, "abort", () => {
              reject(new Error("aborted"));
            });
          }),
        );
      }
      const selected = img.currentSrc;
      await attempt.settle(img.decode());
      if (!attempt.disposed && record.media === img && img.currentSrc !== selected) {
        acquire(record);
        return;
      }
    } catch (error) {
      if (isDisposedError(error) || attempt.disposed || record.media !== img) return;
      settleState(record, "error", "decode-failed", "error");
      return;
    }
    // A rebinding disposes this attempt; the check keeps a replaced image from ever being accepted.
    if (attempt.disposed || record.media !== img) return;
    if (!img.complete || img.naturalWidth === 0) {
      settleState(record, "error", "not-decoded", "error");
      return;
    }
    if (!originClean(img)) {
      settleState(record, "ineligible", "cross-origin", "ineligible");
      return;
    }
    ready(record, img.naturalWidth, img.naturalHeight, img.currentSrc);
  }

  async function acquireVideo(record: SourceRecord, video: HTMLVideoElement, attempt: Scope): Promise<void> {
    // 2 is HAVE_CURRENT_DATA: a frame is available.
    if (video.readyState < 2) {
      try {
        await attempt.settle(
          new Promise<void>((resolve, reject) => {
            attempt.listen(video, "loadeddata", () => {
              resolve();
            });
            attempt.listen(video, "error", () => {
              reject(new Error("media-error"));
            });
          }),
        );
      } catch (error) {
        if (isDisposedError(error) || attempt.disposed) return;
        settleState(record, "error", "media-error", "error");
        return;
      }
    }
    if (attempt.disposed) return;
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      settleState(record, "error", "no-video-frames", "error");
      return;
    }
    if (!originClean(video)) {
      settleState(record, "ineligible", "cross-origin", "ineligible");
      return;
    }
    ready(record, video.videoWidth, video.videoHeight, video.currentSrc);
  }

  function acquireCanvas(record: SourceRecord, canvas: HTMLCanvasElement): void {
    if (canvas.width === 0 || canvas.height === 0) {
      settleState(record, "pending", "empty-canvas", "pending");
      return;
    }
    if (!originClean(canvas)) {
      settleState(record, "ineligible", "tainted-canvas", "ineligible");
      return;
    }
    ready(record, canvas.width, canvas.height, "");
  }

  function acquireUniform(record: SourceRecord): void {
    const style = getComputedStyle(record.element);
    if (style.backgroundImage !== "none" || colorAlpha(style.backgroundColor) < 1) {
      // Gradients, images, and translucent colors need rasterization and are ineligible for the uniform path.
      record.kind = "unsupported";
      settleState(record, "ineligible", "not-uniform", "ineligible");
      return;
    }
    record.kind = "uniform";
    record.color = style.backgroundColor;
    ready(record, 0, 0, "");
  }

  /** Starts a new attempt; any previous one is disposed first. */
  function acquire(record: SourceRecord): void {
    if (record.state === "disposed") return;
    record.attempt?.dispose();
    const attempt = record.scope.child();
    record.attempt = attempt;
    const finish = (): void => {
      if (record.attempt === attempt) {
        record.attempt = null;
        attempt.dispose();
      }
    };
    const media = record.media;
    if (record.kind === "image" && media) void acquireImage(record, media as HTMLImageElement, attempt).finally(finish);
    else if (record.kind === "video" && media)
      void acquireVideo(record, media as HTMLVideoElement, attempt).finally(finish);
    else {
      if (record.kind === "canvas" && media) acquireCanvas(record, media as HTMLCanvasElement);
      else if (record.element.localName === "picture")
        settleState(record, "ineligible", "picture-without-image", "ineligible");
      else if (!media) acquireUniform(record);
      finish();
    }
  }

  /** Listens to the current media element in a fresh binding scope, so a rebinding can drop them all at once. */
  function wire(record: SourceRecord): void {
    const media = record.media;
    if (!media) return;
    const scope = record.scope.child();
    record.binding = scope;
    if (record.kind === "image") {
      // A load event means new pixels (a new src, a picture re-selection, or a reload).
      scope.listen(media, "load", () => {
        if (record.attempt) return;
        invalidateRecord(record, "load");
        acquire(record);
      });
      scope.listen(media, "error", () => {
        invalidateRecord(record, "error");
        settleState(record, "error", "load-failed", "error");
      });
    } else if (record.kind === "video") {
      for (const type of ["emptied", "loadstart"]) {
        scope.listen(media, type, () => {
          invalidateRecord(record, type);
          acquire(record);
        });
      }
      scope.listen(media, "error", () => {
        invalidateRecord(record, "error");
        settleState(record, "error", "media-error", "error");
      });
      scope.listen(media, "resize", () => {
        if (record.state === "ready")
          ready(record, (media as HTMLVideoElement).videoWidth, (media as HTMLVideoElement).videoHeight, record.url);
      });
      // A seek changes the shown frame even while paused.
      scope.listen(media, "seeked", () => {
        if (record.state !== "ready") return;
        record.version++;
        events.frame(record);
      });
      scope.listen(media, "pause", () => {
        cancelFrames(record);
      });
      scope.listen(media, "play", () => {
        if (record.framesWanted) arm(record);
      });
    } else if (record.kind === "canvas") {
      for (const type of ["contextlost", "contextrestored"]) {
        scope.listen(media, type, () => {
          invalidateRecord(record, type);
          acquire(record);
        });
      }
    }
  }

  function arm(record: SourceRecord): void {
    const video = record.media as HTMLVideoElement;
    if (record.frameHandle !== null || video.paused || video.ended || record.state !== "ready") return;
    if (typeof video.requestVideoFrameCallback !== "function") return;
    record.frameHandle = video.requestVideoFrameCallback(() => {
      record.frameHandle = null;
      if (record.state !== "ready" || !record.framesWanted) return;
      record.version++;
      events.frame(record);
      arm(record);
    });
  }

  /**
   * A declared `<picture>` whose `<img>` child was replaced, removed, or inserted keeps its record (identity and
   * id) with new media. The previous image is invalid at once: its acquisition attempt and listeners are disposed,
   * it leaves the lookup map, and its size is no longer observed. Returns false when the media did not change.
   */
  function rebind(record: SourceRecord): boolean {
    const next = pictureImage(record.element);
    const previous = record.media;
    if (next === previous) return false;
    invalidateRecord(record, next ? "picture-image-replaced" : "picture-image-removed");
    record.binding?.dispose();
    record.binding = null;
    if (previous && byMedia.get(previous) === record) byMedia.delete(previous);
    record.media = next;
    record.kind = next ? "image" : "unsupported";
    if (next) byMedia.set(next, record);
    collapsePictureImage(record);
    track(record, sizeTarget(record));
    wire(record);
    acquire(record);
    return true;
  }

  /**
   * A `<source>` child of a declared video changed. In the HTML media model this changes the declaration only: the
   * element keeps playing its selected media until it reloads (`load()`), which fires `emptied` and `loadstart`
   * (handled in `wire`). The pixels are still current, so the record keeps its version. If the element was already
   * reset in this task (a `load()` call next to the change), the content is invalid now, before any frame.
   */
  function videoDeclarationChanged(record: SourceRecord, cause: string): void {
    if (record.state !== "ready") return;
    if ((record.media as HTMLVideoElement).readyState < HAVE_CURRENT_DATA) {
      invalidateRecord(record, cause);
      acquire(record);
    } else record.reason = "source-declaration-changed";
  }

  function release(record: SourceRecord, cause: string): void {
    if (record.state === "disposed") return;
    invalidations++;
    cancelFrames(record);
    forgetOpacity(record);
    records.delete(record.element);
    if (record.media && byMedia.get(record.media) === record) byMedia.delete(record.media);
    record.attempt = null;
    record.binding = null;
    record.state = "disposed";
    record.reason = cause;
    record.version++;
    try {
      track(record, null);
    } finally {
      try {
        record.scope.dispose();
      } finally {
        events.changed(record, cause);
      }
    }
  }

  /** Keep one identity when a Background picture and its image both carry the declaration. */
  function collapsePictureImage(record: SourceRecord): void {
    const media = record.media;
    if (!media || backgroundPictureOf(media) !== record.element) return;
    const duplicate = records.get(media);
    if (duplicate) release(duplicate, "picture-source-preferred");
    byMedia.set(media, record);
  }

  function refreshImage(record: SourceRecord): boolean {
    if (record.state !== "ready" || imageIsCurrent(record)) return false;
    invalidateRecord(record, "image-selection");
    acquire(record);
    return true;
  }

  const registry: SourceRegistry = {
    register(element) {
      const picture = backgroundPictureOf(element);
      if (picture?.hasAttribute(sourceAttribute)) return registry.register(picture);
      const existing = records.get(element);
      if (existing) return existing;
      const { kind, media } = kindOf(element);
      const record: SourceRecord = {
        id: nextId++,
        element,
        media,
        kind,
        state: "pending",
        version: 0,
        reason: "registered",
        width: 0,
        height: 0,
        url: "",
        color: "",
        framesWanted: false,
        scope: createScope(),
        binding: null,
        observed: null,
        attempt: null,
        frameHandle: null,
      };
      records.set(element, record);
      if (media) byMedia.set(media, record);
      collapsePictureImage(record);
      track(record, sizeTarget(record));
      wire(record);
      acquire(record);
      return record;
    },
    unregister(element, cause) {
      const record = records.get(element);
      if (record) release(record, cause);
    },
    get: (element) => records.get(element),
    lookup: (element) => records.get(element) ?? byMedia.get(element),
    byId(id) {
      for (const record of records.values()) if (record.id === id) return record;
      return undefined;
    },
    all: () => [...records.values()],
    isBackgroundImage(record) {
      const el = record.element;
      return (
        ((el.localName === "img" || el.localName === "picture") && isBackgroundMedia(el)) ||
        backgroundPictureOf(el) !== null
      );
    },
    imageIsCurrent,
    imageOpacity(record) {
      if (!imageIsCurrent(record)) return "unverified";
      const existing = opacity.get(record);
      if (existing) return existing.result;
      const view = doc.defaultView;
      const canCheck =
        typeof view?.createImageBitmap === "function" &&
        record.width * record.height <= MAX_OPACITY_PIXELS &&
        staticRaster(record.url);
      const attempt = canCheck ? record.scope.child() : null;
      const check: OpacityCheck = { attempt, result: attempt ? "pending" : "unverified" };
      opacity.set(record, check);
      if (attempt && view) void checkOpacity(record, check, attempt, view);
      return check.result;
    },
    refreshImages() {
      for (const record of opacity.keys()) refreshImage(record);
    },
    attributeChanged(target, name) {
      const record = records.get(target) ?? byMedia.get(target);
      if (record) {
        const relevant =
          record.kind === "image"
            ? IMAGE_ATTRIBUTES.has(name)
            : record.kind === "video"
              ? VIDEO_ATTRIBUTES.has(name)
              : record.kind === "canvas"
                ? name === "width" || name === "height"
                : false;
        // `style` and `class` are presentation, not content: the controller re-measures the dependent surfaces and
        // calls presentationChanged(), which re-reads a uniform color without a version change when it is the same.
        if (!relevant) return;
        invalidateRecord(record, `attribute:${name}`);
        // A video attempt waits for the media element's own loadeddata after the reload the change started.
        acquire(record);
        return;
      }
      if (target.localName === "source" && SOURCE_CHILD_ATTRIBUTES.has(name) && target.parentElement) {
        const parent = target.parentElement;
        const owner = records.get(parent) ?? (parent.localName === "picture" ? lookupPicture(parent) : undefined);
        // A picture reselects its image when a <source> changes; a video does not (see videoDeclarationChanged).
        if (owner?.kind === "image") {
          invalidateRecord(owner, `source:${name}`);
          acquire(owner);
        } else if (owner?.kind === "video") videoDeclarationChanged(owner, `source:${name}`);
      }
    },
    childrenChanged(target) {
      if (target.localName === "picture") {
        const owner = lookupPicture(target);
        if (!owner) return;
        // The <img> itself changed: rebind. Otherwise <source> children changed and the image reselects.
        if (owner.element === target && rebind(owner)) return;
        if (owner.kind === "image") {
          invalidateRecord(owner, "picture-children");
          acquire(owner);
        }
        return;
      }
      const record = records.get(target);
      if (record?.kind === "video") videoDeclarationChanged(record, "video-children");
    },
    presentationChanged(record) {
      collapsePictureImage(record);
      if (opacity.has(record)) return refreshImage(record);
      if (record.state === "disposed" || record.media || record.element.localName === "picture") return false;
      const style = getComputedStyle(record.element);
      const uniform = style.backgroundImage === "none" && colorAlpha(style.backgroundColor) >= 1;
      const same = uniform
        ? record.kind === "uniform" && record.state === "ready" && record.color === style.backgroundColor
        : record.kind === "unsupported" && record.state === "ineligible";
      if (same) return false;
      invalidateRecord(record, "presentation");
      acquire(record);
      return true;
    },
    invalidate(element, cause) {
      const record = records.get(element) ?? byMedia.get(element);
      if (!record || record.state === "disposed") return false;
      if (record.kind === "canvas" && record.state === "ready") {
        // Canvas drawing replaces pixels in place: same validity, new version, no fallback flash.
        invalidations++;
        const canvas = record.media as HTMLCanvasElement;
        if (canvas.width !== record.width || canvas.height !== record.height) {
          invalidateRecord(record, cause);
          acquire(record);
          return true;
        }
        // Drawing a cross-origin image without CORS approval taints a canvas for good: check before every use.
        if (!originClean(canvas)) {
          invalidateRecord(record, cause);
          settleState(record, "ineligible", "tainted-canvas", "ineligible");
          return true;
        }
        record.version++;
        events.frame(record);
        return true;
      }
      invalidateRecord(record, cause);
      acquire(record);
      return true;
    },
    checkConnected() {
      let released = 0;
      for (const record of [...records.values()]) {
        if (!record.element.isConnected) {
          release(record, "removed");
          released++;
        }
      }
      return released;
    },
    setFramesWanted(record, wanted) {
      if (record.kind !== "video") return;
      record.framesWanted = wanted;
      if (wanted) arm(record);
      else cancelFrames(record);
    },
    get invalidations() {
      return invalidations;
    },
    get resources() {
      let count = probe ? 1 : 0;
      for (const record of records.values()) {
        if (record.attempt) count++;
        if (opacity.get(record)?.attempt) count++;
        if (record.frameHandle !== null) count++;
      }
      return count;
    },
    dispose() {
      const errors: unknown[] = [];
      for (const record of [...records.values()]) {
        try {
          release(record, "stopped");
        } catch (error) {
          errors.push(error);
        }
      }
      if (probe) {
        probe.width = 0;
        probe.height = 0;
        probe = null;
      }
      if (errors.length) throw new AggregateError(errors, "One or more backdrop sources failed to release.");
    },
  };

  function lookupPicture(picture: Element): SourceRecord | undefined {
    const record = records.get(picture);
    if (record) return record;
    const img = pictureImage(picture);
    return img ? records.get(img) : undefined;
  }

  return registry;
}

export function sourceInfo(record: SourceRecord): SourceInfo {
  return {
    id: record.id,
    element: record.element,
    kind: record.kind,
    state: record.state,
    version: record.version,
    reason: record.reason,
    width: record.width,
    height: record.height,
    url: record.url,
  };
}
