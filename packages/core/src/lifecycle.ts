// Lifecycle primitives (ARCHITECTURE.md section 6.2, BUILD_AND_DISTRIBUTION.md section 8.6).
//
// A scope owns everything a behavior or engine creates: event listeners, observers, child scopes, and
// pending asynchronous work. Disposing it is idempotent and releases all of them. Work that completes after
// disposal is discarded and can never initialize anything: `settle()` rejects with `LifecycleDisposedError`
// and hands a late result to its `discard` callback. The glass loader uses this contract to release an
// engine that completes startup after the loader closes.

/** Rejection reason of work that a disposed scope no longer accepts. */
export class LifecycleDisposedError extends Error {
  override name = "LifecycleDisposedError";
  constructor(message = "The lifecycle scope was disposed.", options?: { cause?: unknown }) {
    super(message, options);
  }
}

export function isDisposedError(error: unknown): error is LifecycleDisposedError {
  return error instanceof LifecycleDisposedError;
}

/** Something a scope can release: observers (`disconnect`) or other disposables (`dispose`). */
export type Releasable = { disconnect(): void } | { dispose(): void };

export interface SettleOptions<T> {
  /** Releases a result that arrives after disposal (for example an engine that finished starting). */
  discard?: (value: T) => void;
}

export interface Scope {
  /** True once `dispose()` has started; it never becomes false again. */
  readonly disposed: boolean;
  /** Aborted when the scope is disposed; pass it to `fetch`, listeners, and other abortable work. */
  readonly signal: AbortSignal;
  /** Registers a cleanup, run in reverse order on disposal; runs at once if the scope is already disposed. */
  onDispose(cleanup: () => void): () => void;
  /** Adds an event listener that is removed on disposal; returns a function that removes it earlier. */
  listen(
    target: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): () => void;
  /** Releases an observer or disposable on disposal; returns it for chaining. */
  track<T extends Releasable>(resource: T): T;
  /**
   * Awaits work on behalf of the scope. Resolves with the result while the scope is active. Rejects with
   * `LifecycleDisposedError` if the scope is disposed before the work starts, while it runs, or before its
   * result is used; a late result is passed to `discard`.
   */
  settle<T>(work: Promise<T> | ((signal: AbortSignal) => Promise<T>), options?: SettleOptions<T>): Promise<T>;
  /** A scope that is disposed together with this one (and may be disposed earlier on its own). */
  child(): Scope;
  /** Releases everything. Idempotent. Errors from cleanups are collected into one `AggregateError`. */
  dispose(): void;
}

function release(resource: Releasable): void {
  if ("disconnect" in resource) resource.disconnect();
  else resource.dispose();
}

export function createScope(parent?: Scope): Scope {
  const controller = new AbortController();
  const cleanups = new Set<() => void>();
  let disposed = false;
  // Read through a function: `disposed` changes while settle() awaits, which control-flow narrowing ignores.
  const isDisposed = (): boolean => disposed;

  async function settle<T>(
    work: Promise<T> | ((signal: AbortSignal) => Promise<T>),
    options: SettleOptions<T> = {},
  ): Promise<T> {
    if (disposed) throw new LifecycleDisposedError("The scope was disposed before the work started.");
    let value: T;
    try {
      value = await (typeof work === "function" ? work(controller.signal) : work);
    } catch (error) {
      if (isDisposed())
        throw new LifecycleDisposedError("The scope was disposed while the work ran.", { cause: error });
      throw error;
    }
    if (isDisposed()) {
      let failure: unknown;
      try {
        options.discard?.(value);
      } catch (error) {
        failure = error;
      }
      const message = "The scope was disposed before the result could be used.";
      throw new LifecycleDisposedError(message, failure === undefined ? undefined : { cause: failure });
    }
    return value;
  }

  const scope: Scope = {
    get disposed() {
      return disposed;
    },
    get signal() {
      return controller.signal;
    },
    onDispose(cleanup) {
      if (disposed) {
        cleanup();
        return () => {};
      }
      // A wrapper keeps registrations distinct even when the same function is registered twice.
      const entry = (): void => {
        cleanup();
      };
      cleanups.add(entry);
      return () => {
        cleanups.delete(entry);
      };
    },
    listen(target, type, listener, options) {
      if (disposed) return () => {};
      const capture = typeof options === "boolean" ? options : Boolean(options?.capture);
      const base: AddEventListenerOptions = typeof options === "object" ? options : { capture };
      target.addEventListener(type, listener, { ...base, signal: controller.signal });
      const unregister = scope.onDispose(() => {
        target.removeEventListener(type, listener, capture);
      });
      return () => {
        target.removeEventListener(type, listener, capture);
        unregister();
      };
    },
    track(resource) {
      scope.onDispose(() => {
        release(resource);
      });
      return resource;
    },
    settle,
    child() {
      return createScope(scope);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      controller.abort(new LifecycleDisposedError());
      const errors: unknown[] = [];
      for (const cleanup of [...cleanups].reverse()) {
        try {
          cleanup();
        } catch (error) {
          errors.push(error);
        }
      }
      cleanups.clear();
      if (errors.length) throw new AggregateError(errors, "One or more cleanups failed during disposal.");
    },
  };
  if (parent) {
    const unregister = parent.onDispose(() => {
      scope.dispose();
    });
    scope.onDispose(unregister);
  }
  return scope;
}

export interface MountRegistry<E extends object> {
  /** Mounts the behavior on an element; returns false if it was already mounted or the registry is disposed. */
  mount(element: E): boolean;
  /** Unmounts the behavior and releases its scope; returns false if it was not mounted. */
  unmount(element: E): boolean;
  isMounted(element: E): boolean;
  /**
   * Unmounts every element for which `isAttached` returns false (by default: DOM nodes that left the
   * document). Call it after content was replaced without `unmount()`, for example after a client-side
   * navigation or a DOM morph. Returns the number of elements unmounted.
   */
  prune(isAttached?: (element: E) => boolean): number;
  readonly size: number;
  readonly disposed: boolean;
  /**
   * Unmounts every element, even when cleanups throw; later `mount()` calls return false. Idempotent.
   * Afterwards `size` is 0 and no element is mounted. Cleanup failures are rethrown together as one
   * `AggregateError` once every element is released (one entry per failing element, holding its errors).
   */
  dispose(): void;
}

/** Default `prune()` test: objects without `isConnected` count as attached. */
function isConnected(element: object): boolean {
  return !("isConnected" in element) || element.isConnected !== false;
}

/**
 * Idempotent mounting of a behavior: each element gets one scope; `mount()` twice is a no-op, `unmount()`
 * releases everything `setup` registered on the scope. If `setup` throws, the scope is released and the
 * element stays unmounted.
 */
export function createMountRegistry<E extends object>(
  setup: (element: E, scope: Scope) => void,
  options: { parent?: Scope } = {},
): MountRegistry<E> {
  const scopes = new Map<E, Scope>();
  // Element scopes are children of the registry's scope, so disposing the registry (directly or through
  // `options.parent`) disposes each element in its own try/catch: one failing cleanup cannot stop the rest.
  const own = createScope(options.parent);
  const unmount = (element: E): boolean => {
    const scope = scopes.get(element);
    if (!scope) return false;
    scope.dispose();
    return true;
  };
  return {
    mount(element) {
      if (own.disposed || scopes.has(element)) return false;
      const scope = own.child();
      // Registered before setup runs, so it runs after the behavior's cleanups; a scope runs every cleanup,
      // so the entry is removed even when one of them throws.
      scope.onDispose(() => {
        if (scopes.get(element) === scope) scopes.delete(element);
      });
      scopes.set(element, scope);
      try {
        setup(element, scope);
      } catch (error) {
        scopes.delete(element);
        scope.dispose();
        throw error;
      }
      return true;
    },
    unmount,
    isMounted(element) {
      return scopes.has(element);
    },
    prune(isAttached = isConnected) {
      const errors: unknown[] = [];
      let count = 0;
      for (const element of [...scopes.keys()]) {
        if (isAttached(element)) continue;
        count++;
        try {
          unmount(element);
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length) throw new AggregateError(errors, "One or more elements failed to unmount while pruning.");
      return count;
    },
    get size() {
      return scopes.size;
    },
    get disposed() {
      return own.disposed;
    },
    dispose() {
      own.dispose();
    },
  };
}
