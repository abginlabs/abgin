// `@abgin/glass/diagnostic`: a non-optical backend for verifying acquisition, coordinates, and the resource
// lifecycle. It draws the part of the declared source behind each surface into the surface's layer, unblurred,
// then the surface's design fill on top. This Canvas 2D backend isolates the geometry and lifecycle from the
// optical effects. Use it for diagnostics and tests.

import type { BackendDescriptor, BackendHost, BackendSurface, RenderBackend } from "./types.ts";

interface Entry {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  sourceId: number;
}

export interface DiagnosticBackend extends RenderBackend {
  /** Test hook: reports a context loss to the engine, as a GPU backend would. */
  simulateContextLoss(): void;
  /** Surfaces drawn by the last `render()` call, for tests. */
  readonly lastRendered: readonly number[];
  /** Total `render()` calls. */
  readonly renders: number;
}

export function createDiagnosticBackend(): DiagnosticBackend {
  const entries = new Map<number, Entry>();
  let host: BackendHost | null = null;
  let renders = 0;
  let lastRendered: number[] = [];

  const clear = (entry: Entry): void => {
    entry.context.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
  };

  return {
    name: "diagnostic",
    get resources() {
      return entries.size;
    },
    get renders() {
      return renders;
    },
    get lastRendered() {
      return lastRendered;
    },
    init(engineHost) {
      host = engineHost;
      return Promise.resolve();
    },
    render(surfaces: readonly BackendSurface[]) {
      renders++;
      lastRendered = [];
      for (const s of surfaces) {
        let entry = entries.get(s.id);
        if (entry?.canvas !== s.layer) {
          const context = s.layer.getContext("2d");
          if (!context) throw new Error("Canvas 2D is unavailable.");
          entry = { canvas: s.layer, context, sourceId: s.source.id };
          entries.set(s.id, entry);
        }
        entry.sourceId = s.source.id;
        const { context } = entry;
        const { region } = s;
        context.clearRect(0, 0, s.pixelWidth, s.pixelHeight);
        context.drawImage(
          s.source.element,
          region.x,
          region.y,
          region.width,
          region.height,
          0,
          0,
          s.pixelWidth,
          s.pixelHeight,
        );
        context.fillStyle = s.fill;
        context.fillRect(0, 0, s.pixelWidth, s.pixelHeight);
        lastRendered.push(s.id);
      }
    },
    releaseSource(sourceId) {
      for (const entry of entries.values()) if (entry.sourceId === sourceId) clear(entry);
    },
    removeSurface(surfaceId) {
      const entry = entries.get(surfaceId);
      if (entry) clear(entry);
      entries.delete(surfaceId);
    },
    dispose() {
      for (const entry of entries.values()) clear(entry);
      entries.clear();
      host = null;
    },
    simulateContextLoss() {
      host?.lost("simulated context loss");
    },
  };
}

/** Descriptor for `GlassOptions.backend` or the loader's `backends` list. */
export const diagnosticBackend: BackendDescriptor = {
  name: "diagnostic",
  supported: () => typeof document !== "undefined" && typeof HTMLCanvasElement !== "undefined",
  load: () => Promise.resolve(createDiagnosticBackend),
};
