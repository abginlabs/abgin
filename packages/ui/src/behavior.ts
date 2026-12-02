// Behavior contract for component modules (ARCHITECTURE.md section 6.2): how they mount, idempotently, with one lifecycle scope
// per element that releases every listener and observer on unmount. Behaviors of overlays mount on a root (a document).

import { createMountRegistry, type Scope } from "@abgin/core/lifecycle";

export interface Behavior<E extends object = HTMLElement> {
  readonly name: string;
  /** Mounts on an element; a second call for the same element is a no-op. */
  mount(element: E): void;
  /** Releases everything the behavior registered for the element; a no-op if it is not mounted. */
  unmount(element: E): void;
  isMounted(element: E): boolean;
  /**
   * Unmounts every element that left the document (or fails `isAttached`), for example after a
   * client-side navigation replaced the content; returns the number unmounted.
   */
  prune(isAttached?: (element: E) => boolean): number;
  /** Unmounts every element; later `mount()` calls are no-ops. */
  dispose(): void;
}

export interface BehaviorDefinition<E extends object> {
  /** Lowercase component name, for example `"tabs"`. */
  name: string;
  /** Registers listeners and observers on `scope`; they are released when the element is unmounted. */
  setup(element: E, scope: Scope): void;
}

export function defineBehavior<E extends object = HTMLElement>(definition: BehaviorDefinition<E>): Behavior<E> {
  if (!/^[a-z][a-z0-9-]*$/.test(definition.name)) {
    throw new TypeError(`Invalid behavior name "${definition.name}".`);
  }
  const registry = createMountRegistry<E>((element, scope) => {
    definition.setup(element, scope);
  });
  return {
    name: definition.name,
    mount(element) {
      registry.mount(element);
    },
    unmount(element) {
      registry.unmount(element);
    },
    isMounted(element) {
      return registry.isMounted(element);
    },
    prune(isAttached) {
      return registry.prune(isAttached);
    },
    dispose() {
      registry.dispose();
    },
  };
}
