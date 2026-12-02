// The loader contract (loader-contract.ts) run against the production loader, plus loader behavior that the
// contract does not cover: the idle grace period, demand reports from the engine, and error handling. These
// tests run in Node without a DOM: `demand` replaces the DOM evaluation of the load conditions.

import { describe, expect, it, vi } from "vitest";
import { createGlassLoader, type EngineModule } from "../src/loader.ts";
import { defineLoaderContract, type FakeEngine, type LoaderFactory } from "./loader-contract.ts";

const production: LoaderFactory = ({ importEngine }) => {
  const loader = createGlassLoader({
    surfaces: [],
    demand: () => true,
    importEngine: async () => {
      const module = await importEngine();
      return { createEngine: () => module.createEngine() };
    },
  });
  return {
    get state() {
      return loader.state;
    },
    get engine() {
      return loader.engine as FakeEngine | null;
    },
    get controller() {
      return loader.controller;
    },
    update: () => loader.update(),
    close: () => {
      loader.close();
    },
  };
};

defineLoaderContract("production loader", production);

interface TestEngine {
  started: number;
  stopped: number;
  onDemand: ((demand: boolean) => void) | undefined;
  start(): Promise<void>;
  stop(): void;
}

function harness(): { engines: TestEngine[]; importEngine: () => Promise<EngineModule> } {
  const engines: TestEngine[] = [];
  return {
    engines,
    importEngine: () =>
      Promise.resolve({
        createEngine(options) {
          const engine: TestEngine = {
            started: 0,
            stopped: 0,
            onDemand: options.onDemand,
            start() {
              engine.started++;
              return Promise.resolve();
            },
            stop() {
              engine.stopped++;
            },
          };
          engines.push(engine);
          return engine;
        },
      }),
  };
}

describe("production loader: demand and grace period", () => {
  it("stops the engine only after the grace period when the engine reports no demand", async () => {
    vi.useFakeTimers();
    try {
      const { engines, importEngine } = harness();
      const loader = createGlassLoader({ surfaces: [], demand: () => true, importEngine, gracePeriod: 2000 });
      await loader.update();
      const engine = engines[0]!;
      engine.onDemand?.(false);
      vi.advanceTimersByTime(1999);
      expect(loader.state).toBe("running");
      expect(engine.stopped).toBe(0);
      vi.advanceTimersByTime(1);
      expect(loader.state).toBe("idle");
      expect(engine.stopped).toBe(1);
      loader.close();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the engine when demand returns within the grace period (no restart, no second engine)", async () => {
    vi.useFakeTimers();
    try {
      const { engines, importEngine } = harness();
      const loader = createGlassLoader({ surfaces: [], demand: () => true, importEngine, gracePeriod: 2000 });
      await loader.update();
      engines[0]?.onDemand?.(false);
      vi.advanceTimersByTime(1500);
      engines[0]?.onDemand?.(true);
      vi.advanceTimersByTime(5000);
      expect(loader.state).toBe("running");
      expect(engines).toHaveLength(1);
      expect(engines[0]?.stopped).toBe(0);
      loader.close();
      expect(engines[0]?.stopped).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not load the engine while the load conditions do not hold", async () => {
    const importEngine = vi.fn(() =>
      Promise.resolve({ createEngine: () => ({ start: () => Promise.resolve(), stop() {} }) }),
    );
    const loader = createGlassLoader({ surfaces: [], demand: () => false, importEngine });
    await loader.update();
    expect(importEngine).not.toHaveBeenCalled();
    expect(loader.state).toBe("idle");
    loader.close();
  });

  it("reports a failing import or start instead of throwing, and stays idle", async () => {
    const onError = vi.fn();
    const failing = createGlassLoader({
      surfaces: [],
      demand: () => true,
      onError,
      importEngine: () => Promise.reject(new Error("network")),
    });
    await expect(failing.update()).resolves.toBeUndefined();
    expect(failing.state).toBe("idle");
    const startFails = createGlassLoader({
      surfaces: [],
      demand: () => true,
      onError,
      importEngine: () =>
        Promise.resolve({ createEngine: () => ({ start: () => Promise.reject(new Error("start")), stop() {} }) }),
    });
    await startFails.update();
    expect(startFails.state).toBe("idle");
    expect(onError.mock.calls.map((c) => (c[0] as Error).message)).toEqual(["network", "start"]);
    failing.close();
    startFails.close();
  });

  it("close() reports an engine stop failure and still closes", async () => {
    const onError = vi.fn();
    const loader = createGlassLoader({
      surfaces: [],
      demand: () => true,
      onError,
      importEngine: () =>
        Promise.resolve({
          createEngine: () => ({
            start: () => Promise.resolve(),
            stop() {
              throw new Error("stop failed");
            },
          }),
        }),
    });
    await loader.update();
    expect(() => {
      loader.close();
    }).not.toThrow();
    expect(loader.state).toBe("closed");
    expect(onError).toHaveBeenCalledOnce();
  });

  it("imports nothing in Node without a DOM and without a demand override", async () => {
    const importEngine = vi.fn();
    const loader = createGlassLoader({ surfaces: [], importEngine });
    await loader.update();
    expect(importEngine).not.toHaveBeenCalled();
    loader.close();
  });
});
