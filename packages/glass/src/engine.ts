// Engine entry used by the loader (`createEngine`) and by applications that always use glass (`startGlass`,
// the "Glass enabled" profile of BUILD_AND_DISTRIBUTION.md section 7). One controller per document: the running
// controller is recorded under `Symbol.for("abgin.glass")`, so a second start, or a second copy of the library,
// reuses it instead of observing the document twice.

import { createController } from "./controller.ts";
import type { GlassController, GlassOptions } from "./types.ts";

export interface EngineOptions extends GlassOptions {
  /** See `ControllerHooks.onDemand`. */
  readonly onDemand?: (demand: boolean) => void;
}

export interface Engine {
  start(): Promise<void>;
  stop(): void;
  readonly controller: GlassController | null;
}

const KEY = Symbol.for("abgin.glass");

type MarkedDocument = Document & { [KEY]?: GlassController };

function documentOf(options: GlassOptions): MarkedDocument {
  const doc = options.document ?? (globalThis as { document?: Document }).document;
  if (!doc) throw new TypeError("The glass engine needs a document.");
  return doc;
}

function running(doc: MarkedDocument): GlassController | null {
  const existing = doc[KEY];
  return existing && !existing.stopped ? existing : null;
}

export function createEngine(options: EngineOptions): Engine {
  let controller: GlassController | null = null;
  let owned = false;
  let stopped = false;
  return {
    get controller() {
      return controller;
    },
    start() {
      if (stopped || controller) return Promise.resolve();
      const doc = documentOf(options);
      const existing = running(doc);
      if (existing) {
        console.warn("Abgin: a glass controller is already running for this document; reusing it.");
        controller = existing;
        return Promise.resolve();
      }
      const created = createController(options, {
        ...(options.onDemand ? { onDemand: options.onDemand } : {}),
        // `stop()` may be called on the controller directly: the document marker goes with it.
        onStop: () => {
          if (doc[KEY] === created) Reflect.deleteProperty(doc, KEY);
        },
      });
      controller = created;
      owned = true;
      doc[KEY] = created;
      return Promise.resolve();
    },
    stop() {
      stopped = true;
      const current = controller;
      controller = null;
      if (!current || !owned) return;
      current.stop();
    },
  };
}

/** Starts the engine for a document, or returns the controller already running there. */
export async function startGlass(options: GlassOptions): Promise<GlassController> {
  const existing = running(documentOf(options));
  if (existing) return existing;
  const engine = createEngine(options);
  await engine.start();
  if (!engine.controller) throw new Error("The glass engine did not start.");
  return engine.controller;
}
