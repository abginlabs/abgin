// Glass controller: the surface registry and scene engine (BUILD_AND_DISTRIBUTION.md section 8, D-46, D-56,
// D-63, D-64). One observer set per document; mutation records and events only mark work as pending, and one
// pass per frame (the core frame scheduler; a task while the page is hidden) processes it. The cost of a pass is
// proportional to the inserted subtrees and the registered surfaces, never to the document size.
//
// A surface is upgraded to an engine layer only while CSS draws its glass material (D-56), its quality is above
// `lite`, it is visible, its backdrop is a ready declared source (B1) that it lies over completely, its scroll
// relationship to that source keeps them aligned (D-54), and a backend is ready. Every other surface keeps the
// CSS material. Layers drawn from a source are removed synchronously when the source becomes invalid.
//
// Geometry (D-76): every layer draws shapes (shape.ts). A surface's shape is its border box with its computed
// radii and corner exponent, or, while it morphs, an interpolation from its morph origin shape. The members of a
// glass group (`data-glass-group`) that would each get a layer over the same source are drawn together on one
// shared layer on the group element, as one smooth union; their CSS material is hidden meanwhile
// (`data-abgin-shared`), and shown again before they are measured.
//
// Coordinates (D-78): rectangles and shapes are in viewport CSS px, as the DOM reports them (transforms and zoom
// included); lengths of computed styles are in the element's own CSS px and are multiplied by its scale; layers are
// styled in the own CSS px of the element they are in, and drawn in device px.
//
// Motion (D-79): the motion scene (motion-scene.ts) advances its springs at the start of a pass; the pass then draws
// what changed in the same frame. A frame is requested only while something moves.
//
// Layout (D-81): anything on the page can move a surface without touching it (inserted content, a sibling's size, a
// loaded image). After any change, the position of every surface relative to its source is compared with the one it was
// measured at; only a surface that moved is measured again. The comparison reads rectangles and requests no frame.
//
// Quality (D-84): `lite`, `balanced`, and `ultra` are what the document says. `auto` is `balanced`, and lower while
// drawing it takes more than its frames allow (governor.ts): samples are taken from frames that are drawn anyway.

import { MEDIA, readPrefix, resolve, type Quality } from "@abgin/core/config";
import { createScope, isDisposedError, LifecycleDisposedError, type Scope } from "@abgin/core/lifecycle";
import { createFrameScheduler } from "@abgin/core/scheduler";
import { backgroundSceneOf } from "./background.ts";
import type { Refraction, RefractionInput } from "./refraction.ts";
import { createGovernor } from "./governor.ts";
import {
  classify,
  createSampleCache,
  MISSED,
  NOT_IN_VIEWPORT,
  overSource,
  type SampleEvidence,
  type SampleReuse,
} from "./classify.ts";
import {
  containsFlat,
  FITS_ATTRIBUTE,
  HOSTLESS,
  isElement,
  isLayer,
  LAYER_ATTRIBUTE,
  MOTION_ATTRIBUTE,
  names,
  parentOf,
  prefixSelector,
  SHARED_ATTRIBUTE,
} from "./dom.ts";
import {
  animatesGeometry,
  animationMovesOthers,
  EMPTY_RECT,
  intersect,
  isUsableRect,
  keyframesMove,
  movesGeometry,
  movesOthers,
  regionInSource,
  scaleAgrees,
  SCROLLING,
  scrollRelation,
  STATE_COLOR_MIX,
  toRect,
  UNIT_SCALE,
  type ElementScale,
  type Rect,
} from "./geometry.ts";
import {
  castShadow,
  createLayer,
  ensureAttached,
  fadeIn,
  type Layer,
  placeLayer,
  placeLayerAt,
  removeLayer,
  resumeLayer,
  suspendLayer,
} from "./layers.ts";
import { MOTION_OFF, readMotion, type MotionConfig } from "./motion-config.ts";
import { createLazyMotionScene } from "./motion-loader.ts";
import type { MotionGroup, MotionSceneHost, MotionSurface } from "./motion-scene.ts";
import {
  DEFAULT_OPTICS,
  readCorners,
  readOpticsTokens,
  readRadii,
  resolveQuality,
  type OpticalParameters,
  type OpticalQuality,
  type OpticsReading,
  type Radii,
} from "./optics.ts";
import {
  boxShape,
  CIRCULAR,
  deformShape,
  interpolateShape,
  MAX_SHAPES,
  mergeConstants,
  SHAPE_KINDS,
  shapeField,
  SQUIRCLE,
  type Deformation,
  type Merge,
  type Shape,
  type ShapeKind,
} from "./shape.ts";
import { createSourceRegistry, sourceInfo, type SourceRecord } from "./sources.ts";
import type { Glyphs, TextField } from "./text-field.ts";
import type {
  BackendDescriptor,
  BackendShape,
  BackendState,
  BackendSurface,
  Classification,
  GlassController,
  GlassOptions,
  GlassStats,
  RenderBackend,
  RenderPath,
  ScrollRelation,
  SourceRegion,
  SurfaceInfo,
  SurfaceRole,
} from "./types.ts";

/** Surfaces within one screen of what people see are prepared, and keep their layers when they are scrolled away. */
const NEAR = "100%";
/** Why a surface shows the CSS material only until something has loaded. */
const LOADING = /(?:^|:)(?:backend|source|text)-loading$/;
/** The most device pixels per CSS pixel a surface is drawn with, except in `ultra`. */
const MAX_DENSITY = 2;

export interface ControllerHooks {
  /**
   * Whether any registered surface could use the engine (CSS material active, quality above `lite`, no reduced
   * transparency). Reported after a pass when it changes; the loader stops the engine when it is false.
   */
  onDemand?(demand: boolean): void;
  /** Called once when the controller stops, however `stop()` was reached. */
  onStop?(): void;
}

interface SurfaceRecord extends MotionSurface {
  readonly id: number;
  readonly element: HTMLElement;
  role: SurfaceRole;
  /** A container of the manifest, observed for the filter path only: never a layer, a group member or a demand. */
  rimOnly: boolean;
  materialActive: boolean;
  quality: Quality;
  reducedTransparency: boolean;
  /** On the screen or within one screen of it: it is prepared there, and keeps its layer. */
  visible: boolean;
  /** Any of it is on the screen. */
  onScreen: boolean;
  /**
   * Prepared before it is on the screen, where nothing can be hit: its layer is drawn over the source it lies over, and
   * stays hidden until the samples confirm that source (D-117).
   */
  ahead: boolean;
  /** Only a part of it was on the screen when it was measured. */
  partial: boolean;
  /** People have seen the CSS material while the engine or the source loaded: the layer fades in over it. */
  waited: boolean;
  rect: Rect;
  /** Where the surface was when it was measured (D-81), and what made its backdrop unknown then. */
  place: Place | null;
  blocker: Element | null;
  /** Samples of the last measurement, for the next one if the surface moves in every frame (D-83). */
  evidence: SampleEvidence | null;
  /** The pass found the surface moved in an ongoing layout change: nothing else about it is known to have changed. */
  followed: boolean;
  /** Samples of earlier passes were used: the surface is sampled completely in the first pass in which it rests. */
  unsettled: boolean;
  /** Viewport px per own CSS px (D-78), and per CSS px of the element's `translate`. */
  scale: ElementScale;
  translation: Readonly<{ x: number; y: number }>;
  borderLeft: number;
  borderTop: number;
  /** Computed `position`. */
  position: string;
  dpr: number;
  fill: string;
  classification: Classification | null;
  scroll: ScrollRelation;
  transformsOk: boolean;
  /** The computed corners are within the geometry the GPU tiers draw exactly (D-77). */
  cornersOk: boolean;
  /** A CSS transition of the surface itself is running: its fill is not settled (D-61). */
  transitioning: boolean;
  /** A running animation of an ancestor of the surface, or of the source or its ancestors, can move either one. */
  geometryAnimating: boolean;
  source: SourceRecord | null;
  region: SourceRegion | null;
  /** Optical sampling is clamped to this visible region, in source pixels. */
  visibleRegion: SourceRegion | null;
  /** `materialKey()` of the last measurement. */
  material: string;
  radii: Radii;
  opticalQuality: OpticalQuality;
  optics: OpticalParameters;
  opticsReading: OpticsReading | null;
  designFill: string;
  labelColor: string;
  path: RenderPath;
  pathReason: string;
  layer: Layer | null;
  renderedVersion: number;
  needsMeasure: boolean;
  /** The surface is a scroll container, and it has something to scroll (D-96). */
  scroller: boolean;
  scrolls: boolean;
  /** The engine moved the element: its box and its place over the source are read again, nothing else. */
  needsGeometry: boolean;
  needsRender: boolean;
  // Motion (D-79).
  /**
   * A hover or press color transition is running on a drawn surface: the engine shows its own response and ignores it.
   * `quietRead`: the surface was measured meanwhile, so its colors are read again when it ends.
   */
  quiet: boolean;
  quietRead: boolean;
  motion: MotionConfig;
  deformation: Deformation | null;
  /** The parts of its CSS shadow that lie outside the box; they follow a deformed shape. */
  shadow: string;
  glow: number;
  pointer: Readonly<{ x: number; y: number }> | null;
  /** Viewport px the layer extends beyond the border box on every side, for a deformed shape. */
  pad: number;
  // Geometry (D-76).
  /** Corner exponent from `--ab-glass-corner-smoothing`. */
  exponent: number;
  /** Morph origin from `data-glass-morph` and the `--ab-glass-morph-*` tokens, or `null`. */
  morph: MorphInputs | null;
  /** `--ab-glass-morph-progress`; `morph()` overrides it. */
  morphProgress: number;
  morphOverride: number | null;
  /** The surface's own shape and the shape drawn now, in border-box CSS px. */
  rest: Shape;
  shape: Shape;
  /** The glass group the surface belongs to (nearest `data-glass-group` ancestor), or `null`. */
  group: GroupRecord | null;
  /** `data-glass-merge="off"`: drawn on its own layer even in a group. */
  mergeOff: boolean;
  /** `data-abgin-shared` is set: the engine draws this surface's material and its CSS material is hidden. */
  shared: boolean;
  // Text (D-112).
  /** A `text` surface's letters at the last measurement; `null` when they cannot be drawn (or for other roles). */
  glyphs: Glyphs | null;
  /** The distance field last made from them, for the layer's size. */
  field: TextField | null;
  // Filter path (D-131).
  /** The box, corners and optics of the last measurement, when the surface can be refracted by a filter. */
  refraction: RefractionInput | null;
  /** The filter the surface has now (`url(#…)`), or `null`. */
  refracted: string | null;
  /** Its CSS backdrop filter without the engine's, for a melted group's plate. */
  cssFilter: string;
}

/** Boxes of a surface and of its source's media at the last measurement, in viewport CSS px, and the page's scroll. */
interface Place {
  readonly surface: Rect;
  readonly media: Element | null;
  readonly mediaRect: Rect;
  readonly scrollX: number;
  readonly scrollY: number;
}

/** Morph origin of a surface (D-76): its shape kind and box inside the surface's border box. */
interface MorphInputs {
  readonly kind: ShapeKind;
  /** CSS px, or `null` for the surface's own size. */
  readonly width: number | null;
  readonly height: number | null;
  /** CSS px for every corner, or `null` for the surface's own radii. */
  readonly radius: number | null;
  /** Alignment of the origin box in the surface: 0 left or top, 0.5 center, 1 right or bottom (physical). */
  readonly x: number;
  readonly y: number;
}

/** A glass group (`data-glass-group`, D-76) and its shared layer. */
interface GroupRecord extends MotionGroup {
  readonly id: number;
  readonly element: HTMLElement;
  name: string;
  layer: Layer | null;
  /** Members drawn on the shared layer, in document order. */
  members: SurfaceRecord[];
  /** The shared layer's rectangle in viewport CSS px. */
  rect: Rect;
  region: SourceRegion | null;
  /** Merge parameters in CSS px of the group element, from its tokens or animated (D-79). */
  merge: Merge;
  /** Merge distance of the token, `null` before the first plan. */
  mergeToken: number | null;
  motionConfig: MotionConfig;
  scale: ElementScale;
  needsRender: boolean;
  renderedVersion: number;
}

/** Attributes the engine writes; their mutation records change no layout. */
const ENGINE_ATTRIBUTES: ReadonlySet<string> = new Set([
  FITS_ATTRIBUTE,
  LAYER_ATTRIBUTE,
  MOTION_ATTRIBUTE,
  SHARED_ATTRIBUTE,
]);
/** Positions that differ by less are the same (layout units and scroll offsets are fractions of a pixel). */
const PLACE_TOLERANCE = 0.1;
/** Layout comparisons outside a pass: at most `CHECKS` in `CHECK_WINDOW` milliseconds; a later one waits for a timer. */
const CHECKS = 4;
const CHECK_WINDOW = 16;
/** Changed elements per batch that are tested for covering a surface's source. */
const MAX_COVER_CHECKS = 32;
/** Frames a layout animation elsewhere is followed without any surface moving. */
const WATCH_FRAMES = 30;
/** How long a backend waits for the motion chunk, in milliseconds. */
const MOTION_WAIT = 1000;
const ROLES: ReadonlySet<string> = new Set(["bar", "control", "overlay", "container", "text"]);
const EMPTY_SHAPE: Shape = boxShape("rect", 0, 0, 0, 0);
const MEDIA_ATTRIBUTES = [
  "src",
  "srcset",
  "sizes",
  "crossorigin",
  "referrerpolicy",
  "width",
  "height",
  "media",
  "type",
];

/** Transitions of colors that respond to hover and press; they move nothing and the engine draws its own response. */
function quietTransition(property: string): boolean {
  return (
    property === STATE_COLOR_MIX ||
    /^(background-color|border(-(top|right|bottom|left))?-color|box-shadow|outline-color)$/.test(property)
  );
}

export function createController(options: GlassOptions, hooks: ControllerHooks = {}): GlassController {
  const found = options.document ?? (globalThis as { document?: Document }).document;
  if (!found?.documentElement) throw new TypeError("The glass controller needs a document.");
  const doc: Document = found;
  const view = (doc.defaultView ?? globalThis) as Window & typeof globalThis;
  const prefix = options.prefix ?? readPrefix(doc.documentElement);
  const N = names(prefix);
  // Containers are opaque content, and native controls have a CSS material only: nothing to observe. An explicit role still
  // makes a container a surface. Where the browser can bend a backdrop with a filter (D-131), a container is observed
  // too, for its rim only: in pure glass (D-132) a list, an accordion or a field is a pane of glass.
  const bends =
    options.refraction !== false &&
    view.CSS.supports("backdrop-filter", "url(#a)") &&
    "userAgentData" in view.navigator;
  const manifest = options.surfaces
    .filter((entry) => (entry.role !== "container" || bends) && entry.layer !== false)
    .map((entry) => ({ selector: prefixSelector(entry.selector, prefix), role: entry.role }));
  // A container observed for its rim needs no layer inside it, so a field (an <input>, a <select>) can be one.
  const containers = manifest.filter((m) => m.role === "container");
  const hosts = manifest.filter((m) => m.role !== "container");
  const surfaceSelector = [
    `:is(${[...hosts.map((m) => m.selector), `[${N.surface}]`].join(", ")}):not(${HOSTLESS})`,
    ...containers.map((m) => m.selector),
  ].join(", ");
  const sourceSelector = `[${N.source}]`;
  const glassSelector = `[${N.style}="glass"]`;
  const grace = options.gracePeriod ?? 2000;
  const descriptor: BackendDescriptor | undefined = options.backend;
  const aboveLite = (quality: Quality): boolean => quality !== "lite" && options.maxQuality !== "lite";
  const resolveOptions = { prefix };

  const scope: Scope = createScope();
  const surfaces = new Map<HTMLElement, SurfaceRecord>();
  const groups = new Map<HTMLElement, GroupRecord>();
  const explicitRoles = new Map<HTMLElement, SurfaceRole>();
  const roots = new Map<Document | ShadowRoot, MutationObserver>();
  let nextSurfaceId = 1;
  let stopped = false;
  /** The module that reads and draws letters (D-112), loaded with the first text surface; `null` until then. */
  let letters: typeof import("./text-field.ts") | null = null;
  let lettersLoading = false;
  function loadLetters(): void {
    if (letters || lettersLoading) return;
    lettersLoading = true;
    import("./text-field.ts").then(
      (module) => {
        letters = module;
        if (stopped) return;
        for (const s of surfaces.values()) if (s.role === "text") s.needsMeasure = true;
        schedule();
      },
      // Without it, letters keep the CSS material (`text-loading`).
      () => {},
    );
  }
  let paused = false;
  let lastDemand: boolean | null = null;

  const pending = {
    added: new Set<Element>(),
    config: new Set<Element>(),
    within: new Set<Element>(),
    candidates: new Set<Element>(),
    sourceChecks: new Set<Element>(),
    /** Sources whose presentation may have changed: re-read before measuring (D-73). */
    geometry: new Set<SourceRecord>(),
    removal: false,
    all: false,
    /** Something on the page changed: compare where the surfaces are (D-81). */
    layout: false,
    /** Elements that may have become visible between a surface and its source. */
    shown: new Set<Element>(),
  };

  const counters = { passes: 0, frames: 0, layers: 0, reinsertions: 0, lastPassMs: 0, maxPassMs: 0, error: "" };

  // Backend state (RENDERING_STRATEGY.md section 10): created lazily, released after the grace period.
  let backend: RenderBackend | null = null;
  let backendState: BackendState = "none";
  let backendError = "";
  let backendAttempt: Scope | null = null;
  let releaseTimer: number | null = null;
  let restoreUsed = false;

  // Adaptive quality of `auto` surfaces (D-84).
  const governor = createGovernor((level) => level !== "economy" || (view.devicePixelRatio || 1) > 1);

  // The filter path (D-131): its module loads only where the browser draws an SVG filter in backdrop-filter. Parsing
  // is not enough (WebKit and Gecko accept the value and draw nothing), and nothing reports what is drawn, so the
  // engine is named: `userAgentData` exists only in Blink. It serves pure glass (D-132), so it loads with the first
  // surface measured in it.
  let refraction: Refraction | null = null;
  let refractionAsked = false;
  const loadRefraction = (): void => {
    if (refractionAsked || !bends) return;
    refractionAsked = true;
    void import("./refraction.ts").then(
      (module) => {
        if (stopped) return;
        melting = module;
        refraction = module.createRefraction(doc);
        // Knobs and thumbs that turn into a lens read it from the root (lens.css).
        doc.documentElement.style.setProperty("--ab-refraction-lens", refraction.lens);
        noteEngineStyle(doc.documentElement);
        for (const s of surfaces.values()) s.needsMeasure = true;
        schedule();
      },
      (error: unknown) => {
        counters.error = error instanceof Error ? error.message : String(error);
      },
    );
    // The maps are data: images. A Content Security Policy that refuses them leaves the filter path off: pure glass
    // keeps its CSS material.
    scope.listen(doc, "securitypolicyviolation", (e: Event) => {
      const event = e as SecurityPolicyViolationEvent;
      if (!refraction || event.effectiveDirective !== "img-src" || !event.blockedURI.startsWith("data")) return;
      for (const [g, plate] of [...plates]) dropPlate(g, plate, new Set());
      for (const s of surfaces.values()) refract(s, null);
      refraction.dispose();
      refraction = null;
      melting = null;
      doc.documentElement.style.removeProperty("--ab-refraction-lens");
      for (const s of surfaces.values()) s.needsMeasure = true;
      schedule();
    });
  };
  /** Whether the element is in pure glass: its nearest material is `clear`. */
  const pureOf = (el: Element): boolean => el.closest(`[${N.material}]`)?.getAttribute(N.material) === "clear";

  // Melted groups on the filter path (D-132): one plate behind the members of a glass group.
  interface Plate {
    readonly layer: Layer;
    key: string;
    url: string | null;
    members: SurfaceRecord[];
  }
  const plates = new Map<GroupRecord, Plate>();
  const melted = new Set<SurfaceRecord>();
  let melting: typeof import("./refraction.ts") | null = null;

  function dropPlate(g: GroupRecord, plate: Plate, keep: ReadonlySet<SurfaceRecord>): void {
    plates.delete(g);
    if (plate.url) refraction?.release(plate.url);
    removeLayer(plate.layer);
    counters.layers--;
    noteEngineStyle(g.element);
    for (const m of plate.members)
      if (!keep.has(m)) {
        melted.delete(m);
        share(m, false);
        m.needsMeasure = true;
      }
  }

  /** Plans the melted groups of this pass and draws their plates. */
  function melt(dpr: number): void {
    const plans = new Map<GroupRecord, SurfaceRecord[]>();
    if (refraction && melting)
      for (const s of surfaces.values()) {
        if (!s.group || s.mergeOff || s.path !== "css" || !s.refraction || !s.group.element.isConnected) continue;
        const list = plans.get(s.group) ?? [];
        list.push(s);
        plans.set(s.group, list);
      }
    for (const [g, list] of plans) if (list.length < 2 || list.length > MAX_SHAPES) plans.delete(g);
    const keep = new Set([...plans.values()].flat());
    for (const [g, plate] of plates) if (!plans.has(g)) dropPlate(g, plate, keep);
    if (!refraction || !melting) return;
    for (const [g, members] of plans) {
      const style = getComputedStyle(g.element);
      const distance = Number.parseFloat(style.getPropertyValue("--ab-glass-merge-distance"));
      const smoothness = Number.parseFloat(style.getPropertyValue("--ab-glass-merge-smoothness"));
      const merge = {
        distance: Number.isFinite(distance) ? Math.min(128, Math.max(0, distance)) : 16,
        smoothness: Number.isFinite(smoothness) ? Math.min(1, Math.max(0, smoothness)) : 1,
      };
      // The plate covers the members and the furthest a junction can reach.
      const pad = merge.distance + 2;
      const left = Math.min(...members.map((m) => m.rect.x)) - pad;
      const top = Math.min(...members.map((m) => m.rect.y)) - pad;
      const right = Math.max(...members.map((m) => m.rect.x + m.rect.width)) + pad;
      const bottom = Math.max(...members.map((m) => m.rect.y + m.rect.height)) + pad;
      const rect = { x: left, y: top, width: right - left, height: bottom - top };
      const shapes = members.map((m) => {
        const box = m.refraction as RefractionInput;
        return {
          cx: m.rect.x + m.rect.width / 2 - left,
          cy: m.rect.y + m.rect.height / 2 - top,
          hw: box.width / 2,
          hh: box.height / 2,
          radii: box.radii,
          exponent: CIRCULAR,
        };
      });
      const first = members[0] as SurfaceRecord;
      const light = first.opticsReading?.optics ?? DEFAULT_OPTICS;
      const optics = (first.refraction as RefractionInput).optics;
      const module = melting;
      const fills = members.map((m) => module.rgbaOf(doc, m.fill));
      const key = JSON.stringify([
        shapes.map((sh) => [sh.cx, sh.cy, sh.hw, sh.hh, sh.radii].flat().map((n) => Math.round(n))),
        merge,
        optics,
        fills,
        light.rimLight,
        light.lightAngle,
        first.cssFilter,
        Math.round(rect.width),
        Math.round(rect.height),
      ]);
      let plate = plates.get(g);
      if (!plate) {
        plate = { layer: createLayer(g.element, "", true), key: "", url: null, members };
        counters.layers++;
        plates.set(g, plate);
      } else if (ensureAttached(plate.layer, "")) plate.key = "";
      for (const m of plate.members)
        if (!members.includes(m) && !keep.has(m)) {
          melted.delete(m);
          share(m, false);
        }
      plate.members = members;
      if (placeLayerAt(plate.layer, rect, g.scale, dpr)) plate.key = "";
      if (plate.key !== key) {
        plate.key = key;
        const images = module.plateImages(
          {
            width: rect.width,
            height: rect.height,
            shapes,
            merge,
            optics,
            fills,
            rimLight: light.rimLight,
            lightAngle: light.lightAngle,
          },
          plate.layer.pixelWidth / rect.width,
        );
        const context = plate.layer.canvas.getContext("2d");
        if (context) {
          const picture = context.createImageData(images.face.width, images.face.height);
          picture.data.set(images.face.data);
          context.putImageData(picture, 0, 0);
        }
        const before = plate.url;
        plate.url = refraction.acquireMap(key, () => images.map, 0);
        if (before) refraction.release(before);
        const { style } = plate.layer.canvas;
        style.backdropFilter = `${first.cssFilter} ${plate.url}`;
        style.setProperty("mask-image", `url(${module.mapUrl(doc, images.mask)})`);
        style.setProperty("mask-size", "100% 100%");
      }
      noteLayerStyle(plate.layer);
      for (const m of members) {
        melted.add(m);
        refract(m, null);
        share(m, true);
      }
    }
  }

  /** Gives a surface the filter of its last measurement, or takes it away (`null`). */
  function refract(s: SurfaceRecord, input: RefractionInput | null): void {
    const url = input && refraction ? refraction.acquire(input) : null;
    const before = s.refracted;
    if (before) refraction?.release(before);
    s.refracted = url;
    if (url === before) return;
    if (url) s.element.style.setProperty("--ab-private-refraction", url);
    else s.element.style.removeProperty("--ab-private-refraction");
    noteEngineStyle(s.element);
  }
  let raiseTimer: number | null = null;
  /** The last pass asked for the next one: it is drawn one display interval later. */
  let consecutive = false;

  const scheduler = createFrameScheduler({
    request(callback) {
      counters.frames++;
      if (doc.hidden || typeof view.requestAnimationFrame !== "function") {
        return {
          timeout: view.setTimeout(() => {
            callback(performance.now());
          }, 0),
        };
      }
      return { frame: view.requestAnimationFrame(callback) };
    },
    cancel(handle) {
      const h = handle as { timeout?: number; frame?: number };
      if (h.timeout !== undefined) view.clearTimeout(h.timeout);
      if (h.frame !== undefined) view.cancelAnimationFrame(h.frame);
    },
    onError(error) {
      counters.error = error instanceof Error ? error.message : String(error);
    },
  });

  const schedule = (): void => {
    if (!stopped) scheduler.schedule(pass);
  };
  /** When the running pass started. */
  let passTime = 0;
  /** The frame of the last pass, until a change made after that pass has moved the next one back. */
  let passFrame: unknown = null;
  /** Changes made while the motion scene updates are drawn by the pass that runs it. */
  let updatingMotion = false;
  let checks = 0;
  let checkWindow = -Infinity;
  let checkTimer: number | null = null;
  /** Frames left to follow a layout animation elsewhere on the page. */
  let watching = 0;

  // One ResizeObserver for surfaces and sources. An element can be observed for more than one reason (a declared
  // picture and its declared <img>, or a surface that is also a source), so observation is reference-counted:
  // each owner releases its own reference and the element is unobserved when none is left.
  const resize = new view.ResizeObserver((entries) => {
    for (const entry of entries) {
      const s = surfaces.get(entry.target as HTMLElement);
      if (s) staleSurface(s);
      else {
        // A source changed size: any surface may overlap it differently now, and those drawn from it are stale.
        pending.all = true;
        invalidateWithin(entry.target);
      }
    }
    schedule();
  });
  scope.track(resize);
  const sized = new Map<Element, number>();
  const sizeObserver = {
    observe(target: Element): void {
      const n = sized.get(target) ?? 0;
      sized.set(target, n + 1);
      if (n === 0) resize.observe(target);
    },
    unobserve(target: Element): void {
      const n = sized.get(target) ?? 0;
      if (n > 1) sized.set(target, n - 1);
      else if (n === 1) {
        sized.delete(target);
        resize.unobserve(target);
      }
    },
  };

  const sources = createSourceRegistry(
    doc,
    {
      changed(record, cause) {
        // Synchronous: a source that is no longer usable loses its layers before the next frame (D-63).
        if (record.state !== "ready") {
          backend?.releaseSource(record.id);
          for (const s of surfaces.values()) {
            if (s.source === record) {
              releaseLayer(s);
              s.source = null;
              s.path = "css";
              s.pathReason = `source-${record.state}`;
            }
          }
        }
        for (const s of surfaces.values()) {
          if (s.source === record || s.classification?.sourceId === record.id || cause === "ready")
            s.needsMeasure = true;
        }
        schedule();
      },
      frame(record) {
        renderSource(record);
      },
    },
    sizeObserver,
    prefix,
  );

  // Observers.

  const intersection = new view.IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const s = surfaces.get(entry.target as HTMLElement);
        if (!s) continue;
        if (s.visible !== entry.isIntersecting) {
          s.visible = entry.isIntersecting;
          s.needsMeasure = true;
        }
      }
      schedule();
    },
    { rootMargin: NEAR },
  );
  scope.track(intersection);

  // What is really on the screen, also inside a scroller that clips it.
  const screen = new view.IntersectionObserver((entries) => {
    let wanted = false;
    for (const entry of entries) {
      const s = surfaces.get(entry.target as HTMLElement);
      if (!s) continue;
      s.onScreen = entry.isIntersecting;
      if (s.source?.kind === "video") wanted = true;
      if (!s.onScreen || s.needsMeasure) continue;
      if (waits(s) || s.classification?.reason === MISSED) s.needsMeasure = true;
      else if (!outdated(s)) continue;
      wanted = true;
    }
    if (wanted) schedule();
  });
  scope.track(screen);

  // Geometry invalidation (D-73). Layers hold pixels drawn for the geometry of the last measurement. A change that
  // can move or resize a surface or the image behind it makes the affected surfaces stale: their layers are hidden
  // at once (the CSS material shows) and they are re-measured in the next pass, which redraws them, or shows them
  // again unchanged when the geometry turns out to be the same. Observed: `style` and `class` changes of a surface,
  // a source, its media, or an ancestor of any of them; direction and theme changes; stylesheets inserted, removed,
  // edited as text, or loaded; size changes; CSS transitions and animations. Everything else needs `refresh()`.

  /** The engine's own last write to a surface's `style` attribute; the mutation record it causes is ignored. */
  const engineStyle = new WeakMap<Element, string | null>();
  const noteEngineStyle = (el: HTMLElement): void => {
    engineStyle.set(el, el.getAttribute("style"));
  };
  const noteLayerStyle = (layer: Layer): void => {
    if (!layer.wrote) return;
    layer.wrote = false;
    noteEngineStyle(layer.surface);
  };

  /** Whether a surface off the screen waits to be sampled as soon as any of it is on the screen. */
  const waits = (s: SurfaceRecord): boolean => s.ahead || s.classification?.reason === NOT_IN_VIEWPORT;

  /** Whether the source changed while nobody could see the layer: it is drawn again when it comes back. */
  const outdated = (s: SurfaceRecord): boolean =>
    (s.path === "layer" || s.path === "group") && s.renderedVersion !== s.source?.version;

  const viewportRect = (): Rect => ({
    x: 0,
    y: 0,
    width: doc.documentElement.clientWidth || view.innerWidth,
    height: doc.documentElement.clientHeight || view.innerHeight,
  });

  /** The layer of `s` may show pixels drawn for outdated geometry: hide it and re-measure. */
  function staleSurface(s: SurfaceRecord): void {
    s.needsMeasure = true;
    if (s.layer) suspendLayer(s.layer);
    const g = s.group;
    if (g?.layer && g.members.includes(s)) suspendGroup(g);
    else if (s.shared) share(s, false);
    // Changed after the pass of this frame: a script that moves the surface in every frame would hide it every time.
    // Asking for the next frame again puts the pass behind the callbacks that are already waiting for it.
    if (passFrame !== null && passFrame === doc.timeline.currentTime) {
      passFrame = null;
      scheduler.cancel(pass);
      schedule();
    }
  }

  /** Shows or hides the CSS material of a surface whose material the engine draws (D-76). */
  function share(s: SurfaceRecord, on: boolean): void {
    if (s.shared === on) return;
    s.shared = on;
    if (on) s.element.setAttribute(SHARED_ATTRIBUTE, "");
    else s.element.removeAttribute(SHARED_ATTRIBUTE);
  }

  /** Hides a group's shared layer; its members show their CSS material until it is drawn again. */
  function suspendGroup(g: GroupRecord, stale = true): void {
    if (g.layer) suspendLayer(g.layer);
    for (const m of g.members) share(m, false);
    if (stale) g.needsRender = true;
  }

  function groupFor(element: HTMLElement): GroupRecord {
    let g = groups.get(element);
    if (!g) {
      g = {
        id: nextSurfaceId++,
        element,
        name: "",
        layer: null,
        members: [],
        rect: EMPTY_RECT,
        region: null,
        merge: { distance: 16, smoothness: 1 },
        mergeToken: null,
        motionConfig: MOTION_OFF,
        scale: UNIT_SCALE,
        needsRender: true,
        renderedVersion: -1,
      };
      groups.set(element, g);
    }
    return g;
  }

  function releaseGroupLayer(g: GroupRecord): void {
    for (const m of g.members) share(m, false);
    if (!g.layer) return;
    const layer = g.layer;
    g.layer = null;
    counters.layers--;
    try {
      backend?.removeSurface(g.id);
    } finally {
      removeLayer(layer);
      noteEngineStyle(g.element);
    }
  }

  /**
   * The presentation of `target` changed (style, class, direction, theme, an animation). Surfaces inside it and
   * surfaces over sources inside it become stale; the sources are re-read before the next measurement. Returns
   * whether anything was affected: an unrelated change costs containment checks and schedules nothing.
   */
  function invalidateWithin(target: Element): boolean {
    if (!target.isConnected) return false;
    const changed = new Set<number>();
    for (const record of sources.all()) {
      if (containsFlat(target, record.media ?? record.element) || containsFlat(target, record.element)) {
        changed.add(record.id);
        pending.geometry.add(record);
      }
    }
    let affected = changed.size > 0;
    for (const s of surfaces.values()) {
      const sourceId = s.source?.id ?? s.classification?.sourceId;
      if (containsFlat(target, s.element) || (sourceId !== undefined && changed.has(sourceId))) {
        staleSurface(s);
        affected = true;
      }
    }
    return affected;
  }

  /** Something that can move anything changed (a stylesheet, or `refresh()` without an element). */
  function invalidateAll(): void {
    for (const s of surfaces.values()) staleSurface(s);
    for (const record of sources.all()) pending.geometry.add(record);
  }

  /** An authored mutation inside a surface can change its scene through an ancestor selector. */
  function invalidateBackgroundPaint(target: Element, authoredMutation = false): boolean {
    const owner = backgroundSceneOf(target, prefix);
    const modal = target.localName === "dialog";
    if (!owner && !modal) return false;
    let affected = false;
    for (const s of surfaces.values()) {
      if (s.needsMeasure || (!authoredMutation && containsFlat(s.element, target))) continue;
      const scene = backgroundSceneOf(s.element, prefix);
      if (!scene) continue;
      const related = owner && (containsFlat(scene, owner) || containsFlat(owner, scene));
      if (modal || related || (s.blocker && containsFlat(target, s.blocker))) {
        staleSurface(s);
        affected = true;
      }
    }
    return affected;
  }

  const STYLESHEETS = 'style, link[rel~="stylesheet" i]';
  const hasStylesheet = (node: Element): boolean =>
    node.matches(STYLESHEETS) || node.querySelector(STYLESHEETS) !== null;

  /** Attributes that need handling beyond layout and Background paint checks. */
  const attributeNames = new Set<string>([
    N.style,
    N.quality,
    N.transparency,
    N.material,
    N.motion,
    N.theme,
    "dir",
    N.surface,
    N.source,
    N.group,
    N.merge,
    N.morph,
    N.shape,
    N.glassMotion,
    N.drag,
    "class",
    "style",
    "open",
    ...MEDIA_ATTRIBUTES,
  ]);
  const configAttributes = new Set([N.style, N.quality, N.transparency, N.material, N.motion, "open"]);

  function onMutations(records: MutationRecord[]): void {
    let relevant = false;
    let stylesheets = false;
    let layout = false;
    const presentation = new Set<Element>();
    const paint = new Set<Element>();
    for (const record of records) {
      const target = record.target;
      if (record.type === "characterData") {
        layout = true;
        const parent = target.parentElement;
        if (parent?.localName === "style") stylesheets = true;
        else if (parent && !isLayer(parent)) paint.add(parent);
        continue;
      }
      if (record.type === "attributes" && !attributeNames.has(record.attributeName ?? "")) {
        if (ENGINE_ATTRIBUTES.has(record.attributeName ?? "") || isLayer(target)) continue;
        layout = true;
        if (isElement(target)) {
          if (record.attributeName === "hidden") presentation.add(target);
          else if (backgroundSceneOf(target, prefix)) paint.add(target);
        }
        continue;
      }
      if (isLayer(target)) continue;
      if (record.type === "childList") {
        relevant = true;
        let authored = false;
        for (const node of record.addedNodes) {
          if (isLayer(node)) continue;
          authored = true;
          layout = true;
          if (!isElement(node)) continue;
          pending.added.add(node);
          if (hasStylesheet(node)) stylesheets = true;
        }
        for (const node of record.removedNodes) {
          if (isLayer(node)) {
            const s = isElement(target) ? surfaces.get(target as HTMLElement) : undefined;
            if (s) s.needsMeasure = true;
            continue;
          }
          authored = true;
          layout = true;
          if (isElement(node)) {
            pending.removal = true;
            if (hasStylesheet(node)) stylesheets = true;
          }
        }
        if (isElement(target)) {
          if (authored) paint.add(target);
          // The text of a <style> element changed.
          if (target.localName === "style") stylesheets = true;
          sources.childrenChanged(target);
        }
        continue;
      }
      const name = record.attributeName ?? "";
      if (!isElement(target)) continue;
      if (name === "style" || name === "class") {
        const value = target.getAttribute(name);
        // The same value written again, and the engine's own surface styles, change nothing.
        if (record.oldValue === value) continue;
        if (name === "style") {
          if (engineStyle.has(target) && engineStyle.get(target) === value) continue;
          // The author's value now: a later return to what the engine wrote is a change of its own.
          engineStyle.delete(target);
        }
        layout = true;
        presentation.add(target);
        // The engine may be moving this element: the author's values compose with its own (D-82).
        const s = surfaces.get(target as HTMLElement);
        if (s) scene.authored(s);
        // A style change matters only through the surfaces it affects; a class change can also make an element a
        // surface (candidates, below).
        if (name === "style") continue;
      } else if (name === "open" || backgroundSceneOf(target, prefix)) paint.add(target);
      relevant = true;
      if (configAttributes.has(name)) {
        pending.config.add(target);
        // Details can move a surface before the browser dispatches toggle.
        if (name === "open" && target.localName === "details") layout = true;
        // The CSS changes now (for example glass to standard): layers below must not outlive this task.
        for (const s of surfaces.values()) {
          if (s.layer && containsFlat(target, s.element)) {
            releaseLayer(s);
            s.path = "css";
            s.pathReason = "reconfiguring";
          }
        }
      } else if (
        name === N.theme ||
        name === "dir" ||
        name === N.group ||
        name === N.merge ||
        name === N.morph ||
        name === N.shape ||
        name === N.glassMotion ||
        name === N.drag
      ) {
        pending.within.add(target);
        presentation.add(target);
      } else if (name === N.surface || name === "class") pending.candidates.add(target);
      else if (name === N.source) {
        pending.sourceChecks.add(target);
        const source = sources.get(target);
        if (source?.element === target && sources.isBackgroundImage(source) && !target.hasAttribute(N.source))
          sources.unregister(target, "undeclared");
      }
      // Media attribute changes invalidate a registered source synchronously (no stale frame).
      sources.attributeChanged(target, name);
    }
    let checked = 0;
    for (const target of presentation) {
      if (invalidateWithin(target)) relevant = true;
      // It may lie between a surface and its source now. Bounded: a batch that changes more elements is an animation
      // or a rendering of its own, and the layout comparison below still covers what it moves.
      else if (checked++ < MAX_COVER_CHECKS && coversSurface(target)) {
        pending.shown.add(target);
        relevant = true;
      }
      paint.add(target);
    }
    for (const target of paint) if (invalidateBackgroundPaint(target, true)) relevant = true;
    if (stylesheets) {
      invalidateAll();
      relevant = true;
    }
    // A removed source is released now, before any further frame could show its pixels. A node removed and
    // re-inserted by the same task is connected again here, so it keeps its registration.
    if (pending.removal) sources.checkConnected();
    if (layout) checkLayout();
    if (!relevant) return;
    // After "no demand", any change may bring demand back: say so at once, so a pending idle stop is cancelled
    // before the next pass has measured. The pass then reports the real value.
    if (lastDemand === false) {
      lastDemand = null;
      hooks.onDemand?.(true);
    }
    schedule();
  }

  // Layout changes elsewhere (D-81).

  /** Whether a scroll container has something to scroll. The layer is no content, but overflows by the border and its pad. */
  function overflows(s: SurfaceRecord): boolean {
    const el = s.element;
    const slack = s.layer ? 2 * Math.max(s.borderLeft, s.borderTop) + s.pad + 1 : 1;
    return el.scrollHeight - el.clientHeight > slack || el.scrollWidth - el.clientWidth > slack;
  }

  /** Whether the surface is somewhere else than it was measured: relative to its source, or (not drawn) on the page. */
  function hasMoved(s: SurfaceRecord, boxes: Map<Element, DOMRect>): boolean {
    const p = s.place;
    if (!p) return false;
    const r = s.element.getBoundingClientRect();
    const differs = (a: number, b: number): boolean => Math.abs(a - b) > PLACE_TOLERANCE;
    if (s.scroller && overflows(s) !== s.scrolls) return true;
    if (differs(r.width, p.surface.width) || differs(r.height, p.surface.height)) return true;
    if (p.media && (s.path === "layer" || s.path === "group")) {
      // A drawn surface scrolls with its source (D-54), so its place relative to the source does not depend on scrolling.
      let m = boxes.get(p.media);
      if (!m) boxes.set(p.media, (m = p.media.getBoundingClientRect()));
      return (
        differs(r.left - m.left, p.surface.x - p.mediaRect.x) ||
        differs(r.top - m.top, p.surface.y - p.mediaRect.y) ||
        differs(m.width, p.mediaRect.width) ||
        differs(m.height, p.mediaRect.height)
      );
    }
    if (view.scrollX !== p.scrollX || view.scrollY !== p.scrollY) return false;
    return differs(r.left, p.surface.x) || differs(r.top, p.surface.y);
  }

  /**
   * A drawn surface moves with its source while the page scrolls, and nothing is measured then. Its boxes follow the
   * source, so that a pass during a scroll places a group's layer, and the pointer's light, where the surface is now.
   */
  function followSources(): void {
    const boxes = new Map<Element, DOMRect>();
    for (const s of surfaces.values()) {
      const p = s.place;
      if (!p?.media || s.needsMeasure || (s.path !== "layer" && s.path !== "group")) continue;
      let m = boxes.get(p.media);
      if (!m) boxes.set(p.media, (m = p.media.getBoundingClientRect()));
      const dx = m.left - p.mediaRect.x;
      const dy = m.top - p.mediaRect.y;
      if (!dx && !dy) continue;
      const shift = (r: Rect): Rect => ({ ...r, x: r.x + dx, y: r.y + dy });
      s.rect = shift(s.rect);
      s.place = { ...p, surface: shift(p.surface), mediaRect: shift(p.mediaRect) };
    }
  }

  /** The element that hid the source from a surface is gone, hidden, or elsewhere. */
  function unblocked(s: SurfaceRecord): boolean {
    if (!s.blocker) return false;
    if (!s.blocker.isConnected) return true;
    return !overlaps(s.blocker, toRect(s.element.getBoundingClientRect()));
  }

  /**
   * Compares the place of every visible surface with the one it was measured at. `hide`: outside a frame, the pixels
   * of a surface that moved must not be shown again before they are drawn. Returns whether any of them moved.
   */
  function comparePlaces(hide: boolean): boolean {
    let moved = false;
    const boxes = new Map<Element, DOMRect>();
    for (const s of surfaces.values()) {
      if (!s.visible || s.needsMeasure || s.needsGeometry || !s.place) continue;
      if (!hasMoved(s, boxes) && !unblocked(s)) continue;
      moved = true;
      if (hide) staleSurface(s);
      else {
        s.needsMeasure = true;
        s.followed = true;
      }
    }
    return moved;
  }

  /** Something on the page changed. Reads rectangles now, within a budget; requests a frame only if a surface moved. */
  function checkLayout(): void {
    if (stopped || doc.hidden || !surfaces.size) return;
    const now = performance.now();
    if (now - checkWindow >= CHECK_WINDOW) {
      checkWindow = now;
      checks = 0;
    }
    // A pass in this frame compares as well.
    pending.layout = true;
    if (checks >= CHECKS) {
      checkTimer ??= view.setTimeout(() => {
        checkTimer = null;
        checkLayout();
      }, CHECK_WINDOW);
      return;
    }
    checks++;
    if (comparePlaces(true)) schedule();
  }

  /** A transition or animation elsewhere can move surfaces in every frame: follow it while they move. */
  function watchLayout(): void {
    for (const s of surfaces.values()) {
      if (s.path !== "layer" && s.path !== "group") continue;
      watching = WATCH_FRAMES;
      pending.layout = true;
      schedule();
      return;
    }
  }

  const overlaps = (el: Element, rect: Rect): boolean => intersect(toRect(el.getBoundingClientRect()), rect).width > 0;

  /** The drawn surfaces that `el` overlaps without containing them or being their source. */
  function overlapped(el: Element): SurfaceRecord[] {
    if (!el.isConnected || isLayer(el)) return [];
    const found: SurfaceRecord[] = [];
    for (const s of surfaces.values()) {
      if (s.needsMeasure || (s.path !== "layer" && s.path !== "group")) continue;
      if (el === s.source?.element || containsFlat(el, s.element) || containsFlat(s.element, el)) continue;
      if (overlaps(el, toRect(s.element.getBoundingClientRect()))) found.push(s);
    }
    return found;
  }
  const coversSurface = (el: Element): boolean => overlapped(el).length > 0;

  /** Elements that appeared may lie between a surface and its source: classify the surfaces they overlap again. */
  function reclassifyUnder(elements: Iterable<Element>): void {
    for (const el of elements) for (const s of overlapped(el)) s.needsMeasure = true;
  }

  let listenTransitions: ((root: Document | ShadowRoot) => void) | null = null;

  function observeRoot(root: Document | ShadowRoot): void {
    if (roots.has(root)) return;
    if (root !== doc) listenTransitions?.(root);
    const observer = new view.MutationObserver(onMutations);
    observer.observe(root === doc ? doc.documentElement : root, {
      childList: true,
      subtree: true,
      // Every attribute and text change: any of them can move a surface (D-81).
      attributes: true,
      characterData: true,
      // Old values let equivalent `style` and `class` writes be ignored.
      attributeOldValue: true,
    });
    roots.set(root, observer);
    scope.track(observer);
    discoverSources(root);
    discoverRegions(root);
  }

  // Discovery and registration.

  function roleOf(element: Element): SurfaceRole | null {
    if (element.matches(HOSTLESS)) return containers.some((m) => element.matches(m.selector)) ? "container" : null;
    const explicit = element.getAttribute(N.surface);
    if (explicit !== null) return ROLES.has(explicit) ? (explicit as SurfaceRole) : null;
    for (const entry of manifest) if (element.matches(entry.selector)) return entry.role;
    return null;
  }

  function evaluateCandidate(element: Element): void {
    if (!isElement(element) || isLayer(element) || !("style" in element)) return;
    const el = element as HTMLElement;
    const existing = surfaces.get(el);
    if (!el.isConnected) {
      if (existing) unregisterSurface(existing);
      return;
    }
    const explicit = explicitRoles.get(el);
    const role = explicit ?? roleOf(el);
    const glass = explicit !== undefined || resolve(el, resolveOptions).style === "glass";
    const rimOnly =
      el.matches(HOSTLESS) || (role === "container" && explicit === undefined && !el.hasAttribute(N.surface));
    // A container is glass only in pure glass (D-132): elsewhere it is content, and the engine leaves it alone.
    const pure = !rimOnly || (bends && pureOf(el));
    if (!role || !glass || !pure) {
      if (existing) unregisterSurface(existing);
      return;
    }
    if (existing) {
      existing.role = role;
      existing.rimOnly = rimOnly;
      existing.needsMeasure = true;
      return;
    }
    const s: SurfaceRecord = {
      id: nextSurfaceId++,
      element: el,
      role,
      rimOnly,
      materialActive: false,
      quality: "auto",
      reducedTransparency: false,
      visible: false,
      onScreen: false,
      ahead: false,
      partial: false,
      waited: false,
      rect: EMPTY_RECT,
      place: null,
      scroller: false,
      scrolls: false,
      blocker: null,
      evidence: null,
      followed: false,
      unsettled: false,
      scale: UNIT_SCALE,
      translation: UNIT_SCALE,
      borderLeft: 0,
      borderTop: 0,
      position: "",
      dpr: 1,
      fill: "",
      classification: null,
      scroll: "unknown",
      transformsOk: true,
      cornersOk: true,
      transitioning: false,
      geometryAnimating: false,
      source: null,
      region: null,
      visibleRegion: null,
      material: "",
      radii: [0, 0, 0, 0],
      opticalQuality: "balanced",
      optics: DEFAULT_OPTICS,
      opticsReading: null,
      designFill: "",
      labelColor: "",
      path: "css",
      pathReason: "pending",
      layer: null,
      renderedVersion: -1,
      needsMeasure: true,
      needsGeometry: false,
      needsRender: false,
      quiet: false,
      quietRead: false,
      motion: MOTION_OFF,
      deformation: null,
      shadow: "",
      glow: 0,
      pointer: null,
      pad: 0,
      exponent: CIRCULAR,
      morph: null,
      morphProgress: 1,
      morphOverride: null,
      rest: EMPTY_SHAPE,
      shape: EMPTY_SHAPE,
      group: null,
      mergeOff: false,
      shared: false,
      glyphs: null,
      field: null,
      refraction: null,
      refracted: null,
      cssFilter: "",
    };
    surfaces.set(el, s);
    intersection.observe(el);
    screen.observe(el);
    sizeObserver.observe(el);
  }

  function unregisterSurface(s: SurfaceRecord): void {
    scene.release(s);
    // A member leaving a group: hide the shared layer at once, so its shape is not shown without it.
    if (s.group?.layer && s.group.members.includes(s)) suspendGroup(s.group);
    share(s, false);
    releaseLayer(s);
    refract(s, null);
    intersection.unobserve(s.element);
    screen.unobserve(s.element);
    sizeObserver.unobserve(s.element);
    surfaces.delete(s.element);
  }

  /** Surfaces inside `container` (inclusive) that are in a glass region. */
  function discoverWithin(container: Element | Document | ShadowRoot): void {
    if (isElement(container) && container.matches(surfaceSelector)) evaluateCandidate(container);
    for (const el of container.querySelectorAll(surfaceSelector)) evaluateCandidate(el);
  }

  function discoverRegions(root: Document | ShadowRoot): void {
    // Only glass regions are searched; a shadow root inherits the design of its host.
    const host = "host" in root ? root.host : null;
    if (host && resolve(host, resolveOptions).style === "glass") {
      discoverWithin(root);
      return;
    }
    for (const region of root.querySelectorAll(glassSelector)) discoverWithin(region);
  }

  function discoverAdded(el: Element): void {
    if (el.matches(sourceSelector) || el.querySelector(sourceSelector)) discoverSources(el);
    if (resolve(el, resolveOptions).style === "glass") discoverWithin(el);
    else for (const region of el.querySelectorAll(glassSelector)) discoverWithin(region);
  }

  function discoverSources(container: Element | Document | ShadowRoot): void {
    if (isElement(container) && container.matches(sourceSelector)) registerSource(container);
    for (const el of container.querySelectorAll(sourceSelector)) registerSource(el);
  }

  /** The registry observes the source's size itself and stops on every release path. */
  function registerSource(el: Element): void {
    if (sources.get(el)) return;
    sources.register(el);
    pending.all = true;
  }

  function releaseLayer(s: SurfaceRecord): void {
    if (!s.group?.members.includes(s) && !melted.has(s)) share(s, false);
    if (!s.layer) return;
    const layer = s.layer;
    s.layer = null;
    s.pad = 0;
    counters.layers--;
    if (s.scroller) s.element.removeAttribute(FITS_ATTRIBUTE);
    // Measured with the engine's `position: relative`, which goes with the layer.
    if (layer.savedPosition !== null) s.position = "static";
    try {
      backend?.removeSurface(s.id);
    } finally {
      removeLayer(layer);
      noteEngineStyle(s.element);
    }
  }

  // Backend lifecycle.

  const host = {
    lost(reason: string): void {
      if (!backend) return;
      backendError = reason;
      disposeBackend("context-lost");
      if (restoreUsed) backendState = "lost";
      else {
        restoreUsed = true;
        backendState = "none";
      }
      for (const s of surfaces.values()) s.needsMeasure = true;
      schedule();
    },
    redraw(sourceId: number): void {
      const record = sources.byId(sourceId);
      if (record?.state === "ready") renderSource(record);
    },
    get groups(): boolean {
      const seen = new Set<GroupRecord>();
      for (const s of surfaces.values()) {
        if (!s.group || s.mergeOff) continue;
        if (seen.has(s.group)) return true;
        seen.add(s.group);
      }
      return false;
    },
  };

  /** The backend that was asked for shapes; each is asked at most once, so a failure is not retried. */
  let prepared: RenderBackend | null = null;

  /** A group needs shapes the backend cannot draw yet. Its members keep their own layers until it can (D-76). */
  function prepareShapes(instance: RenderBackend): void {
    if (prepared === instance || !instance.prepareShapes) return;
    prepared = instance;
    instance.prepareShapes().then(
      () => {
        if (backend === instance && !stopped) schedule();
      },
      () => {
        // The members keep their own layers: complete glass, without merging.
      },
    );
  }

  function motionWanted(): boolean {
    for (const s of surfaces.values()) if (s.materialActive && s.motion.enabled) return true;
    return false;
  }

  function ensureBackend(): void {
    if (releaseTimer !== null) {
      view.clearTimeout(releaseTimer);
      releaseTimer = null;
    }
    if (!descriptor || backendState !== "none") return;
    if (!descriptor.supported()) {
      backendState = "failed";
      backendError = "unsupported";
      schedule();
      return;
    }
    backendState = "loading";
    const attempt = scope.child();
    backendAttempt = attempt;
    attempt
      .settle(
        async (signal) => {
          // Motion is part of what is shown: it is loaded along with the backend, not after the first frame. Glass does
          // not wait for it for long.
          const [factory] = await Promise.all([
            descriptor.load(),
            motionWanted()
              ? Promise.race([scene.load(), new Promise((resolve) => view.setTimeout(resolve, MOTION_WAIT))])
              : null,
          ]);
          // Cancelled while the module loaded (for example the source was removed): create nothing.
          if (signal.aborted) throw new LifecycleDisposedError("The backend is no longer needed.");
          const instance = factory();
          try {
            await instance.init(host);
          } catch (error) {
            instance.dispose();
            throw error;
          }
          return instance;
        },
        {
          discard: (instance) => {
            instance.dispose();
          },
        },
      )
      .then(
        (instance) => {
          backendAttempt = null;
          attempt.dispose();
          backend = instance;
          backendState = "ready";
          for (const s of surfaces.values()) s.needsRender = true;
          schedule();
        },
        (error: unknown) => {
          if (isDisposedError(error)) return;
          backendAttempt = null;
          attempt.dispose();
          backendState = "failed";
          backendError = error instanceof Error ? error.message : String(error);
          schedule();
        },
      );
  }

  /** Releases the backend; surfaces that lose their layer show the CSS material and report `reason`. */
  function disposeBackend(reason = "backend-released"): void {
    backendAttempt?.dispose();
    backendAttempt = null;
    for (const g of groups.values()) {
      for (const m of g.members) {
        m.path = "css";
        m.pathReason = reason;
      }
      releaseGroupLayer(g);
      g.members = [];
    }
    for (const s of surfaces.values()) {
      if (!s.layer) continue;
      releaseLayer(s);
      s.path = "css";
      s.pathReason = reason;
    }
    const instance = backend;
    backend = null;
    prepared = null;
    if (backendState === "ready" || backendState === "loading") backendState = "none";
    instance?.dispose();
  }

  function scheduleRelease(): void {
    if (releaseTimer !== null || (!backend && backendState !== "loading")) return;
    releaseTimer = view.setTimeout(() => {
      releaseTimer = null;
      if (!stopped && !layerDemand()) disposeBackend();
    }, grace);
  }

  // Motion (D-79).

  const motionHost: MotionSceneHost<SurfaceRecord, GroupRecord> = {
    document: doc,
    scope,
    surface: (element) => surfaces.get(element as HTMLElement) ?? null,
    group: (element) => groups.get(element as HTMLElement) ?? null,
    eligible: (s) =>
      !stopped &&
      // Letters do not move or stretch like a control (D-112); a container observed for its rim stays still.
      s.role !== "text" &&
      !s.rimOnly &&
      s.motion.enabled &&
      s.materialActive &&
      aboveLite(s.quality) &&
      !s.reducedTransparency &&
      backendState === "ready",
    drawn: (s) => s.path === "layer" || s.path === "group",
    control: (s) => s.role === "control",
    translationScale: (s) => s.translation,
    progress: (s) => progressOf(s),
    mergeConfig: (g) => ({ distance: g.mergeToken ?? g.merge.distance, motion: g.motionConfig }),
    reshape(s) {
      updateShape(s);
      s.needsRender = true;
      requestPass();
    },
    relight(s) {
      s.needsRender = true;
      requestPass();
    },
    moved(s, settling) {
      // An authored transition now moves it there: nothing is drawn until it ends (D-82).
      if (settling) staleSurface(s);
      else s.needsGeometry = true;
      requestPass();
    },
    remorph(s) {
      updateShape(s);
      s.needsRender = true;
      requestPass();
    },
    remerge(g) {
      g.needsRender = true;
      requestPass();
    },
    wrote: noteEngineStyle,
    request: requestPass,
  };
  const scene = createLazyMotionScene(motionHost, (error) => {
    counters.error = error instanceof Error ? error.message : String(error);
  });

  function requestPass(): void {
    if (!updatingMotion) schedule();
  }

  // Adaptive quality (D-84).

  /**
   * Device px per CSS px a surface is drawn with: the display's, but at most 2, where a blurred, refracted backdrop
   * looks no sharper and costs far more; all of them in `ultra`. Fewer while `auto` is at `economy`.
   */
  function resolutionOf(s: SurfaceRecord, dpr: number): number {
    const screen = resolveQuality(s.quality, options.maxQuality) === "ultra" ? dpr : Math.min(dpr, MAX_DENSITY);
    return s.quality === "auto" && governor.level === "economy" ? Math.max(Math.min(screen, 1), screen / 2) : screen;
  }

  /** Reports a drawn frame; `time` is when it started. */
  function sampleFrame(time: number, cpu: number, chained: boolean, drawn: Iterable<SurfaceRecord>): void {
    if (!backend?.backlog) return;
    for (const s of drawn) {
      if (s.quality !== "auto") continue;
      if (governor.sample({ time, cpu, consecutive: chained, backlog: backend.backlog() })) levelChanged();
      return;
    }
  }

  /** Every surface is measured for the new level in the next pass, which redraws it or shows its CSS material. */
  function levelChanged(): void {
    pending.all = true;
    schedule();
    armRaise();
  }

  /** One timer for the next attempt to raise the level; none while it is at its highest. */
  function armRaise(): void {
    if (raiseTimer !== null) view.clearTimeout(raiseTimer);
    raiseTimer = null;
    const { raiseAt } = governor;
    if (raiseAt === null) return;
    raiseTimer = view.setTimeout(
      () => {
        raiseTimer = null;
        if (stopped) return;
        if (governor.raise(performance.now())) levelChanged();
        else armRaise();
      },
      Math.max(0, raiseAt - performance.now()) + 1,
    );
  }

  // Measurement and decisions.

  /** A melted member is measured with its own material showing, in the same task, so nothing is painted meanwhile. */
  function measure(
    s: SurfaceRecord,
    viewport: Rect,
    cache: ReturnType<typeof createSampleCache>,
    dpr: number,
    animations: Map<Element, boolean>,
  ): void {
    const lifted = melted.has(s) && s.shared;
    if (lifted) s.element.removeAttribute(SHARED_ATTRIBUTE);
    try {
      measureOwn(s, viewport, cache, dpr, animations);
    } finally {
      if (lifted) s.element.setAttribute(SHARED_ATTRIBUTE, "");
    }
  }

  function measureOwn(
    s: SurfaceRecord,
    viewport: Rect,
    cache: ReturnType<typeof createSampleCache>,
    dpr: number,
    animations: Map<Element, boolean>,
  ): void {
    const el = s.element;
    // What the layer was last drawn for: if the new measurement is the same, its pixels are still valid.
    const before = { source: s.source, region: s.region, width: s.rect.width, height: s.rect.height, dpr: s.dpr };
    const beforeFill = s.fill;
    const beforeMaterial = s.material;
    const wasDrawn = s.path === "layer" || s.path === "group";
    const followed = wasDrawn && s.followed;
    s.needsMeasure = false;
    s.needsGeometry = false;
    s.followed = false;
    s.unsettled = false;
    s.needsRender = true;
    s.geometryAnimating = false;
    // Geometry declarations (D-76): the glass group, merge participation, and the morph origin kind.
    const groupElement = el.parentElement?.closest<HTMLElement>(`[${N.group}]`) ?? null;
    // A surface with a material has its own layer; one that is declared a container has none.
    const host = groupElement ? surfaces.get(groupElement) : undefined;
    // Letters are never merged with boxes (D-112).
    s.group =
      s.role !== "text" && !s.rimOnly && groupElement && (!host || host.role === "container")
        ? groupFor(groupElement)
        : null;
    if (s.group) s.group.name = groupElement?.getAttribute(N.group) ?? "";
    s.mergeOff = el.closest(`[${N.merge}]`)?.getAttribute(N.merge) === "off";
    const morphKind = el.getAttribute(N.morph);
    const style = getComputedStyle(el);
    // A surface whose material the engine draws (group member, morph) ignores transitions that move nothing: its CSS
    // material is hidden and the engine's fill is not transitioned. Others show the CSS material meanwhile (D-61).
    const ownsMaterial = s.group !== null || morphKind !== null;
    const config = resolve(el, { prefix, media: cache.matches });
    s.motion = readMotion(style, { reduced: config.reducedMotion, drag: el.getAttribute(N.drag) });
    const own = el.getAnimations();
    s.transitioning = own.some(
      (a) =>
        "transitionProperty" in a &&
        a.playState === "running" &&
        (!ownsMaterial || movesGeometry((a as CSSTransition).transitionProperty)) &&
        // Hover and press colors: the engine shows the response itself (D-79).
        !(s.quiet && quietTransition((a as CSSTransition).transitionProperty)),
    );
    if (s.quiet) s.quietRead = true;
    s.quality = config.quality;
    s.reducedTransparency = config.reducedTransparency;
    const filter = style.backdropFilter || style.getPropertyValue("-webkit-backdrop-filter");
    s.materialActive = Boolean(filter) && filter !== "none";
    s.cssFilter = filter.replace(/url\([^)]*\)/g, "").trim();
    s.rect = toRect(el.getBoundingClientRect());
    s.borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
    s.borderTop = Number.parseFloat(style.borderTopWidth) || 0;
    s.scroller = el.hasAttribute(FITS_ATTRIBUTE) || SCROLLING.test(style.overflowX) || SCROLLING.test(style.overflowY);
    s.scrolls = s.scroller && overflows(s);
    s.position = style.position;
    s.dpr = resolutionOf(s, dpr);
    s.fill = style.backgroundColor;
    if (!s.shared)
      s.shadow = style.boxShadow
        .split(/,(?![^(]*\))/)
        .filter((part) => !/inset|none/.test(part))
        .join();
    s.source = null;
    s.region = null;
    s.place = null;
    s.blocker = null;
    s.scroll = "unknown";
    s.ahead = false;
    const seen = intersect(s.rect, viewport);
    s.onScreen = seen.width > 0 && seen.height > 0;
    s.partial = seen.width < s.rect.width || seen.height < s.rect.height;
    // The filter path draws in the element's own coordinates: its layout box, untransformed, and its own corners. A
    // size change during a transition or an animation stretches the filter it has until it settles.
    const refractable =
      bends && s.materialActive && aboveLite(s.quality) && !s.reducedTransparency && s.role !== "text" && pureOf(el);
    if (refractable) loadRefraction();
    if (!refractable || refraction === null) s.refraction = null;
    else if (!s.transitioning || !s.refraction) {
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      s.opticsReading = readOpticsTokens(style, s.opticsReading);
      s.refraction =
        width > 0 && height > 0
          ? { width, height, radii: readRadii(style, width, height), optics: s.opticsReading.optics }
          : null;
    }
    if (!s.materialActive || !aboveLite(s.quality) || s.reducedTransparency || !s.visible) {
      s.classification = null;
      s.evidence = null;
      return;
    }
    const record = measureBox(s, style, viewport, cache, followed);
    // Read through a function: `measureBox()` sets it, which control-flow narrowing ignores.
    const region = ((): SourceRegion | null => s.region)();
    if (!record?.media || !region) return;
    const media = record.media;
    // Transitions of the surface itself are covered by `transitioning`; its keyframe animations, its ancestors, the
    // media, and the media's ancestors here.
    s.geometryAnimating =
      keyframesMove(own) || animatesGeometry(parentOf(el), animations) || animatesGeometry(media, animations);
    s.scroll = scrollRelation(cache.anchor(el), cache.anchor(media));
    // Material inputs of GPU backends (D-74): tokens, shape, label color, and the design fill without the
    // legibility floor. Read here, with the other measurements, never during a transition (D-61).
    s.opticalQuality = resolveQuality(s.quality, options.maxQuality);
    s.opticsReading = readOpticsTokens(style, s.opticsReading);
    s.optics = s.opticsReading.optics;
    s.labelColor = style.color;
    s.designFill = style.getPropertyValue("--ab-private-glass-fill").trim() || s.fill;
    s.morph = readMorph(morphKind, style);
    const progress = Number.parseFloat(style.getPropertyValue("--ab-glass-morph-progress"));
    const shown = progressOf(s);
    const token = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 1;
    const changed = token !== s.morphProgress;
    s.morphProgress = token;
    if (s.morph && changed && s.morphOverride === null) {
      // A changed token moves there from the shape on screen; without motion, or before the first frame, it applies.
      if (wasDrawn && s.motion.enabled && s.motion.morph) scene.morphTo(s, shown, token);
      else scene.stopMorph(s);
    }
    updateShape(s);
    // The letters of a text surface (D-112): where the browser put them, read with the other measurements.
    const beforeGlyphs = s.glyphs?.key;
    if (s.role === "text" && !letters) loadLetters();
    s.glyphs = s.role === "text" && letters ? letters.readGlyphs(el, s.rect, lengthScale(s.scale)) : null;
    const material = materialKey(s);
    const r = before.region;
    if (
      before.source === record &&
      r?.x === region.x &&
      r.y === region.y &&
      r.width === region.width &&
      r.height === region.height &&
      before.width === s.rect.width &&
      before.height === s.rect.height &&
      before.dpr === s.dpr &&
      beforeFill === s.fill &&
      beforeMaterial === material &&
      beforeGlyphs === s.glyphs?.key
    )
      s.needsRender = false;
    s.material = material;
  }

  /**
   * The surface's box and scale, its corners, its backdrop, and the part of the source behind it: everything that
   * changes when it moves. Sets `s.source` and `s.region` when the surface lies over a usable source, and returns the
   * source. `moving`: the surface only moved, in consecutive passes, so samples of the last ones may be used (D-83).
   */
  function measureBox(
    s: SurfaceRecord,
    style: CSSStyleDeclaration,
    viewport: Rect,
    cache: ReturnType<typeof createSampleCache>,
    moving: boolean,
  ): SourceRecord | null {
    const el = s.element;
    s.source = null;
    s.region = null;
    s.scale = cache.scale(el);
    const parent = parentOf(el);
    const outer = parent ? cache.scale(parent) : UNIT_SCALE;
    const zoom = Number.parseFloat((style as { zoom?: string }).zoom ?? "") || 1;
    s.translation = { x: outer.x * zoom, y: outer.y * zoom };
    s.transformsOk = s.scale.ok && scaleAgrees(s.rect, el.offsetWidth, el.offsetHeight, s.scale);
    // The corners CSS renders are the geometry reference; what the field cannot represent keeps the CSS material.
    const corners = readCorners(style, s.rect.width, s.rect.height, s.scale.x, s.scale.y);
    s.cornersOk = corners.supported;
    s.radii = corners.radii;
    s.exponent = corners.exponent;
    const outline = restShape(s);
    cache.blockers.delete(el);
    const reuse: SampleReuse = {
      pass: counters.passes,
      time: passTime,
      previous: moving ? s.evidence : null,
      next: null,
      partial: false,
    };
    // Behind a modal dialog nothing can be hit: what is drawn stays drawn, at the place it is measured to have now (D-96).
    const drawn = s.path !== "css" && s.classification?.class === "B1" ? s.classification : null;
    const sampled =
      drawn?.sourceId !== undefined &&
      drawn.reason !== "background-source" &&
      cache.modal() &&
      !el.closest("dialog:modal")
        ? overSource(s.rect, drawn, drawn.sourceId, sources, cache)
        : classify(el, s.rect, viewport, sources, cache, (x, y) => shapeField(x, y, outline).d, reuse);
    const expected = sampled.reason === NOT_IN_VIEWPORT ? sourceAhead(s, cache) : null;
    const classification = expected ?? sampled;
    s.ahead = expected !== null;
    s.classification = classification;
    s.evidence = reuse.next;
    s.unsettled = reuse.partial;
    const at = { surface: s.rect, scrollX: view.scrollX, scrollY: view.scrollY };
    s.place = { ...at, media: null, mediaRect: EMPTY_RECT };
    // Remembered only if its box overlaps: otherwise the box cannot say when it no longer does.
    const blocker = classification.class === "B1" ? undefined : cache.blockers.get(el);
    s.blocker = blocker && overlaps(blocker, s.rect) ? blocker : null;
    if (classification.class !== "B1" || classification.sourceId === undefined) return null;
    const record = sources.byId(classification.sourceId);
    if (!record?.media) return null;
    const media = record.media;
    const { rect: mediaRect, scale: mediaScale, image } = cache.media(record);
    s.place = { ...at, media, mediaRect };
    if (!mediaScale.ok || !scaleAgrees(mediaRect, media.offsetWidth, media.offsetHeight, mediaScale))
      s.transformsOk = false;
    const region = image && regionInSource(s.rect, image.drawn, record.width, record.height);
    const visible = image && regionInSource(image.visible, image.drawn, record.width, record.height);
    if (!region || !visible) {
      // Unsupported object-position or non-finite values: keep the CSS material rather than guess.
      s.classification = { class: "B0", reason: "geometry-unsupported", sourceId: record.id };
      return null;
    }
    s.source = record;
    s.region = region;
    s.visibleRegion = visible;
    return record;
  }

  /**
   * Off the screen nothing can be hit. The surface most likely shows the last source, in document order, that it lies
   * over completely: its layer is drawn from that one, and is shown only after the samples have hit it (D-117). The paint
   * of a Background scene is not known without a sample.
   */
  function sourceAhead(s: SurfaceRecord, cache: ReturnType<typeof createSampleCache>): Classification | null {
    if (cache.background.sceneOf(s.element)) return null;
    let found: Classification | null = null;
    for (const record of sources.all()) {
      if (!record.media || record.state !== "ready" || !record.media.isConnected) continue;
      const over: Classification = { class: "B1", reason: "declared-source", sourceId: record.id };
      if (overSource(s.rect, over, record.id, sources, cache).class === "B1") found = over;
    }
    return found;
  }

  /** The engine moved or scaled the element (D-79): its box is read again; its material, read at rest, is kept. */
  function remeasure(s: SurfaceRecord, viewport: Rect, cache: ReturnType<typeof createSampleCache>): void {
    const { rect, region, material } = s;
    s.needsGeometry = false;
    s.rect = toRect(s.element.getBoundingClientRect());
    measureBox(s, getComputedStyle(s.element), viewport, cache, true);
    updateShape(s);
    s.material = materialKey(s);
    const same =
      rect.width === s.rect.width &&
      rect.height === s.rect.height &&
      region?.x === s.region?.x &&
      region?.y === s.region?.y &&
      region?.width === s.region?.width &&
      region?.height === s.region?.height &&
      material === s.material;
    if (!same) s.needsRender = true;
  }

  /** Geometric mean of a scale: CSS lengths without a direction (blur, bevel, merge distance) are multiplied by it. */
  function lengthScale(scale: ElementScale): number {
    return Math.sqrt(scale.x * scale.y);
  }

  /** Everything besides the border box that changes a layer's pixels. */
  function materialKey(s: SurfaceRecord): string {
    return JSON.stringify([
      s.opticalQuality,
      s.opticsReading?.text,
      s.radii,
      s.labelColor,
      s.designFill,
      s.visibleRegion,
      s.shape,
      s.scale,
    ]);
  }

  /** Reads the morph origin (`data-glass-morph` and the `--ab-glass-morph-*` tokens); invalid values disable it. */
  function readMorph(kind: string | null, style: CSSStyleDeclaration): MorphInputs | null {
    if (kind === null || !(SHAPE_KINDS as readonly string[]).includes(kind)) return null;
    const length = (name: string): number | null => {
      const v = style.getPropertyValue(name).trim();
      const n = Number.parseFloat(v);
      return /px$/.test(v) && Number.isFinite(n) && n >= 0 ? n : null;
    };
    // Logical alignment: start, center, end (inline, then block); start follows the surface's direction.
    const words = style.getPropertyValue("--ab-glass-morph-align").trim().toLowerCase().split(/\s+/);
    const rtl = style.direction === "rtl";
    const axis = (word: string | undefined, inline: boolean): number => {
      if (word === "start") return inline && rtl ? 1 : 0;
      if (word === "end") return inline && rtl ? 0 : 1;
      if (word === (inline ? "left" : "top")) return 0;
      if (word === (inline ? "right" : "bottom")) return 1;
      return 0.5;
    };
    return {
      kind: kind as ShapeKind,
      width: length("--ab-glass-morph-width"),
      height: length("--ab-glass-morph-height"),
      radius: length("--ab-glass-morph-radius"),
      x: axis(words[0], true),
      y: axis(words[1], false),
    };
  }

  /** The morph progress in use: `morph()` first, then the token; 1 without a morph origin. */
  function progressOf(s: SurfaceRecord): number {
    return s.morph ? (s.morphOverride ?? scene.morph(s) ?? s.morphProgress) : 1;
  }

  /** The surface's own shape: its border box with its computed corners (border-box CSS px). */
  function restShape(s: SurfaceRecord): Shape {
    const { width, height } = s.rect;
    return boxShape(s.exponent > CIRCULAR ? "squircle" : "rect", 0, 0, width, height, s.radii, s.exponent);
  }

  /** Recomputes the surface's own shape and the shape drawn now: own, morphing, or deformed (border-box viewport px). */
  function updateShape(s: SurfaceRecord): void {
    s.rest = restShape(s);
    const base = morphedShape(s);
    const d = s.deformation;
    s.shape = d ? deformShape(base, { ...d, maxInset: d.maxInset * lengthScale(s.scale) }) : base;
  }

  function morphedShape(s: SurfaceRecord): Shape {
    const w = s.rect.width;
    const h = s.rect.height;
    const t = progressOf(s);
    const m = s.morph;
    if (!m || t >= 1) return s.rest;
    // The origin box lies inside the border box; the morph never leaves the surface's own layer. Without a size a
    // circle is a square of the shorter side, aligned like any origin; other shapes take the whole box.
    const side = Math.min(w, h);
    const fw = Math.min(w, m.width === null ? (m.kind === "circle" ? side : w) : m.width * s.scale.x);
    const fh = Math.min(h, m.height === null ? (m.kind === "circle" ? side : h) : m.height * s.scale.y);
    const r = m.radius === null ? null : m.radius * lengthScale(s.scale);
    const radii = r === null ? s.rest.radii : ([r, r, r, r] as const);
    const origin = boxShape(
      m.kind,
      (w - fw) * m.x,
      (h - fh) * m.y,
      fw,
      fh,
      radii,
      m.kind === "squircle" ? SQUIRCLE : CIRCULAR,
    );
    return interpolateShape(origin, s.rest, t);
  }

  /** The shape kind of a surface for diagnostics, from its geometry. */
  function kindOf(s: SurfaceRecord): ShapeKind {
    const shape = s.shape;
    if (shape.exponent > CIRCULAR + 1e-6) return "squircle";
    const r = Math.min(...shape.radii);
    if (r >= Math.min(shape.hw, shape.hh) - 0.25) return Math.abs(shape.hw - shape.hh) < 0.25 ? "circle" : "capsule";
    return "rect";
  }

  /** The path a surface should take now, and why. `backend-loading` surfaces count as demand. */
  function decide(s: SurfaceRecord): { path: RenderPath; reason: string } {
    const css = (reason: string): { path: RenderPath; reason: string } => ({ path: "css", reason });
    if (!s.materialActive) return css("css-material-inactive");
    if (s.rimOnly) return css("container");
    if (!aboveLite(s.quality)) return css("quality-lite");
    if (s.reducedTransparency) return css("reduced-transparency");
    if (s.quality === "auto" && governor.level === "lite") return css("adaptive-lite");
    if (doc.hidden || paused) return css("document-hidden");
    if (!s.visible) return css("offscreen");
    // Values read during a CSS transition are intermediate; the CSS material animates until it ends (D-61).
    if (s.transitioning) return css("transition");
    if (!descriptor) return css("no-backend");
    // Before the backdrop: a rotated box also misses some of its samples, which says nothing about the backdrop.
    if (!s.transformsOk) return css("transform-unsupported");
    const cls = s.classification;
    if (!cls || cls.class !== "B1")
      return css(`backdrop-${(cls?.class ?? "b0").toLowerCase()}:${cls?.reason ?? "unclassified"}`);
    if (!s.source || s.source.state !== "ready") return css(`source-${s.source?.state ?? "missing"}`);
    // A GPU silhouette that differs from the CSS shape is never shown (D-77).
    if (!s.cornersOk) return css("corner-geometry-unsupported");
    // Letters the field cannot draw faithfully, such as vertical writing (D-112).
    if (s.role === "text" && !s.glyphs) return css(letters ? "text-unsupported" : "text-loading");
    // Measured geometry would be outdated within a frame (D-73).
    if (s.geometryAnimating) return css("geometry-animating");
    if (s.scroll !== "together") return css("scroll-independent");
    if (cls.reason === "background-source" && overflowOf(s) > 0.01) return css("background-shape-overflow");
    // A layer is a child of its surface: it would scroll away with the content.
    if (s.scrolls) return css("surface-scrolls");
    if (backendState === "failed") return css("backend-failed");
    if (backendState === "lost") return css("context-lost");
    if (backendState !== "ready") return css("backend-loading");
    return { path: "layer", reason: s.ahead ? "ahead" : "layer" };
  }

  function layerDemand(): boolean {
    for (const s of surfaces.values()) {
      const d = decide(s);
      if (d.path === "layer" || LOADING.test(d.reason)) return true;
    }
    return false;
  }

  function backendSurface(s: SurfaceRecord): BackendSurface | null {
    const record = s.source;
    const layer = s.layer;
    // The last check before a backend: never pass non-finite or empty geometry.
    if (
      !record ||
      record.state !== "ready" ||
      !layer ||
      !s.region ||
      !isUsableRect(s.region) ||
      !s.visibleRegion ||
      !(layer.pixelWidth > 0 && layer.pixelHeight > 0) ||
      !record.media ||
      record.kind === "uniform" ||
      record.kind === "unsupported"
    )
      return null;
    // The surface's own shape matches the layer's pixel size. The other shapes scale to the same coordinate space.
    const pw = layer.pixelWidth;
    const ph = layer.pixelHeight;
    const sh = s.shape;
    const { pad } = s;
    const w = Math.max(s.rect.width, 1e-6);
    const h = Math.max(s.rect.height, 1e-6);
    const sx = pw / (w + 2 * pad);
    const sy = ph / (h + 2 * pad);
    // A text surface is drawn in the shape of its letters (D-112); the field is made again only when they change.
    let text: TextField | null = null;
    if (s.role === "text") {
      if (!s.glyphs || !letters) return null;
      if (s.field?.key !== `${s.glyphs.key}|${pw}x${ph}`) s.field = letters.textField(s.glyphs, pw, ph);
      text = s.field;
      if (!text) return null;
    }
    const shape: BackendShape = {
      ...shapeInputs(s),
      box:
        sh === s.rest && pad === 0
          ? [pw / 2, ph / 2, pw / 2, ph / 2]
          : [(sh.cx + pad) * sx, (sh.cy + pad) * sy, sh.hw * sx, sh.hh * sy],
      radii: [sh.radii[0] * s.dpr, sh.radii[1] * s.dpr, sh.radii[2] * s.dpr, sh.radii[3] * s.dpr],
      exponent: sh.exponent,
    };
    return {
      id: s.id,
      element: s.element,
      layer: layer.canvas,
      pixelWidth: pw,
      pixelHeight: ph,
      source: backendSource(record, record.media),
      region:
        pad === 0
          ? s.region
          : {
              x: s.region.x - (pad * s.region.width) / w,
              y: s.region.y - (pad * s.region.height) / h,
              width: (s.region.width * (w + 2 * pad)) / w,
              height: (s.region.height * (h + 2 * pad)) / h,
            },
      fill: s.fill,
      visible: s.visibleRegion,
      dpr: s.dpr * lengthScale(s.scale),
      radii: s.radii.map((r) => r / lengthScale(s.scale)) as unknown as Radii,
      quality: s.opticalQuality,
      optics: s.optics,
      designFill: s.designFill,
      labelColor: s.labelColor,
      shapes: [shape],
      ...pointerIn(s, { x: s.rect.x - pad, y: s.rect.y - pad }, s.dpr),
      ...(text ? { text } : {}),
    };
  }

  /** The pointer's light on a layer whose origin is at `origin` (viewport px). */
  function pointerIn(
    s: SurfaceRecord,
    origin: { x: number; y: number },
    k: number,
  ): { pointer?: { x: number; y: number; radius: number } } {
    if (!s.pointer || s.glow <= 0) return {};
    const radius = Math.min(140, Math.max(24, Math.max(s.rect.width, s.rect.height) * 0.5));
    return { pointer: { x: (s.pointer.x - origin.x) * k, y: (s.pointer.y - origin.y) * k, radius: radius * k } };
  }

  /** How far the drawn shape leaves the surface's border box, in viewport px. */
  function overflowOf(s: SurfaceRecord): number {
    const { cx, cy, hw, hh } = s.shape;
    return Math.max(0, hw - cx, hh - cy, cx + hw - s.rect.width, cy + hh - s.rect.height);
  }

  function backendSource(
    record: SourceRecord,
    media: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  ): BackendSurface["source"] {
    return {
      id: record.id,
      kind: record.kind as "image" | "video" | "canvas",
      element: media,
      version: record.version,
      width: record.width,
      height: record.height,
    };
  }

  /** The per-shape material inputs of a surface. */
  function shapeInputs(s: SurfaceRecord): Omit<BackendShape, "box" | "radii" | "exponent"> {
    return {
      id: s.id,
      element: s.element,
      region: s.region as SourceRegion,
      fill: s.fill,
      designFill: s.designFill,
      labelColor: s.labelColor,
      optics: s.optics,
      glow: s.glow,
    };
  }

  /** The backend view of a group's shared layer: every member's shape, offset into the layer (D-76). */
  function backendGroup(g: GroupRecord): BackendSurface | null {
    const first = g.members[0];
    const record = first?.source;
    const layer = g.layer;
    if (
      !first ||
      !record ||
      record.state !== "ready" ||
      !record.media ||
      record.kind === "uniform" ||
      record.kind === "unsupported" ||
      !layer ||
      !g.region ||
      !isUsableRect(g.region) ||
      !first.visibleRegion ||
      !(layer.pixelWidth > 0 && layer.pixelHeight > 0) ||
      g.members.some((m) => m.source !== record || !m.region)
    )
      return null;
    const sx = layer.pixelWidth / Math.max(g.rect.width, 1e-6);
    const sy = layer.pixelHeight / Math.max(g.rect.height, 1e-6);
    const pointed = g.members.find((m) => m.pointer && m.glow > 0);
    const shapes = g.members.map((m): BackendShape => {
      const sh = m.shape;
      const dx = m.rect.x - g.rect.x;
      const dy = m.rect.y - g.rect.y;
      return {
        ...shapeInputs(m),
        box: [(sh.cx + dx) * sx, (sh.cy + dy) * sy, sh.hw * sx, sh.hh * sy],
        radii: [sh.radii[0] * sx, sh.radii[1] * sx, sh.radii[2] * sx, sh.radii[3] * sx],
        exponent: sh.exponent,
      };
    });
    return {
      id: g.id,
      element: g.element,
      layer: layer.canvas,
      pixelWidth: layer.pixelWidth,
      pixelHeight: layer.pixelHeight,
      source: backendSource(record, record.media),
      region: g.region,
      fill: first.fill,
      visible: first.visibleRegion,
      dpr: first.dpr * lengthScale(first.scale),
      radii: [0, 0, 0, 0],
      quality: first.opticalQuality,
      optics: first.optics,
      designFill: first.designFill,
      labelColor: first.labelColor,
      shapes,
      merge: mergeConstants({
        distance: g.merge.distance * lengthScale(g.scale) * sx,
        smoothness: g.merge.smoothness,
      }),
      ...(pointed ? pointerIn(pointed, g.rect, sx) : {}),
    };
  }

  /** Shows the drawn layer of a surface, softly where people have watched the CSS material until now. */
  function reveal(s: SurfaceRecord): void {
    const { layer } = s;
    if (!layer) return;
    if (layer.suspended) resumeLayer(layer);
    // A morph that differs from the surface's own shape hides the CSS material (it would show around it).
    const own = s.shape === s.rest;
    share(s, !own);
    // A morph has no shadow; a pressed or stretched surface keeps the one it has at rest, but not twice in focus.
    const casts = !own && s.deformation && progressOf(s) >= 1 && !s.element.matches(":focus-visible");
    castShadow(layer, casts ? s.shape : null, s.shadow, s.scale, s.borderLeft, s.borderTop);
    if (s.waited && own && s.motion.enabled && !s.motion.reduced) fadeIn(layer);
    s.waited = false;
  }

  /** No member of the group is known to be on the screen: its layer waits for the first one. */
  const hidden = (g: GroupRecord): boolean => g.members.every((m) => m.ahead);

  function revealGroup(g: GroupRecord): void {
    if (g.layer?.suspended) resumeLayer(g.layer);
    for (const m of g.members) share(m, true);
  }

  function draw(list: SurfaceRecord[], groupList: GroupRecord[] = []): void {
    if (!backend || (!list.length && !groupList.length)) return;
    const batch: BackendSurface[] = [];
    const drawn: SurfaceRecord[] = [];
    const drawnGroups: GroupRecord[] = [];
    for (const s of list) {
      const item = backendSurface(s);
      if (!item) continue;
      batch.push(item);
      drawn.push(s);
    }
    for (const g of groupList) {
      const item = backendGroup(g);
      if (!item) continue;
      batch.push(item);
      drawnGroups.push(g);
    }
    if (!batch.length) return;
    try {
      backend.render(batch);
      for (const s of list) {
        s.needsRender = false;
        s.renderedVersion = s.source?.version ?? -1;
      }
      for (const s of drawn) {
        if (!s.ahead) reveal(s);
      }
      for (const g of drawnGroups) {
        g.needsRender = false;
        g.renderedVersion = g.members[0]?.source?.version ?? -1;
        for (const m of g.members) {
          m.needsRender = false;
          m.renderedVersion = g.renderedVersion;
        }
        if (!hidden(g)) revealGroup(g);
      }
    } catch (error) {
      backendError = error instanceof Error ? error.message : String(error);
      disposeBackend("backend-failed");
      backendState = "failed";
      schedule();
    }
  }

  /** Redraws layers fed by `record` at once (video frames, canvas invalidation): same frame, no measurement. */
  function renderSource(record: SourceRecord): void {
    if (stopped || !backend) return;
    const list: SurfaceRecord[] = [];
    for (const s of surfaces.values())
      if (s.source === record && s.onScreen && s.layer && !s.layer.suspended && s.path === "layer") list.push(s);
    const groupList: GroupRecord[] = [];
    for (const g of groups.values())
      if (g.layer && !g.layer.suspended && g.members[0]?.source === record && g.members.some((m) => m.onScreen))
        groupList.push(g);
    const started = performance.now();
    draw(list, groupList);
    const drawn = [...list, ...groupList.flatMap((g) => g.members)];
    sampleFrame(started, performance.now() - started, false, drawn);
  }

  /**
   * The members each group draws on its shared layer this pass (D-76): surfaces that would get their own layer,
   * take part in merging, and lie over the group's most common source; at least two, at most MAX_SHAPES, in
   * document order. Reads the group element's merge tokens.
   */
  function planGroups(cache: ReturnType<typeof createSampleCache>): Map<GroupRecord, SurfaceRecord[]> {
    const plans = new Map<GroupRecord, SurfaceRecord[]>();
    const instance = backend;
    if (!instance || (!instance.shapes && !instance.prepareShapes)) return plans;
    const candidates = new Map<GroupRecord, SurfaceRecord[]>();
    for (const s of surfaces.values()) {
      if (!s.group || s.mergeOff || !s.source || decide(s).path !== "layer") continue;
      // The merged field can paint between the individually verified Background surfaces.
      if (s.classification?.reason === "background-source") continue;
      const list = candidates.get(s.group) ?? [];
      list.push(s);
      candidates.set(s.group, list);
    }
    for (const [g, list] of candidates) {
      if (!g.element.isConnected) continue;
      const bySource = new Map<SourceRecord, SurfaceRecord[]>();
      for (const s of list) {
        const same = bySource.get(s.source as SourceRecord) ?? [];
        same.push(s);
        bySource.set(s.source as SourceRecord, same);
      }
      let best: SurfaceRecord[] = [];
      for (const same of bySource.values()) if (same.length > best.length) best = same;
      if (best.length < 2) continue;
      if (!instance.shapes) {
        prepareShapes(instance);
        return plans;
      }
      best.sort((a, b) => (a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      const style = getComputedStyle(g.element);
      const distance = Number.parseFloat(style.getPropertyValue("--ab-glass-merge-distance"));
      const smoothness = Number.parseFloat(style.getPropertyValue("--ab-glass-merge-smoothness"));
      g.scale = cache.scale(g.element);
      g.motionConfig = readMotion(style, { reduced: resolve(g.element, resolveOptions).reducedMotion, drag: null });
      const token = Number.isFinite(distance) ? Math.min(128, Math.max(0, distance)) : 16;
      if (g.mergeToken !== null && g.mergeToken !== token) {
        // A changed token moves there from the distance on screen; without motion, or before a layer, it applies.
        if (g.layer && g.motionConfig.enabled && g.motionConfig.merge) scene.mergeTo(g, g.merge.distance, token);
        else scene.release(g);
      }
      g.mergeToken = token;
      g.merge = {
        distance: Math.max(0, scene.merge(g) ?? token),
        smoothness: Number.isFinite(smoothness) ? Math.min(1, Math.max(0, smoothness)) : 1,
      };
      plans.set(g, best.slice(0, MAX_SHAPES));
    }
    return plans;
  }

  // The pass.

  function pass(time: number): void {
    if (stopped) return;
    const chained = consecutive;
    const started = performance.now();
    passTime = started;
    passFrame = doc.timeline.currentTime;
    counters.passes++;
    updatingMotion = true;
    try {
      scene.update(time);
    } finally {
      updatingMotion = false;
    }
    if (pending.removal) {
      pending.removal = false;
      sources.checkConnected();
      for (const s of [...surfaces.values()]) if (!s.element.isConnected) unregisterSurface(s);
      for (const [root, observer] of roots) {
        if (root !== doc && !(root as ShadowRoot).host.isConnected) {
          observer.disconnect();
          roots.delete(root);
        }
      }
    }
    for (const el of pending.sourceChecks) {
      if (el.isConnected && el.hasAttribute(N.source)) registerSource(el);
      else if (sources.get(el)) sources.unregister(el, "undeclared");
    }
    for (const el of pending.added) if (el.isConnected) discoverAdded(el);
    sources.refreshImages();
    for (const el of pending.config) {
      if (!el.isConnected) continue;
      for (const s of [...surfaces.values()]) if (containsFlat(el, s.element)) evaluateCandidate(s.element);
      discoverAdded(el);
    }
    for (const el of pending.within)
      for (const s of surfaces.values()) if (containsFlat(el, s.element)) s.needsMeasure = true;
    for (const el of pending.candidates) {
      evaluateCandidate(el);
      const s = surfaces.get(el as HTMLElement);
      if (s) s.needsMeasure = true;
    }
    if (pending.all) for (const s of surfaces.values()) s.needsMeasure = true;
    for (const record of pending.geometry) {
      if (record.state === "disposed") continue;
      sources.presentationChanged(record);
      // The source may now lie under surfaces that were not over it before.
      const el = record.media ?? record.element;
      if (!el.isConnected) continue;
      const box = toRect(el.getBoundingClientRect());
      for (const s of surfaces.values()) if (!s.needsMeasure && intersect(s.rect, box).width > 0) s.needsMeasure = true;
    }
    reclassifyUnder(pending.added);
    reclassifyUnder(pending.shown);
    pending.shown.clear();
    followSources();
    const compare = pending.layout;
    pending.layout = false;
    let moved = false;
    if (compare) moved = comparePlaces(false);
    for (const s of surfaces.values()) {
      if (!s.unsettled || s.needsMeasure || s.needsGeometry) continue;
      // It rests: all of its samples are taken again.
      s.evidence = null;
      s.needsGeometry = true;
    }
    pending.geometry.clear();
    pending.added.clear();
    pending.config.clear();
    pending.within.clear();
    pending.candidates.clear();
    pending.sourceChecks.clear();
    pending.all = false;

    // A group is measured as a whole, so its members' rectangles come from the same layout. The CSS material of
    // surfaces whose material the engine draws is shown again first, so the measurement reads it as authored.
    for (const g of groups.values()) {
      if (g.members.some((m) => m.needsMeasure)) for (const m of g.members) m.needsMeasure = true;
    }
    for (const s of surfaces.values()) if (s.needsMeasure && s.shared) staleSurface(s);

    // Reads first: every measurement of the pass, then every write.
    const viewport = viewportRect();
    const cache = createSampleCache(prefix, viewport);
    const animations = new Map<Element, boolean>();
    const dpr = view.devicePixelRatio || 1;
    for (const s of surfaces.values()) {
      if (s.needsMeasure) measure(s, viewport, cache, dpr, animations);
      else if (s.needsGeometry) {
        // A moving surface that is drawn keeps its material; any other is measured as a whole.
        if (s.path === "layer" || s.path === "group") remeasure(s, viewport, cache);
        else measure(s, viewport, cache, dpr, animations);
      }
    }
    const plans = planGroups(cache);
    const grouped = new Set<SurfaceRecord>();
    for (const members of plans.values()) for (const m of members) grouped.add(m);

    let demandLayers = false;
    let resumed = false;
    const render: SurfaceRecord[] = [];
    for (const s of surfaces.values()) {
      const decision = grouped.has(s) ? { path: "group" as const, reason: "group" } : decide(s);
      s.path = decision.path;
      s.pathReason = decision.reason;
      if (LOADING.test(decision.reason)) {
        // The backend is prepared while the picture loads, not after it.
        demandLayers = true;
        if (s.onScreen) s.waited = true;
      }
      if (decision.path === "group") {
        // Drawn on the group's shared layer; its own layer (if any) goes.
        demandLayers = true;
        if (s.refracted) refract(s, null);
        if (s.layer) {
          releaseLayer(s);
          s.needsRender = true;
        }
        continue;
      }
      if (decision.path !== "layer") {
        releaseLayer(s);
        s.needsRender = false; // the CSS material needs no rendering
        if (s.refraction !== null || s.refracted !== null) refract(s, melted.has(s) ? null : s.refraction);
        continue;
      }
      if (s.refracted) refract(s, null);
      demandLayers = true;
      if (!s.layer) {
        s.layer = createLayer(s.element, s.position);
        counters.layers++;
        s.element.toggleAttribute(FITS_ATTRIBUTE, s.scroller);
        s.needsRender = true;
      } else if (ensureAttached(s.layer, s.position)) {
        counters.reinsertions++;
        s.needsRender = true;
      }
      noteLayerStyle(s.layer);
      // The layer grows with a deformation, in steps, and returns to the border box when the motion ends.
      const overflow = overflowOf(s);
      const wanted = overflow > 0.02 ? Math.ceil((overflow + 1) / 8) * 8 : 0;
      const pad = s.deformation ? Math.max(s.pad, wanted) : wanted;
      if (pad !== s.pad) {
        s.pad = pad;
        s.needsRender = true;
      }
      if (placeLayer(s.layer, s.rect, s.scale, s.borderLeft, s.borderTop, s.dpr, s.pad)) s.needsRender = true;
      if (s.ahead) suspendLayer(s.layer);
      if (s.needsRender || (s.onScreen && outdated(s))) render.push(s);
      else if (s.layer.suspended && !s.ahead) {
        // Re-measured after an invalidation and nothing changed: the pixels are still valid.
        reveal(s);
        resumed = true;
      }
    }
    melt(dpr);
    // Groups: the shared layer covers the members plus the furthest a junction can bulge (half the merge distance).
    const renderGroups: GroupRecord[] = [];
    for (const g of [...groups.values()]) {
      const members = plans.get(g) ?? [];
      const inUse = [...surfaces.values()].some((s) => s.group === g);
      if (members.length < 2 || !g.element.isConnected) {
        if (g.layer || g.members.length) {
          releaseGroupLayer(g);
          for (const m of g.members) if (!grouped.has(m)) m.needsRender = true;
          g.members = [];
        }
        if (!inUse) {
          scene.release(g);
          groups.delete(g.element);
        }
        continue;
      }
      if (members.length !== g.members.length || members.some((m, i) => m !== g.members[i])) {
        for (const m of g.members) if (!members.includes(m)) share(m, false);
        g.needsRender = true;
      }
      g.members = members;
      const first = members[0] as SurfaceRecord;
      // While the distance is animated the layer covers the larger of both ends, so it is not resized every frame.
      const reach = Math.max(g.merge.distance, g.mergeToken ?? 0) * lengthScale(g.scale);
      let pad = reach / 2 + 2;
      for (const m of members) pad = Math.max(pad, reach / 2 + 2 + overflowOf(m));
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const m of members) {
        x0 = Math.min(x0, m.rect.x);
        y0 = Math.min(y0, m.rect.y);
        x1 = Math.max(x1, m.rect.x + m.rect.width);
        y1 = Math.max(y1, m.rect.y + m.rect.height);
      }
      let box: Rect = { x: x0 - pad, y: y0 - pad, width: x1 - x0 + pad * 2, height: y1 - y0 + pad * 2 };
      if (members.some((m) => scene.moving(m) || m.deformation)) {
        // Members in motion: the layer's edges move in steps of 16 px, so its bitmap is rarely reallocated.
        const step = 16;
        const x = Math.floor(box.x / step) * step;
        const y = Math.floor(box.y / step) * step;
        box = {
          x,
          y,
          width: Math.ceil((box.x + box.width) / step) * step - x,
          height: Math.ceil((box.y + box.height) / step) * step - y,
        };
      }
      if (!g.layer) {
        g.layer = createLayer(g.element, "", true);
        counters.layers++;
        g.needsRender = true;
      } else if (ensureAttached(g.layer, "")) {
        counters.reinsertions++;
        g.needsRender = true;
      }
      noteLayerStyle(g.layer);
      if (placeLayerAt(g.layer, box, g.scale, first.dpr)) g.needsRender = true;
      g.rect = box;
      // The layer's rectangle in source pixels, from the first member's mapping (all share the source and its fit).
      const r = first.region as SourceRegion;
      const ksx = r.width / Math.max(first.rect.width, 1e-6);
      const ksy = r.height / Math.max(first.rect.height, 1e-6);
      const region: SourceRegion = {
        x: r.x + (box.x - first.rect.x) * ksx,
        y: r.y + (box.y - first.rect.y) * ksy,
        width: box.width * ksx,
        height: box.height * ksy,
      };
      // Compared over the source: scrolling moves the box, and changes nothing that is drawn.
      if (
        !g.region ||
        (["x", "y", "width", "height"] as const).some((k) => Math.abs(region[k] - (g.region?.[k] ?? 0)) > 1e-3)
      )
        g.needsRender = true;
      g.region = region;
      if (hidden(g)) suspendGroup(g, false);
      const seen = members.some((m) => m.onScreen);
      if (members.some((m) => m.needsRender) || (seen && g.renderedVersion !== first.source?.version))
        g.needsRender = true;
      if (g.needsRender) renderGroups.push(g);
      else if (g.layer.suspended && !hidden(g)) {
        revealGroup(g);
        resumed = true;
      }
    }
    if (demandLayers) ensureBackend();
    else if (backendState === "loading")
      disposeBackend(); // nothing was ready yet: cancel instead of waiting
    else scheduleRelease();
    for (const s of render) if (s.layer?.suspended && !s.ahead) resumed = true;
    for (const g of renderGroups) if (g.layer?.suspended && !hidden(g)) resumed = true;
    draw(render, renderGroups);
    // After layers were shown again, look once more in the next frame: a change made later in this frame (by an
    // animation frame callback that runs after this one) is then measured before that frame is painted, instead
    // of one frame later. Nothing is scheduled once a frame passes without such a change.
    if (resumed) schedule();

    // Video frames only while a visible layer shows the video and the page is visible.
    for (const record of sources.all()) {
      if (record.kind !== "video") continue;
      let wanted = false;
      if (!doc.hidden && !paused)
        for (const s of surfaces.values())
          if (s.source === record && s.onScreen && (s.path === "layer" || s.path === "group")) wanted = true;
      sources.setFramesWanted(record, wanted);
    }

    const demand = [...surfaces.values()].some(
      (s) => !s.rimOnly && s.materialActive && aboveLite(s.quality) && !s.reducedTransparency,
    );
    if (demand !== lastDemand) {
      lastDemand = demand;
      hooks.onDemand?.(demand);
    }
    scene.sync(surfaces.values());
    if (scene.active || [...surfaces.values()].some((s) => s.unsettled)) schedule();
    if (compare && watching > 0) {
      watching = moved ? WATCH_FRAMES : watching - 1;
      if (watching > 0) {
        pending.layout = true;
        schedule();
      }
    }
    consecutive = scene.active || watching > 0;
    counters.lastPassMs = performance.now() - started;
    counters.maxPassMs = Math.max(counters.maxPassMs, counters.lastPassMs);
    if (render.length || renderGroups.length)
      sampleFrame(time, counters.lastPassMs, chained, [...render, ...renderGroups.flatMap((g) => g.members)]);
  }

  // Document-level listeners (one each).

  const markAll = (): void => {
    pending.all = true;
    schedule();
  };
  const viewportChanged = (): void => {
    sources.refreshImages();
    for (const s of surfaces.values()) if (s.classification?.reason === "background-source") staleSurface(s);
    markAll();
  };
  let scrollTimer: number | null = null;
  const scrollSettled = (): void => {
    if (scrollTimer !== null) view.clearTimeout(scrollTimer);
    scrollTimer = null;
    // Layered surfaces scroll with their source; only the others can see different content now, and those of which no
    // more than a part was sampled.
    for (const s of surfaces.values())
      if ((s.path !== "layer" && s.path !== "group") || (s.partial && !s.ahead)) s.needsMeasure = true;
    schedule();
  };
  const onScroll = (event: Event): void => {
    const target = event.target;
    const viewport = viewportRect();
    let affected = false;
    for (const s of surfaces.values()) {
      if (s.needsMeasure) continue;
      const late = !s.onScreen && s.visible && (waits(s) || outdated(s));
      if (!late && s.classification?.reason !== "background-source") continue;
      if (isElement(target) && !containsFlat(target, s.element)) continue;
      if (late) {
        // It comes onto the screen: it is sampled, or drawn again, in this frame and not after the scroll.
        const seen = intersect(toRect(s.element.getBoundingClientRect()), viewport);
        if (!(seen.width > 0 && seen.height > 0)) continue;
        s.onScreen = true;
        if (waits(s)) s.needsMeasure = true;
        affected = true;
        continue;
      }
      // The source and surface move together, but a viewport or scroll clip can narrow the visible crop.
      staleSurface(s);
      affected = true;
    }
    if (affected) schedule();
    if (scrollTimer !== null) view.clearTimeout(scrollTimer);
    scrollTimer = view.setTimeout(scrollSettled, 150);
  };
  scope.listen(view, "resize", viewportChanged);
  if (view.visualViewport) scope.listen(view.visualViewport, "resize", viewportChanged);
  scope.listen(doc, "visibilitychange", () => {
    // Nothing is animated in the background: motion ends on its targets, and no frames run until the page returns.
    if (doc.hidden) scene.finish();
    markAll();
  });
  // Transitions of a surface's own properties (BUILD_AND_DISTRIBUTION.md section 8.3, geometry row). Events from
  // a shadow tree reach the document retargeted to the host, so the real target is taken from the composed path,
  // and observed shadow roots get the same listeners (closed roots hide their path).
  const onTransition = (event: Event): void => {
    const target = event.composedPath()[0] ?? event.target;
    if (!isElement(target) || isLayer(target)) return;
    // It can also move surfaces outside the element (D-81): follow it, and compare once more when it ends.
    const starts = event.type === "transitionrun" || event.type === "animationstart";
    if (event.type.startsWith("transition") && !movesOthers((event as TransitionEvent).propertyName)) {
      // Only the element itself moves, or nothing.
    } else if (!starts) checkLayout();
    else if (event.type === "transitionrun" || animationMovesOthers(target)) watchLayout();
    const s = surfaces.get(target as HTMLElement);
    if (invalidateBackgroundPaint(target)) schedule();
    if (!s) {
      // A transition or animation of another element matters when it can move a surface or a source (D-73): the
      // affected surfaces are re-measured when it starts (the CSS material shows while it runs) and when it ends.
      if (event.type.startsWith("transition") && !movesGeometry((event as TransitionEvent).propertyName)) return;
      if (invalidateWithin(target)) schedule();
      return;
    }
    // The engine draws the material of a group member or a morphing surface; a transition that moves nothing
    // (a hover color) does not change what it draws (D-76).
    if (
      event.type.startsWith("transition") &&
      (s.group !== null || s.morph !== null) &&
      !movesGeometry((event as TransitionEvent).propertyName)
    )
      return;
    // Hover and press colors of a drawn surface with motion: the engine shows the response itself (D-79). A change of
    // the configuration, theme, or class has invalidated the surface before its transition starts; D-61 applies to it.
    if (event.type.startsWith("transition") && quietTransition((event as TransitionEvent).propertyName)) {
      if (event.type !== "transitionrun") {
        if (s.quiet) {
          s.quiet = false;
          if (s.quietRead) {
            s.quietRead = false;
            s.needsMeasure = true;
            schedule();
          }
          return;
        }
      } else if (
        s.motion.enabled &&
        (s.path === "layer" || s.path === "group") &&
        !s.needsMeasure &&
        s.layer?.suspended !== true
      ) {
        s.quiet = true;
        return;
      }
      s.quiet = false;
    }
    if (event.type === "transitionrun") {
      s.transitioning = true;
      if (s.group?.layer && s.group.members.includes(s)) suspendGroup(s.group);
      if (s.layer) {
        releaseLayer(s);
        s.path = "css";
        s.pathReason = "transition";
      }
    } else s.needsMeasure = true;
    schedule();
  };
  // A <link> stylesheet applies when it loads; `load` does not bubble, so it is captured.
  const onLoad = (event: Event): void => {
    const target = event.target;
    if (isElement(target) && target.localName === "link" && /\bstylesheet\b/i.test(target.getAttribute("rel") ?? "")) {
      invalidateAll();
      schedule();
    } else checkLayout(); // an image or a frame that loaded may have a size now
  };
  listenTransitions = (root: Document | ShadowRoot): void => {
    for (const type of [
      "transitionrun",
      "transitionend",
      "transitioncancel",
      "animationstart",
      "animationend",
      "animationcancel",
    ]) {
      scope.listen(root, type, onTransition, { capture: true, passive: true });
    }
    scope.listen(root, "load", onLoad, { capture: true, passive: true });
    scope.listen(root, "scroll", onScroll, { capture: true, passive: true });
    scope.listen(root, "scrollend", scrollSettled, { capture: true, passive: true });
  };
  listenTransitions(doc);
  scope.listen(view, "pagehide", () => {
    paused = true;
    markAll();
  });
  scope.listen(view, "pageshow", () => {
    paused = false;
    pending.removal = true;
    markAll();
  });
  scope.listen(
    doc,
    "toggle",
    (event) => {
      if (isElement(event.target)) {
        pending.config.add(event.target);
        invalidateBackgroundPaint(event.target);
      }
      checkLayout();
      schedule();
    },
    { capture: true },
  );
  // States that change the layout without a mutation: form values, focus, and hover styles (D-81). Pointer events are
  // frequent, so the comparison is throttled and costs one rectangle per visible surface.
  const onBackgroundState = (event: Event): void => {
    const target = event.composedPath()[0] ?? event.target;
    const owner = isElement(target) && backgroundSceneOf(target, prefix);
    if (owner && invalidateBackgroundPaint(owner)) schedule();
  };
  const onLayoutState = (event: Event): void => {
    onBackgroundState(event);
    checkLayout();
  };
  for (const type of ["input", "change", "focusin", "focusout", "pointerover"])
    scope.listen(doc, type, onLayoutState, { capture: true, passive: true });
  for (const type of ["pointerout", "pointerdown", "pointerup"])
    scope.listen(doc, type, onBackgroundState, { capture: true, passive: true });
  if ("fonts" in doc) {
    scope.listen(doc.fonts, "loadingdone", checkLayout);
    // A font that loads changes the shapes of letters, even where nothing moves (D-112).
    scope.listen(doc.fonts, "loadingdone", () => {
      let text = false;
      for (const s of surfaces.values()) {
        if (s.role !== "text") continue;
        s.needsMeasure = true;
        text = true;
      }
      if (text) schedule();
    });
  }
  for (const query of [
    MEDIA.reducedTransparency,
    MEDIA.moreContrast,
    MEDIA.forcedColors,
    MEDIA.reducedMotion,
    MEDIA.dark,
  ]) {
    scope.listen(view.matchMedia(query), "change", markAll);
  }
  let resolution: Scope | null = null;
  const watchResolution = (): void => {
    resolution?.dispose();
    resolution = scope.child();
    resolution.listen(view.matchMedia(`(resolution: ${view.devicePixelRatio || 1}dppx)`), "change", () => {
      watchResolution();
      viewportChanged();
    });
  };
  watchResolution();
  scope.onDispose(() => {
    if (scrollTimer !== null) view.clearTimeout(scrollTimer);
    if (releaseTimer !== null) view.clearTimeout(releaseTimer);
    if (checkTimer !== null) view.clearTimeout(checkTimer);
    if (raiseTimer !== null) view.clearTimeout(raiseTimer);
  });

  observeRoot(doc);
  schedule();

  const info = (s: SurfaceRecord): SurfaceInfo => ({
    element: s.element,
    role: s.role,
    materialActive: s.materialActive,
    quality: s.quality,
    visible: s.visible,
    classification: s.classification,
    scroll: s.scroll,
    path: s.path,
    pathReason: s.pathReason,
    refracted: s.refracted !== null,
    rect: s.rect,
    shape: { kind: kindOf(s), exponent: s.shape.exponent, morph: progressOf(s) },
    group: s.group ? s.group.name : null,
    scale: { x: s.scale.x, y: s.scale.y },
  });

  return {
    attach(element, role) {
      if (stopped || !ROLES.has(role)) return;
      explicitRoles.set(element, role);
      evaluateCandidate(element);
      schedule();
    },
    detach(element) {
      explicitRoles.delete(element);
      const s = surfaces.get(element);
      if (s) unregisterSurface(s);
      schedule();
    },
    observe(root) {
      if (stopped) return;
      observeRoot(root);
      schedule();
    },
    invalidateSource(element) {
      if (stopped) return;
      sources.invalidate(element, "explicit");
    },
    refresh(element) {
      if (stopped) return;
      if (element) invalidateWithin(element);
      else invalidateAll();
      schedule();
    },
    morph(element, progress) {
      if (stopped) return;
      const s = surfaces.get(element as HTMLElement);
      if (!s) return;
      // Clamped to 0..1; a non-finite value is ignored.
      if (progress !== null && !Number.isFinite(progress)) return;
      const value = progress === null ? null : Math.min(1, Math.max(0, progress));
      const before = progressOf(s);
      // The progress is set directly: an animation of it ends.
      scene.stopMorph(s);
      s.morphOverride = value;
      if (progressOf(s) === before) return;
      updateShape(s);
      s.material = materialKey(s);
      s.needsRender = true;
      schedule();
    },
    motion: scene.controller,
    inspect(element) {
      const s = surfaces.get(element as HTMLElement);
      return s ? info(s) : null;
    },
    sources: () => sources.all().map(sourceInfo),
    stats(): GlassStats {
      let layered = 0;
      let visible = 0;
      let dirty = 0;
      let grouped = 0;
      for (const s of surfaces.values()) {
        if (s.layer) layered++;
        if (s.path === "group") grouped++;
        if (s.visible) visible++;
        if (s.needsMeasure || s.needsRender) dirty++;
      }
      return {
        surfaces: surfaces.size,
        layered,
        visible,
        dirty,
        sources: sources.all().length,
        grouped,
        groups: [...groups.values()].filter((g) => g.layer).length,
        passes: counters.passes,
        framesRequested: counters.frames,
        invalidations: sources.invalidations,
        layers: counters.layers,
        layerReinsertions: counters.reinsertions,
        backend: {
          name: descriptor?.name ?? "css",
          state: backendState,
          resources: (backend as { resources?: number } | null)?.resources ?? 0,
          error: backendError || counters.error,
        },
        adaptive: { level: governor.level, changes: governor.changes, reason: governor.reason },
        lastPassMs: counters.lastPassMs,
        maxPassMs: counters.maxPassMs,
      };
    },
    get stopped() {
      return stopped;
    },
    stop() {
      if (stopped) return;
      stopped = true;
      const errors: unknown[] = [];
      const attempt = (work: () => void): void => {
        try {
          work();
        } catch (error) {
          errors.push(error);
        }
      };
      attempt(() => {
        scheduler.dispose();
      });
      attempt(() => {
        scene.dispose();
      });
      for (const s of [...surfaces.values()])
        attempt(() => {
          unregisterSurface(s);
        });
      for (const g of [...groups.values()])
        attempt(() => {
          releaseGroupLayer(g);
          g.members = [];
        });
      groups.clear();
      attempt(() => {
        disposeBackend("stopped");
      });
      for (const [g, plate] of [...plates])
        attempt(() => {
          dropPlate(g, plate, new Set());
        });
      attempt(() => {
        if (!refraction) return;
        refraction.dispose();
        refraction = null;
        doc.documentElement.style.removeProperty("--ab-refraction-lens");
      });
      backendState = "none";
      attempt(() => {
        sources.dispose();
      });
      attempt(() => {
        scope.dispose();
      });
      surfaces.clear();
      explicitRoles.clear();
      roots.clear();
      sized.clear();
      attempt(() => {
        hooks.onStop?.();
      });
      if (errors.length) throw new AggregateError(errors, "The glass controller did not stop cleanly.");
    },
  };
}
