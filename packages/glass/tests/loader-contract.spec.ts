// Runs the loader contract against a test-only reference loader. It is not shipped and is not the Phase 03
// loader; it shows that `@abgin/core` scopes are sufficient to meet the contract.

import { createScope, isDisposedError } from "@abgin/core/lifecycle";
import type { GlassLoaderState } from "../src/types.ts";
import { defineLoaderContract, type FakeEngine, type LoaderFactory } from "./loader-contract.ts";

const referenceLoader: LoaderFactory = ({ importEngine }) => {
  const scope = createScope();
  let state: GlassLoaderState = "idle";
  let engine: FakeEngine | null = null;
  let pending: Promise<void> | null = null;
  scope.onDispose(() => {
    engine?.stop();
    engine = null;
    state = "closed";
  });
  const start = async (): Promise<void> => {
    try {
      state = "loading";
      const module = await scope.settle(importEngine());
      const created = module.createEngine();
      // A start that completes after close() is discarded: the engine is stopped and never assigned.
      await scope.settle(created.start(), {
        discard: () => {
          created.stop();
        },
      });
      engine = created;
      state = "running";
    } catch (error) {
      if (!isDisposedError(error)) throw error;
    }
  };
  return {
    get state() {
      return state;
    },
    get engine() {
      return engine;
    },
    controller: null,
    update() {
      if (scope.disposed) return Promise.resolve();
      if (engine) return Promise.resolve();
      pending ??= start();
      return pending;
    },
    close() {
      scope.dispose();
    },
  };
};

defineLoaderContract("reference built on @abgin/core scopes", referenceLoader);
