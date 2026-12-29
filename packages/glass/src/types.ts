// Public types of @abgin/glass (ARCHITECTURE.md section 6.4, BUILD_AND_DISTRIBUTION.md section 8). This module
// has no runtime code; the loader, the engine, and backends all import their contracts from here.

import type { Quality } from "@abgin/core/config";
import type { QualityLevel } from "./governor.ts";
import type { OpticalParameters, OpticalQuality } from "./optics.ts";
import type { ShapeKind } from "./shape.ts";
import type { TextField } from "./text-field.ts";
import type { SpringParameters } from "@abgin/core/motion";

export type { QualityLevel } from "./governor.ts";
export type { OpticalParameters, OpticalQuality } from "./optics.ts";
export type { ShapeKind } from "./shape.ts";
export type { TextField } from "./text-field.ts";
export type { SpringParameters } from "@abgin/core/motion";

/**
 * `text`: the surface is drawn in the shape of its own letters (display text, D-112); the other roles are drawn in the
 * shape of their box.
 */
export type SurfaceRole = "bar" | "control" | "overlay" | "container" | "text";

/** One entry of `@abgin/css/surfaces.json`, which callers pass in; the engine never imports CSS. */
export interface SurfaceManifestEntry {
  readonly selector: string;
  readonly role: SurfaceRole;
  /** `false`: a native control without child elements; its material is CSS in every quality (D-90). */
  readonly layer?: boolean;
  /** `false`: no style draws it by its role; the engine still bends its rim in pure glass (D-131). */
  readonly look?: boolean;
}

export interface SurfaceManifest {
  readonly version: 1;
  readonly surfaces: readonly SurfaceManifestEntry[];
}

/** Backdrop classes (RENDERING_STRATEGY.md section 4). */
export type BackdropClass = "B0" | "B1" | "B2";

export interface Classification {
  readonly class: BackdropClass;
  /** Why the class was chosen, for diagnostics (for example `declared-source`, `mixed`, `source-pending`). */
  readonly reason: string;
  /** The declared source under the surface (B1), or a pending or ineligible one that kept it at B0. */
  readonly sourceId?: number;
  /** The uniform background color (B2), as computed by the browser. */
  readonly color?: string;
  /** True when the B2 color comes from a declared uniform source rather than from the sampled page. */
  readonly declared?: boolean;
}

export type SourceKind = "image" | "video" | "canvas" | "uniform" | "unsupported";

/**
 * `pending`: loading or being validated; `ready`: pixels (or a color) are usable; `error`: the media failed to
 * load or decode; `ineligible`: usable pixels can never be obtained (cross-origin without CORS approval, a
 * tainted canvas, or an unsupported element); `disposed`: released.
 */
export type SourceState = "pending" | "ready" | "error" | "ineligible" | "disposed";

export interface SourceInfo {
  /** Identity: stable while the element stays registered. */
  readonly id: number;
  readonly element: Element;
  readonly kind: SourceKind;
  readonly state: SourceState;
  /** Content version: increases whenever the pixels behind the same identity change or become invalid. */
  readonly version: number;
  readonly reason: string;
  /** Intrinsic pixel size (0 while unknown). */
  readonly width: number;
  readonly height: number;
  /** The resolved media URL for images and video (`currentSrc`), empty otherwise. */
  readonly url: string;
}

/**
 * `layer`: rendered by the backend into an engine-owned layer; `group`: drawn with the other members of its glass
 * group on the group's shared layer (D-76); `css`: the CSS material only.
 */
export type RenderPath = "css" | "layer" | "group";

/** Relationship of a surface to its source while the page scrolls (D-54). */
export type ScrollRelation = "together" | "independent" | "unknown";

export interface SurfaceInfo {
  readonly element: HTMLElement;
  readonly role: SurfaceRole;
  /** True while CSS draws the glass material (computed `backdrop-filter` is not `none`, D-56). */
  readonly materialActive: boolean;
  readonly quality: Quality;
  readonly visible: boolean;
  readonly classification: Classification | null;
  readonly scroll: ScrollRelation;
  readonly path: RenderPath;
  /** Why the path was chosen (for example `layer`, `backdrop-b0`, `scroll-independent`, `quality-lite`). */
  readonly pathReason: string;
  /**
   * On the `css` path: the browser bends the backdrop through an SVG filter the engine made for the surface's shape and
   * optics (the filter path, D-131). Blink only.
   */
  readonly refracted: boolean;
  /** Border-box rectangle in viewport CSS pixels at the last measurement. */
  readonly rect: Readonly<{ x: number; y: number; width: number; height: number }>;
  /** Geometry (D-76): the shape kind, the corner exponent, and the morph progress in use (1 when not morphing). */
  readonly shape: Readonly<{ kind: ShapeKind; exponent: number; morph: number }>;
  /** Name of the glass group the surface belongs to (`""` for an unnamed group), or `null`. */
  readonly group: string | null;
  /** Viewport px per CSS px of the surface (transforms, `scale`, and `zoom`, its ancestors' included; D-78). */
  readonly scale: Readonly<{ x: number; y: number }>;
}

// Motion (D-79).

export type MotionPreset = "snappy" | "smooth" | "bouncy";
/** A spring preset, or parameters that replace those of the surface's tokens. */
export type MotionSpring = MotionPreset | Partial<SpringParameters>;

export interface MotionTargets {
  /** Displacement in CSS px: physical (`x` to the right, `y` down), or along the inline axis of the surface. */
  readonly x?: number;
  readonly y?: number;
  readonly inline?: number;
  /** Scale of the element, 0.05 to 8 (1: its own size). */
  readonly scale?: number;
  /** Morph progress, 0 to 1 (surfaces with `data-glass-morph`). */
  readonly morph?: number;
}

export interface MotionAnimateOptions {
  readonly spring?: MotionSpring;
  /** Initial velocity, in units per second; by default the current one. */
  readonly velocity?: number;
  /** Ends on the target at once. Reduced motion always does. */
  readonly instant?: boolean;
}

export interface MotionInfo {
  readonly enabled: boolean;
  readonly reduced: boolean;
  /** The engine drives this surface's motion (glass above `lite`, a ready backend, motion enabled). */
  readonly managed: boolean;
  readonly moving: boolean;
  readonly pressed: boolean;
  readonly hovered: boolean;
  readonly focused: boolean;
  readonly dragging: boolean;
  /**
   * The author animates `translate` or `scale` of the element: the engine applies movement targets at once instead of
   * animating them (D-82). Known once the engine has been asked to move it.
   */
  readonly conflict: "transition" | "animation" | null;
  readonly press: number;
  readonly glow: number;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  /** Animated morph progress, or `null` when the token applies. */
  readonly morph: number | null;
  readonly velocity: Readonly<{ x: number; y: number; scale: number }>;
}

export interface MotionSummary {
  /** Surfaces whose motion the engine drives, and those pressed now. */
  readonly managed: number;
  readonly pressed: number;
  /** The document's input listeners are installed (one set, once a surface is managed). */
  readonly listening: boolean;
  /** Targets and channels moving now; updates run since start, and their CPU time. */
  readonly targets: number;
  readonly channels: number;
  readonly updates: number;
  readonly lastUpdateMs: number;
  readonly maxUpdateMs: number;
}

/** Programmatic motion. Every call is a no-op for elements that are not managed surfaces. */
export interface MotionController {
  /**
   * Moves a surface with springs; calls retarget running motion without a jump. Resolves `true` when every channel came
   * to rest on its target and `false` when one was retargeted, cancelled, or not possible.
   */
  animate(element: Element, targets: MotionTargets, options?: MotionAnimateOptions): Promise<boolean>;
  /** Animates the merge distance of a glass group (0 to 128 CSS px); a change of the token retargets it. */
  merge(group: Element, distance: number, options?: MotionAnimateOptions): Promise<boolean>;
  /** Shows or releases the pressed state. */
  press(element: Element, pressed: boolean): void;
  /** Shows the response to an activation: a short press. */
  pulse(element: Element): void;
  /**
   * Ends input and motion of a surface or group (of all of them without one): movement and presses at rest, morphs and
   * merge distances on their targets.
   */
  cancel(element?: Element): void;
  inspect(element: Element): MotionInfo | null;
  stats(): MotionSummary;
}

export interface GlassStats {
  readonly surfaces: number;
  readonly layered: number;
  readonly visible: number;
  readonly dirty: number;
  readonly sources: number;
  /** Surfaces drawn on a glass group's shared layer, and the shared layers in the document (D-76). */
  readonly grouped: number;
  readonly groups: number;
  /** Scene update passes run since start. */
  readonly passes: number;
  /** Animation frames (or hidden-page tasks) the engine requested since start. */
  readonly framesRequested: number;
  /** Source invalidations (content changes, removals, failures) since start. */
  readonly invalidations: number;
  /** Engine-owned layer elements currently in the document. */
  readonly layers: number;
  /** Layers put back after a framework or morphing library removed them. */
  readonly layerReinsertions: number;
  readonly backend: Readonly<{ name: string; state: BackendState; resources: number; error: string }>;
  /**
   * The level of surfaces with quality `auto` (D-84), how often it changed, and why it is what it is: `initial`, `cpu` or
   * `gpu` (too slow), or `recovery`.
   */
  readonly adaptive: Readonly<{ level: QualityLevel; changes: number; reason: string }>;
  readonly lastPassMs: number;
  readonly maxPassMs: number;
}

export type BackendState = "none" | "loading" | "ready" | "failed" | "lost";

export interface GlassOptions {
  /** Surface selectors and roles, normally `@abgin/css/surfaces.json`. */
  readonly surfaces: readonly SurfaceManifestEntry[];
  /** Document to manage; the global document by default. */
  readonly document?: Document;
  /** Upper bound for the tier the engine may select; the DOM attribute still applies below it. */
  readonly maxQuality?: Quality;
  /** Class and attribute prefix; by default the prefix the loaded CSS declares (`--ab-prefix`). */
  readonly prefix?: string;
  /** Rendering backend above the CSS tier. Without one, every surface keeps the CSS material. */
  readonly backend?: BackendDescriptor;
  /** Milliseconds before unused backend resources are released (provisional 2000, D-60). */
  readonly gracePeriod?: number;
  /**
   * The filter path (D-131): surfaces the WebGL backend does not draw bend their backdrop through an SVG filter, where
   * the browser draws one in `backdrop-filter` (Blink). `true` by default.
   */
  readonly refraction?: boolean;
}

export interface GlassController {
  /** Registers a surface with an explicit role; a no-op for an element that is already attached. */
  attach(element: HTMLElement, role: SurfaceRole): void;
  /** Unregisters an element attached with `attach()` and releases its layer. */
  detach(element: HTMLElement): void;
  /** Adds a shadow root (shadow roots are not observed automatically). Idempotent. */
  observe(root: ShadowRoot): void;
  /**
   * Marks a declared source's pixels as changed. Required for canvas sources after drawing (the engine cannot
   * observe canvas drawing); dependent layers are redrawn synchronously, in the same task.
   */
  invalidateSource(element: Element): void;
  /**
   * Re-measures the surfaces inside `element` and the surfaces over declared sources inside it (every surface
   * without an argument) in the next frame, hiding their layers until they are redrawn. Source content is not
   * re-acquired. Needed after geometry changes the engine cannot observe: CSSOM rule edits (`insertRule`,
   * `replaceSync`, `adoptedStyleSheets`), Web Animations started from script, and pseudo-class changes (`:hover`,
   * `:has()`) that move a source without a transition.
   */
  refresh(element?: Element): void;
  /**
   * Sets the morph progress of a surface (D-76): 0 shows its morph origin shape (`--ab-glass-morph-*` tokens), 1
   * its own shape, values in between interpolate every shape parameter. The progress is clamped to 0..1; `null`
   * returns to the `--ab-glass-morph-progress` token. Changes no DOM and causes no re-measurement: the surface is
   * redrawn in the next frame. Deterministic: the shape depends only on the endpoints and the progress. Without an
   * engine layer (standard, `lite`, fallbacks) the surface shows its own shape.
   */
  morph(element: Element, progress: number | null): void;
  /** Spring motion: programmatic animation and its diagnostics (D-79). */
  readonly motion: MotionController;
  /** The engine's view of a registered surface, or `null`. */
  inspect(element: Element): SurfaceInfo | null;
  sources(): readonly SourceInfo[];
  stats(): GlassStats;
  readonly stopped: boolean;
  /** Disconnects observers, removes listeners and layers, and releases every resource. Idempotent. */
  stop(): void;
}

/**
 * States of the glass loader (BUILD_AND_DISTRIBUTION.md section 8). `closed` is final: a closed loader never
 * imports or starts an engine again, even when an import or start that began earlier completes later.
 */
export type GlassLoaderState = "idle" | "loading" | "running" | "closed";

export interface GlassLoader {
  readonly state: GlassLoaderState;
  /** The running engine's controller, or `null`. */
  readonly controller: GlassController | null;
  /** Re-evaluates the load conditions; resolves when the result is applied. */
  update(): Promise<void>;
  /** Stops the engine at once and closes the loader for good. Idempotent. */
  close(): void;
}

// Internal rendering backend contract (RENDERING_STRATEGY.md section 7).

/** A declared source as a backend sees it: only `ready` image, video, and canvas sources are passed. */
export interface BackendSource {
  readonly id: number;
  readonly kind: "image" | "video" | "canvas";
  readonly element: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
  readonly version: number;
  readonly width: number;
  readonly height: number;
}

/** A rectangle in source pixels (the part of the source behind a surface). */
export interface SourceRegion {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** One shape of a layer (D-76): a surface, or a member of a glass group. */
export interface BackendShape {
  /** The surface's id; per-surface state (adaptation) is kept per shape. */
  readonly id: number;
  readonly element: HTMLElement;
  /** Center x, center y, half width, half height in layer device pixels. */
  readonly box: readonly [number, number, number, number];
  /** Corner radii in layer device pixels: top-left, top-right, bottom-right, bottom-left. */
  readonly radii: readonly [number, number, number, number];
  /** Corner exponent: 2 for circular corners, 4 for the squircle (shape.ts). */
  readonly exponent: number;
  /** The surface's border box in source pixels (adaptation reads the backdrop under it). */
  readonly region: SourceRegion;
  readonly fill: string;
  readonly designFill: string;
  readonly labelColor: string;
  /** The surface's own tokens: tint, dimming, adaptivity, and the contrast target are per shape. */
  readonly optics: OpticalParameters;
  /** Light response to hover, press, and focus, 0 to 1 (D-79); 0 when absent. */
  readonly glow?: number;
}

export interface BackendSurface {
  readonly id: number;
  readonly element: HTMLElement;
  /** Engine-owned canvas covering the surface's border box (a group's members and junctions); the backend draws into it. */
  readonly layer: HTMLCanvasElement;
  /** Layer size in device pixels. */
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  readonly source: BackendSource;
  readonly region: SourceRegion;
  /** The surface's fill as CSS draws it (computed background color, legibility floor included). */
  readonly fill: string;
  // Optical rendering inputs (D-74). Backends use the fields relevant to their render path.
  /** The visible part of the source image (object-fit and the media's content box applied), in source pixels. */
  readonly visible: SourceRegion;
  /** Device pixels per CSS px of the surface: the device pixel ratio times the surface's scale (D-78). */
  readonly dpr: number;
  /** Corner radii in the surface's CSS px (top-left, top-right, bottom-right, bottom-left), reduced as CSS does. */
  readonly radii: readonly [number, number, number, number];
  /** Resolved optical quality (`auto` is `balanced`). */
  readonly quality: OpticalQuality;
  /** Optical and material parameters from the surface's tokens, clamped to their ranges (lengths in CSS px). */
  readonly optics: OpticalParameters;
  /** Design fill without the legibility floor (`--ab-private-glass-fill`); `fill` when unavailable. */
  readonly designFill: string;
  /** Computed label color; the per-pixel legibility floor is measured against it (D-58). */
  readonly labelColor: string;
  // Surface and group shape inputs (D-76).
  /** The shapes drawn into the layer: one for a surface, the members for a glass group (at most 16). */
  readonly shapes?: readonly BackendShape[];
  /** Smooth-union constants in device pixels (shape.ts, `mergeConstants`); `k` 0 for a plain union. */
  readonly merge?: Readonly<{ k: number; p: number }>;
  /** The pointer over the layer, in layer device pixels, and the radius of its light (D-79). */
  readonly pointer?: Readonly<{ x: number; y: number; radius: number }>;
  /** A `text` surface: the distance field of its letters, which replaces `shapes` (D-112). */
  readonly text?: TextField;
}

export interface BackendHost {
  /** Called by the backend when its context or device is lost; the engine falls back to the CSS material. */
  lost(reason: string): void;
  /**
   * Asks the engine to draw the layers of a source again in the same task, for example when an asynchronous
   * readback finished after the last render (D-75). Optional for hosts.
   */
  redraw?(sourceId: number): void;
  /** Whether surfaces belong to a group that may merge (D-76), so the backend can prepare for it in `init()`. */
  readonly groups?: boolean;
}

export interface RenderBackend {
  readonly name: string;
  /**
   * Whether `render()` draws several `shapes` and `merge` now (D-76); without it the engine gives every surface its
   * own layer.
   */
  readonly shapes?: boolean;
  /** Makes `shapes` true, for example by compiling a larger program. Called once, when a group first needs it. */
  prepareShapes?(): Promise<void>;
  /** Live backend resources (contexts, textures, per-layer contexts), for leak tests. */
  readonly resources: number;
  /**
   * Renders submitted to the GPU that it has not finished; must not wait. A backend that reports it takes part in
   * adaptive quality (D-84); without it the level of `auto` surfaces never changes.
   */
  backlog?(): number;
  /** Creates resources; may reject, in which case the engine keeps the CSS material. */
  init(host: BackendHost): Promise<void>;
  /** Draws the given surfaces. Only called with surfaces whose source is ready. */
  render(surfaces: readonly BackendSurface[]): void;
  /** Forgets everything derived from a source (textures, cached frames). */
  releaseSource(sourceId: number): void;
  /** Forgets a surface; its layer is removed by the engine. */
  removeSurface(surfaceId: number): void;
  /** Releases every resource. Idempotent. */
  dispose(): void;
}

export interface BackendDescriptor {
  readonly name: string;
  /** Cheap capability check that creates no context (for example API presence). */
  supported(): boolean;
  /** Loads the backend module lazily. */
  load(): Promise<() => RenderBackend>;
}
