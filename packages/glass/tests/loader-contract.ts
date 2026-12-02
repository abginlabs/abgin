// Regression contract for the glass loader (`GlassLoader` in src/index.ts). Phase 03 runs this suite against
// the production loader; Phase 02 runs it against the test-only reference in loader-contract.spec.ts, which
// is built from `@abgin/core` lifecycle scopes. It encodes the race found in the Phase 01 R02 review: a
// prototype loader closed while its engine import was pending still created an engine afterwards.

import { describe, expect, it, vi } from "vitest";
import type { GlassLoader } from "../src/index.ts";

export interface FakeEngine {
  readonly started: boolean;
  readonly stopped: boolean;
  start(): Promise<void>;
  stop(): void;
}

/** What a loader under test receives: an engine import the test controls. */
export interface LoaderHarness {
  importEngine: () => Promise<{ createEngine: () => FakeEngine }>;
}

export type LoaderFactory = (harness: LoaderHarness) => GlassLoader & { readonly engine: FakeEngine | null };

function deferred<T>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function fakeEngine(startGate?: Promise<void>): FakeEngine {
  const engine = {
    started: false,
    stopped: false,
    async start() {
      await startGate;
      engine.started = true;
    },
    stop() {
      engine.stopped = true;
    },
  };
  return engine;
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

export function defineLoaderContract(name: string, createLoader: LoaderFactory): void {
  describe(`glass loader contract: ${name}`, () => {
    it("close() while the engine import is pending: no engine is ever created", async () => {
      const gate = deferred<{ createEngine: () => FakeEngine }>();
      const createEngine = vi.fn(() => fakeEngine());
      const loader = createLoader({ importEngine: () => gate.promise });
      const updating = loader.update();
      loader.close();
      gate.resolve({ createEngine });
      await updating.catch(() => {});
      await settle();
      expect(createEngine).not.toHaveBeenCalled();
      expect(loader.state).toBe("closed");
      expect(loader.engine).toBeNull();
    });

    it("close() while the engine starts: the late engine is stopped and not retained", async () => {
      const startGate = deferred<undefined>();
      const engine = fakeEngine(startGate.promise);
      const loader = createLoader({ importEngine: () => Promise.resolve({ createEngine: () => engine }) });
      const updating = loader.update();
      await settle();
      loader.close();
      startGate.resolve(undefined);
      await updating.catch(() => {});
      await settle();
      expect(engine.stopped).toBe(true);
      expect(loader.engine).toBeNull();
      expect(loader.state).toBe("closed");
    });

    it("close() is idempotent and final: update() after close imports nothing", async () => {
      const importEngine = vi.fn(() => Promise.resolve({ createEngine: () => fakeEngine() }));
      const loader = createLoader({ importEngine });
      loader.close();
      loader.close();
      await loader.update().catch(() => {});
      expect(importEngine).not.toHaveBeenCalled();
      expect(loader.state).toBe("closed");
    });

    it("concurrent update() calls share one import and one engine", async () => {
      const createEngine = vi.fn(() => fakeEngine());
      const importEngine = vi.fn(() => Promise.resolve({ createEngine }));
      const loader = createLoader({ importEngine });
      await Promise.all([loader.update(), loader.update(), loader.update()]);
      expect(importEngine).toHaveBeenCalledOnce();
      expect(createEngine).toHaveBeenCalledOnce();
      expect(loader.state).toBe("running");
      loader.close();
      expect(loader.engine).toBeNull();
    });

    it("a new loader after close starts independently (safe repeated initialization)", async () => {
      const harness = { importEngine: () => Promise.resolve({ createEngine: () => fakeEngine() }) };
      const first = createLoader(harness);
      await first.update();
      first.close();
      const second = createLoader(harness);
      await second.update();
      expect(second.state).toBe("running");
      expect(second.engine?.started).toBe(true);
      second.close();
    });
  });
}
