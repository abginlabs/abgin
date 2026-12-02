import { describe, expect, it, vi } from "vitest";
import { createMountRegistry, createScope, isDisposedError, LifecycleDisposedError } from "../src/lifecycle.ts";

/** A promise that the test resolves or rejects later. */
function deferred<T>(): { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void } {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Counts active listeners on an EventTarget by type. */
class CountingTarget extends EventTarget {
  active = 0;
  override addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    this.active++;
    const signal = typeof options === "object" ? options.signal : undefined;
    signal?.addEventListener("abort", () => this.active--, { once: true });
    super.addEventListener(type, listener, options);
  }
}

describe("scope disposal", () => {
  it("is idempotent, final, and runs cleanups in reverse order", () => {
    const scope = createScope();
    const order: number[] = [];
    scope.onDispose(() => order.push(1));
    scope.onDispose(() => order.push(2));
    scope.dispose();
    scope.dispose();
    expect(order).toEqual([2, 1]);
    expect(scope.disposed).toBe(true);
    expect(scope.signal.aborted).toBe(true);
  });

  it("runs a cleanup registered after disposal at once (no leak)", () => {
    const scope = createScope();
    scope.dispose();
    const cleanup = vi.fn();
    scope.onDispose(cleanup);
    expect(cleanup).toHaveBeenCalledOnce();
  });

  it("removes listeners and disconnects observers", () => {
    const scope = createScope();
    const target = new CountingTarget();
    const handler = vi.fn();
    scope.listen(target, "ping", handler);
    const observer = { disconnect: vi.fn() };
    scope.track(observer);
    target.dispatchEvent(new Event("ping"));
    scope.dispose();
    target.dispatchEvent(new Event("ping"));
    expect(handler).toHaveBeenCalledOnce();
    expect(target.active).toBe(0);
    expect(observer.disconnect).toHaveBeenCalledOnce();
  });

  it("returns an early-removal function and adds nothing after disposal", () => {
    const scope = createScope();
    const target = new EventTarget();
    const handler = vi.fn();
    const remove = scope.listen(target, "ping", handler);
    remove();
    target.dispatchEvent(new Event("ping"));
    expect(handler).not.toHaveBeenCalled();
    scope.dispose();
    scope.listen(target, "ping", handler);
    target.dispatchEvent(new Event("ping"));
    expect(handler).not.toHaveBeenCalled();
  });

  it("collects cleanup errors after running every cleanup", () => {
    const scope = createScope();
    const after = vi.fn();
    scope.onDispose(after);
    scope.onDispose(() => {
      throw new Error("boom");
    });
    expect(() => {
      scope.dispose();
    }).toThrow(AggregateError);
    expect(after).toHaveBeenCalledOnce();
    expect(scope.disposed).toBe(true);
  });

  it("disposes children with the parent, and a child alone without the parent", () => {
    const parent = createScope();
    const a = parent.child();
    const b = parent.child();
    b.dispose();
    expect(parent.disposed).toBe(false);
    parent.dispose();
    expect(a.disposed && b.disposed).toBe(true);
  });
});

describe("settle: late asynchronous completion never resurrects a disposed scope", () => {
  it("resolves while active", async () => {
    const scope = createScope();
    await expect(scope.settle(Promise.resolve(42))).resolves.toBe(42);
  });

  it("rejects before starting work when already disposed", async () => {
    const scope = createScope();
    scope.dispose();
    const work = vi.fn(() => Promise.resolve(1));
    await expect(scope.settle(work)).rejects.toBeInstanceOf(LifecycleDisposedError);
    expect(work).not.toHaveBeenCalled();
  });

  it("discards a result that arrives after disposal (an engine that finished starting is stopped)", async () => {
    const scope = createScope();
    const start = deferred<{ stop: () => void }>();
    const engine = { stop: vi.fn() };
    const pending = scope.settle(start.promise, {
      discard: (e) => {
        e.stop();
      },
    });
    scope.dispose();
    start.resolve(engine);
    const error: unknown = await pending.catch((e: unknown) => e);
    expect(isDisposedError(error)).toBe(true);
    expect(engine.stop).toHaveBeenCalledOnce();
  });

  it("models the Phase 01 R02 loader race: close() during a pending import means no engine is ever created", async () => {
    const scope = createScope();
    const moduleImport = deferred<{ createEngine: () => object }>();
    const createEngine = vi.fn(() => ({}));
    const load = async (): Promise<object | null> => {
      try {
        const module = await scope.settle(moduleImport.promise);
        return module.createEngine();
      } catch (error) {
        if (isDisposedError(error)) return null;
        throw error;
      }
    };
    const loading = load();
    scope.dispose(); // close() while the import is pending
    moduleImport.resolve({ createEngine });
    await expect(loading).resolves.toBeNull();
    expect(createEngine).not.toHaveBeenCalled();
  });

  it("passes an abort signal that fires on disposal, and maps the failure to a disposal error", async () => {
    const scope = createScope();
    let seen: AbortSignal | undefined;
    const pending = scope.settle(
      (signal) =>
        new Promise((_, reject) => {
          seen = signal;
          signal.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
    );
    scope.dispose();
    await expect(pending).rejects.toBeInstanceOf(LifecycleDisposedError);
    expect(seen?.aborted).toBe(true);
  });

  it("keeps ordinary failures of an active scope", async () => {
    const scope = createScope();
    await expect(scope.settle(Promise.reject(new Error("network")))).rejects.toThrow("network");
  });
});

describe("mount registry", () => {
  it("mounts idempotently and releases everything on unmount", () => {
    const target = new CountingTarget();
    const setup = vi.fn((el: object, scope: ReturnType<typeof createScope>) => {
      scope.listen(target, "click", () => {});
    });
    const registry = createMountRegistry(setup);
    const el = {};
    expect(registry.mount(el)).toBe(true);
    expect(registry.mount(el)).toBe(false);
    expect(setup).toHaveBeenCalledOnce();
    expect(target.active).toBe(1);
    expect(registry.unmount(el)).toBe(true);
    expect(registry.unmount(el)).toBe(false);
    expect(target.active).toBe(0);
  });

  it("survives repeated mount and unmount cycles without accumulating listeners", () => {
    const target = new CountingTarget();
    const registry = createMountRegistry<object>((_, scope) => {
      scope.listen(target, "click", () => {});
      scope.listen(target, "keydown", () => {});
    });
    const el = {};
    for (let i = 0; i < 50; i++) {
      registry.mount(el);
      registry.mount(el);
      registry.unmount(el);
    }
    expect(target.active).toBe(0);
    registry.mount(el);
    expect(target.active).toBe(2);
  });

  it("disposal (application navigation) unmounts everything and refuses later mounts", () => {
    const target = new CountingTarget();
    const parent = createScope(); // for example a router view's scope
    const registry = createMountRegistry<object>(
      (_, scope) => {
        scope.listen(target, "click", () => {});
      },
      { parent },
    );
    registry.mount({});
    registry.mount({});
    parent.dispose();
    expect(registry.disposed).toBe(true);
    expect(registry.size).toBe(0);
    expect(target.active).toBe(0);
    expect(registry.mount({})).toBe(false);
  });

  it("leaves nothing behind when setup throws", () => {
    const target = new CountingTarget();
    const registry = createMountRegistry<object>((_, scope) => {
      scope.listen(target, "click", () => {});
      throw new Error("setup failed");
    });
    const el = {};
    expect(() => registry.mount(el)).toThrow("setup failed");
    expect(registry.isMounted(el)).toBe(false);
    expect(target.active).toBe(0);
  });

  it("a late async step inside setup cannot act after unmount", async () => {
    const work = deferred<string>();
    const applied = vi.fn();
    const registry = createMountRegistry<object>((_, scope) => {
      scope.settle(work.promise).then(applied, () => {});
    });
    const el = {};
    registry.mount(el);
    registry.unmount(el);
    work.resolve("late");
    await Promise.resolve();
    await Promise.resolve();
    expect(applied).not.toHaveBeenCalled();
  });
});

describe("mount registry: navigation teardown", () => {
  it("prune() unmounts elements that left the document and keeps the rest", () => {
    const released: string[] = [];
    const registry = createMountRegistry<{ id: string; isConnected: boolean }>((el, scope) => {
      scope.onDispose(() => released.push(el.id));
    });
    const kept = { id: "kept", isConnected: true };
    const removed = { id: "removed", isConnected: true };
    registry.mount(kept);
    registry.mount(removed);
    removed.isConnected = false;
    expect(registry.prune()).toBe(1);
    expect(released).toEqual(["removed"]);
    expect(registry.isMounted(kept)).toBe(true);
    expect(registry.size).toBe(1);
    expect(registry.prune()).toBe(0);
  });

  it("prune() accepts a custom attachment test and treats objects without isConnected as attached", () => {
    const registry = createMountRegistry<object>(() => {});
    const a = {};
    const b = {};
    registry.mount(a);
    registry.mount(b);
    expect(registry.prune()).toBe(0);
    expect(registry.prune((el) => el !== b)).toBe(1);
    expect(registry.isMounted(b)).toBe(false);
  });

  it("prune() unmounts every detached element even when a cleanup throws", () => {
    const registry = createMountRegistry<{ isConnected: boolean; fail: boolean }>((el, scope) => {
      scope.onDispose(() => {
        if (el.fail) throw new Error("cleanup failed");
      });
    });
    const failing = { isConnected: false, fail: true };
    const ok = { isConnected: false, fail: false };
    registry.mount(failing);
    registry.mount(ok);
    expect(() => registry.prune()).toThrow(AggregateError);
    expect(registry.size).toBe(0);
  });
});

describe("mount registry: disposal when cleanups throw (Phase 02 R01)", () => {
  /** An observer stand-in that records whether it was disconnected. */
  class FakeObserver {
    connected = true;
    disconnect(): void {
      this.connected = false;
    }
  }

  interface Item {
    id: string;
    fail?: boolean;
  }

  /** Each element gets a listener, an observer, and a cleanup that throws when `fail` is set. */
  function setupRegistry(parent?: ReturnType<typeof createScope>) {
    const target = new CountingTarget();
    const observers = new Map<string, FakeObserver>();
    const cleaned: string[] = [];
    const setup = (el: Item, scope: ReturnType<typeof createScope>): void => {
      scope.listen(target, "click", () => {});
      observers.set(el.id, scope.track(new FakeObserver()));
      scope.onDispose(() => {
        cleaned.push(el.id);
        if (el.fail) throw new Error(`cleanup ${el.id} failed`);
      });
    };
    const registry = parent ? createMountRegistry<Item>(setup, { parent }) : createMountRegistry<Item>(setup);
    return { registry, target, observers, cleaned };
  }

  /** The original errors inside nested AggregateErrors, in order. */
  function originals(error: unknown): unknown[] {
    return error instanceof AggregateError ? error.errors.flatMap(originals) : [error];
  }

  it("disposes every mounted element when no cleanup throws", () => {
    const { registry, target, observers, cleaned } = setupRegistry();
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
    for (const item of items) registry.mount(item);
    expect(target.active).toBe(3);
    registry.dispose();
    expect(cleaned).toEqual(["c", "b", "a"]);
    expect(registry.size).toBe(0);
    expect(items.map((i) => registry.isMounted(i))).toEqual([false, false, false]);
    expect(target.active).toBe(0);
    expect([...observers.values()].every((o) => !o.connected)).toBe(true);
  });

  it("the review reproduction: the first disposed element throws, and the others are still released", () => {
    const { registry, target, observers, cleaned } = setupRegistry();
    // Disposal runs in reverse mount order, so the most recently mounted element is disposed first.
    const items = [{ id: "a" }, { id: "b" }, { id: "c", fail: true }];
    for (const item of items) registry.mount(item);
    expect(() => {
      registry.dispose();
    }).toThrow(AggregateError);
    expect(cleaned).toEqual(["c", "b", "a"]);
    expect(registry.size).toBe(0);
    expect(items.map((i) => registry.isMounted(i))).toEqual([false, false, false]);
    expect(target.active).toBe(0);
    expect([...observers.values()].map((o) => o.connected)).toEqual([false, false, false]);
    expect(registry.disposed).toBe(true);
    expect(registry.mount({ id: "d" })).toBe(false);
    expect(registry.size).toBe(0);
  });

  it("collects every failure and keeps the original errors", () => {
    const { registry, cleaned } = setupRegistry();
    for (const item of [{ id: "a", fail: true }, { id: "b" }, { id: "c", fail: true }]) registry.mount(item);
    let caught: unknown;
    try {
      registry.dispose();
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AggregateError);
    // One entry per failing element; each holds that element's cleanup errors.
    expect((caught as AggregateError).errors).toHaveLength(2);
    expect(originals(caught).map((e) => (e as Error).message)).toEqual(["cleanup c failed", "cleanup a failed"]);
    expect(cleaned).toEqual(["c", "b", "a"]);
    expect(registry.size).toBe(0);
  });

  it("repeated disposal after an aggregate error is a no-op and runs no cleanup twice", () => {
    const { registry, cleaned } = setupRegistry();
    for (const item of [{ id: "a" }, { id: "b", fail: true }]) registry.mount(item);
    expect(() => {
      registry.dispose();
    }).toThrow(AggregateError);
    expect(() => {
      registry.dispose();
    }).not.toThrow();
    expect(cleaned).toEqual(["b", "a"]);
    expect(registry.size).toBe(0);
    expect(registry.disposed).toBe(true);
  });

  it("parent-scope disposal releases every element even when one child cleanup fails", () => {
    const parent = createScope();
    const { registry, target, observers, cleaned } = setupRegistry(parent);
    const items = [{ id: "a" }, { id: "b", fail: true }, { id: "c" }];
    for (const item of items) registry.mount(item);
    let caught: unknown;
    try {
      parent.dispose();
    } catch (error) {
      caught = error;
    }
    expect(originals(caught).map((e) => (e as Error).message)).toEqual(["cleanup b failed"]);
    expect(cleaned).toEqual(["c", "b", "a"]);
    expect(registry.disposed).toBe(true);
    expect(registry.size).toBe(0);
    expect(items.map((i) => registry.isMounted(i))).toEqual([false, false, false]);
    expect(target.active).toBe(0);
    expect([...observers.values()].every((o) => !o.connected)).toBe(true);
    expect(registry.mount({ id: "d" })).toBe(false);
  });

  it("unmount() with a failing cleanup still releases that element and allows a clean remount", () => {
    const { registry, target, observers } = setupRegistry();
    const failing = { id: "a", fail: true };
    const other = { id: "b" };
    registry.mount(failing);
    registry.mount(other);
    expect(() => registry.unmount(failing)).toThrow(AggregateError);
    expect(registry.isMounted(failing)).toBe(false);
    expect(registry.isMounted(other)).toBe(true);
    expect(registry.size).toBe(1);
    expect(observers.get("a")?.connected).toBe(false);
    expect(target.active).toBe(1);
    failing.fail = false;
    expect(registry.mount(failing)).toBe(true);
    expect(target.active).toBe(2);
    registry.dispose();
    expect(target.active).toBe(0);
  });

  it("prune() and unmount() keep their behavior, and a pruned registry disposes cleanly", () => {
    const { registry, target } = setupRegistry();
    const kept = { id: "kept", isConnected: true };
    const gone = { id: "gone", isConnected: false };
    registry.mount(kept);
    registry.mount(gone);
    expect(registry.mount(kept)).toBe(false);
    expect(registry.prune()).toBe(1);
    expect(registry.isMounted(gone)).toBe(false);
    expect(registry.unmount(gone)).toBe(false);
    expect(registry.unmount(kept)).toBe(true);
    expect(registry.size).toBe(0);
    expect(target.active).toBe(0);
    registry.dispose();
    expect(registry.size).toBe(0);
  });

  it("a cleanup that mounts during disposal is refused", () => {
    let mountedDuringDisposal: boolean | undefined;
    const registry = createMountRegistry<Item>((_, scope) => {
      scope.onDispose(() => {
        mountedDuringDisposal = registry.mount({ id: "late" });
      });
    });
    registry.mount({ id: "a" });
    registry.dispose();
    expect(mountedDuringDisposal).toBe(false);
    expect(registry.size).toBe(0);
  });
});
