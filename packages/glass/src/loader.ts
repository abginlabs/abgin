// `@abgin/glass/loader` (BUILD_AND_DISTRIBUTION.md sections 8.1 to 8.3, D-60). Small and dependent on
// `@abgin/core` only: it watches glass regions with a reduced observer set and imports the engine only when the
// load conditions hold. While the engine runs, the loader's document observers are disconnected (the engine
// observes instead), and the engine reports whether any surface still needs it; when none does, the loader stops
// the engine after the grace period. Every asynchronous step runs in a lifecycle scope, so `close()` during an
// import or startup releases any engine that arrives after closure.

import { MEDIA, readPrefix, resolve, attributeName, type Quality } from "@abgin/core/config";
import { createScope, isDisposedError, type Scope } from "@abgin/core/lifecycle";
import type { BackendDescriptor, GlassController, GlassLoader, GlassLoaderState, GlassOptions } from "./types.ts";

export interface EngineHandle {
  start(): Promise<void>;
  stop(): void;
  readonly controller?: GlassController | null;
}

export interface EngineModule {
  createEngine(options: GlassOptions & { onDemand?: (demand: boolean) => void }): EngineHandle;
}

export interface GlassLoaderOptions extends Omit<GlassOptions, "backend"> {
  /**
   * Backends above the CSS tier, in order of preference; the first whose `supported()` check passes is used.
   * Without one the engine is never loaded: the CSS material is complete on its own.
   */
  readonly backends?: readonly BackendDescriptor[];
  /** Replaces the engine import (tests and custom bundling). Defaults to the `@abgin/glass` entry. */
  readonly importEngine?: () => Promise<EngineModule>;
  /** Replaces the DOM evaluation of the load conditions (hosts without a DOM, tests). */
  readonly demand?: () => boolean;
  /** Receives errors from starting or stopping the engine; they are never thrown into the page. */
  readonly onError?: (error: unknown) => void;
}

export type ProductionGlassLoader = GlassLoader & { readonly engine: EngineHandle | null };

/** Elements that cannot host a layer (the same list as in dom.ts; a test compares them). */
const HOSTLESS = "input, select, textarea, progress, meter, img, video, canvas, iframe, object, embed";

function qualityAllows(quality: Quality, max: Quality | undefined): boolean {
  return quality !== "lite" && max !== "lite";
}

export function createGlassLoader(options: GlassLoaderOptions): ProductionGlassLoader {
  const doc = options.document ?? (globalThis as { document?: Document }).document;
  const view = doc?.defaultView ?? undefined;
  const grace = options.gracePeriod ?? 2000;
  const importEngine = options.importEngine ?? ((): Promise<EngineModule> => import("./engine.ts"));
  const report = (error: unknown): void => {
    if (options.onError) options.onError(error);
    else console.error("Abgin glass loader:", error);
  };

  const scope = createScope();
  let state: GlassLoaderState = "idle";
  let engine: EngineHandle | null = null;
  let starting: Promise<void> | null = null;
  let startAttempt: Scope | null = null;
  let stopTimer: ReturnType<typeof setTimeout> | null = null;
  let engineDemand = true;
  /** After the engine was stopped for lack of demand, wait for a change before evaluating again. */
  let suppressed = false;

  // Reduced observer set (glass regions, four attributes, three media queries).
  const prefix = doc ? (options.prefix ?? readPrefix(doc.documentElement)) : "";
  const design = attributeName("style", prefix);
  const quality = attributeName("quality", prefix);
  const transparency = attributeName("transparency", prefix);
  const material = attributeName("material", prefix);
  const tracked = `[${design}="glass"], [${quality}]`;
  // Containers are opaque content, and native controls have a CSS material only: neither needs the engine.
  const surfaceSelector = `:is(${[
    ...options.surfaces
      .filter((s) => s.role !== "container" && s.layer !== false)
      .map((s) => s.selector.replace(/\.(-?[_a-zA-Z][\w-]*)/g, `.${prefix}$1`)),
    `[data-${prefix}surface]`,
  ].join(", ")}):not(${HOSTLESS})`;
  const regions = new Set<Element>();
  const visible = new Set<Element>();
  let observation: Scope | null = null;
  let queued = false;

  const backend = (): BackendDescriptor | undefined => options.backends?.find((b) => b.supported());
  // The filter path (D-131) needs no backend, only a browser that draws an SVG filter in backdrop-filter (Blink; the
  // controller explains the check).
  const refracts = (v: Window & typeof globalThis): boolean =>
    options.refraction !== false && v.CSS.supports("backdrop-filter", "url(#a)") && "userAgentData" in v.navigator;

  function conditions(): boolean {
    if (options.demand) return options.demand();
    if (!doc || !view) return false;
    // Without a backend the engine draws only the filter path, and that serves pure glass alone (D-132).
    const drawsAll = backend() !== undefined;
    if (!drawsAll && !refracts(view)) return false;
    if (view.matchMedia(MEDIA.forcedColors).matches) return false;
    for (const el of regions) {
      if (!el.isConnected || !visible.has(el)) continue;
      const config = resolve(el, { prefix });
      if (config.style !== "glass" || !qualityAllows(config.quality, options.maxQuality) || config.reducedTransparency)
        continue;
      if (
        !drawsAll &&
        el.closest(`[${material}]`)?.getAttribute(material) !== "clear" &&
        !el.querySelector(`[${material}="clear"]`)
      )
        continue;
      if (el.matches(surfaceSelector) || el.querySelector(surfaceSelector)) return true;
    }
    return false;
  }

  /**
   * Queues an evaluation. `relevant` changes (a glass region or surface inserted, a tracked attribute or media
   * preference changed) also lift the suppression; visibility reports alone do not, so resuming observation after
   * an idle stop cannot restart the engine in a loop.
   */
  function changed(relevant: boolean): void {
    if (relevant) suppressed = false;
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      void loader.update();
    });
  }

  function track(el: Element, io: IntersectionObserver): void {
    if (regions.has(el)) return;
    regions.add(el);
    io.observe(el);
  }

  function resumeObservation(): void {
    if (!doc || !view || observation || state === "closed") return;
    const own = scope.child();
    observation = own;
    regions.clear();
    visible.clear();
    const io = own.track(
      new view.IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) visible.add(entry.target);
            else visible.delete(entry.target);
          }
          changed(false);
        },
        { rootMargin: "100%" },
      ),
    );
    const mo = own.track(
      new view.MutationObserver((records) => {
        let relevant = false;
        for (const record of records) {
          if (record.type === "attributes" && record.target.nodeType === 1) {
            relevant = true;
            const target = record.target as Element;
            if (target.matches(tracked)) track(target, io);
          }
          for (const node of record.addedNodes) {
            if (node.nodeType !== 1) continue;
            const el = node as Element;
            if (el.matches(tracked)) track(el, io);
            for (const inner of el.querySelectorAll(tracked)) track(inner, io);
            if (
              el.matches(surfaceSelector) ||
              el.matches(tracked) ||
              el.querySelector(`${tracked}, ${surfaceSelector}`)
            )
              relevant = true;
          }
          if (record.removedNodes.length) for (const el of [...regions]) if (!el.isConnected) regions.delete(el);
        }
        changed(relevant);
      }),
    );
    mo.observe(doc.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [design, quality, transparency, material],
    });
    for (const el of doc.querySelectorAll(tracked)) track(el, io);
    for (const query of [MEDIA.forcedColors, MEDIA.reducedTransparency, MEDIA.moreContrast]) {
      own.listen(view.matchMedia(query), "change", () => {
        changed(true);
      });
    }
  }

  function pauseObservation(): void {
    observation?.dispose();
    observation = null;
    regions.clear();
    visible.clear();
  }

  function clearStopTimer(): void {
    if (stopTimer !== null) clearTimeout(stopTimer);
    stopTimer = null;
  }

  function stopEngine(): void {
    clearStopTimer();
    const current = engine;
    engine = null;
    if (state !== "closed") state = "idle";
    try {
      current?.stop();
    } catch (error) {
      report(error);
    }
  }

  function onDemand(demand: boolean): void {
    engineDemand = demand;
    if (demand) {
      clearStopTimer();
      return;
    }
    if (stopTimer !== null) return;
    stopTimer = setTimeout(() => {
      stopTimer = null;
      if (state !== "running" || engineDemand) return;
      stopEngine();
      suppressed = true;
      resumeObservation();
    }, grace);
  }

  async function start(): Promise<void> {
    state = "loading";
    const attempt = scope.child();
    startAttempt = attempt;
    try {
      const module = await attempt.settle(importEngine());
      const created = module.createEngine({
        surfaces: options.surfaces,
        ...(doc ? { document: doc } : {}),
        ...(options.maxQuality ? { maxQuality: options.maxQuality } : {}),
        ...(options.prefix !== undefined ? { prefix: options.prefix } : {}),
        ...(options.gracePeriod !== undefined ? { gracePeriod: options.gracePeriod } : {}),
        ...(options.refraction !== undefined ? { refraction: options.refraction } : {}),
        ...(backend() ? { backend: backend() } : {}),
        onDemand,
      } as GlassOptions & { onDemand: (demand: boolean) => void });
      await attempt.settle(created.start(), {
        discard: () => {
          created.stop();
        },
      });
      engine = created;
      engineDemand = true;
      state = "running";
      // The engine observes the document now; the loader's observers would only duplicate the work.
      pauseObservation();
    } catch (error) {
      if (isDisposedError(error)) return;
      if (state === "loading") state = "idle";
      report(error);
    } finally {
      if (startAttempt === attempt) startAttempt = null;
      attempt.dispose();
    }
  }

  const loader: ProductionGlassLoader = {
    get state() {
      return state;
    },
    get engine() {
      return engine;
    },
    get controller() {
      return engine?.controller ?? null;
    },
    update() {
      if (state === "closed") return Promise.resolve();
      if (starting) return starting;
      if (state === "running") {
        if (engineDemand) clearStopTimer();
        return Promise.resolve();
      }
      if (suppressed || !conditions()) return Promise.resolve();
      starting = start().finally(() => {
        starting = null;
      });
      return starting;
    },
    close() {
      if (state === "closed") return;
      state = "closed";
      clearStopTimer();
      startAttempt?.dispose();
      startAttempt = null;
      const current = engine;
      engine = null;
      try {
        scope.dispose();
      } catch (error) {
        report(error);
      }
      try {
        current?.stop();
      } catch (error) {
        report(error);
      }
    },
  };

  resumeObservation();
  return loader;
}
