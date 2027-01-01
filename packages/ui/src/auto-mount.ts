// Mounts the behaviors you give it by themselves, as `@abgin/ui/auto` does with all of them: one observer notices what a page
// contains, now and later. Elements that are inserted, that gain or lose a component class, and that are removed are
// followed; `refresh()` reconciles a part of the page that no observer can see (a shadow root, a subtree that was detached
// while it changed). Only what you import is in your build. Applications that know their components mount them directly.
//
//   autoMount(createScope(), [modal, tooltip, ["chart", async () => (await import("./chart.ts")).chart]]);

import { readPrefix } from "@abgin/core/config";
import { isDisposedError, type Scope } from "@abgin/core/lifecycle";
import { KEPT, PAGES, PARTS, type AutoName } from "./auto-where.ts";
import type { Behavior } from "./behavior.ts";
import type { Root } from "./overlay.ts";

export type { AutoName };

/** On each element whose behavior starts again when a server takes this away. */
const MARK = "data-abgin-on";

/** Around a part of the page that a framework hasn't taken over yet. Nothing in it is touched until this goes. */
const WAIT = "data-abgin-wait";

type Any = Behavior | Behavior<Root>;

/** A behavior you imported, or its name and a function that imports it the first time the page needs it. */
export type AutoBehavior = Any | readonly [name: AutoName, load: () => Promise<Any>];

export interface AutoOptions {
  /** Receives errors from loading or mounting a behavior; by default they are logged. */
  readonly onError?: (error: unknown) => void;
}

export interface Auto {
  /** Resolves when what the page contained at the start is mounted. */
  readonly ready: Promise<void>;
  /**
   * Reconciles `node` (by default the whole root) with what the observer cannot see: releases elements that left the page
   * or lost their class, mounts the components in `node` anew (a component whose inner parts were replaced, a shadow root),
   * and mounts what is not mounted yet. Resolves when the modules it needed are loaded. Each component stays mounted once,
   * however often it is called.
   */
  refresh(node?: ParentNode): Promise<void>;
}

/** Mounts `behaviors` on what the page contains, now and later. Each needs to be one that Abgin can place by itself. */
export function autoMount(
  scope: Scope,
  behaviors: readonly AutoBehavior[],
  root: Document | ShadowRoot = document,
  options: AutoOptions = {},
): Auto {
  const doc = root.ownerDocument ?? root;
  const prefix = readPrefix(doc.documentElement);
  const report =
    options.onError ??
    ((error: unknown) => {
      console.error("Abgin:", error);
    });
  /** One class, or several with commas between them; a data attribute in brackets. */
  const selector = (cls: string): string =>
    cls
      .split(",")
      .map((part) => (part.startsWith("[data-") ? part.replace("[data-", `[data-${prefix}`) : `.${prefix}${part}`))
      .join(", ");
  const elements = new Map<string, Place<HTMLElement>>();
  const pages = new Map<string, Place<Root>>();
  for (const one of behaviors) {
    const [name, load] = "mount" in one ? [one.name, () => Promise.resolve(one)] : one;
    if (Object.hasOwn(PARTS, name))
      elements.set(name, { at: selector(PARTS[name as keyof typeof PARTS]), load: load as Place<HTMLElement>["load"] });
    else if (Object.hasOwn(PAGES, name))
      pages.set(name, { at: selector(PAGES[name as keyof typeof PAGES]), load: load });
    else throw new TypeError(`"${name}" can't mount by itself: call its mount().`);
  }
  const loading = new Map<string, Promise<Behavior>>();
  const roots = new Set<string>();
  /** Mounted elements and their behaviors, by name. Entries go when the element leaves or loses its class. */
  const mounted = new Map<HTMLElement, Map<string, Behavior>>();
  const all = [...pages.values(), ...elements.values()].map(({ at }) => at).join(", ");

  const guard = async (work: Promise<void>): Promise<void> => {
    try {
      await work;
    } catch (error) {
      if (!isDisposedError(error)) report(error);
    }
  };
  const start = (element: HTMLElement, name: string, behavior: Behavior): void => {
    behavior.mount(element);
    if (!KEPT.includes(name)) element.setAttribute(MARK, "");
  };
  /** A server drew the element anew: its behaviors start again with what it has now, before anyone sees it. */
  const remake = (element: HTMLElement): void => {
    for (const [name, behavior] of mounted.get(element) ?? []) {
      if (KEPT.includes(name)) continue;
      try {
        behavior.unmount(element);
        start(element, name, behavior);
      } catch (error) {
        report(error);
      }
    }
  };
  const mountRoot = async ({ load }: Place<Root>): Promise<void> => {
    const behavior = await scope.settle(load());
    behavior.mount(root);
    scope.onDispose(() => {
      behavior.unmount(root);
    });
  };
  const mountAll = async (
    name: string,
    { at, load }: Place<HTMLElement>,
    found: readonly HTMLElement[],
  ): Promise<void> => {
    let loaded = loading.get(name);
    if (!loaded) loading.set(name, (loaded = scope.settle(load())));
    const behavior = await loaded;
    if (scope.disposed) return;
    for (const element of found) {
      // Gone again while the module was loaded, no longer a component, or mounted by the application.
      if (!element.isConnected || !element.matches(at) || behavior.isMounted(element) || element.closest(`[${WAIT}]`))
        continue;
      start(element, name, behavior);
      let own = mounted.get(element);
      if (!own) mounted.set(element, (own = new Map<string, Behavior>()));
      own.set(name, behavior);
    }
  };
  const scan = (node: ParentNode): Promise<void>[] => {
    const work: Promise<void>[] = [];
    for (const [name, place] of pages) {
      if (roots.has(name) || !matching(node, place.at).length) continue;
      roots.add(name);
      work.push(guard(mountRoot(place)));
    }
    for (const [name, place] of elements) {
      const found = matching(node, place.at);
      if (found.length) work.push(guard(mountAll(name, place, found)));
    }
    return work;
  };
  /** Releases what left the page or is no longer the component it was mounted as. A move keeps its element connected. */
  const release = (only?: HTMLElement): void => {
    for (const [element, own] of only ? [[only, mounted.get(only)] as const] : [...mounted]) {
      if (!own) continue;
      for (const [name, behavior] of own) {
        if (element.isConnected && element.matches(elements.get(name)?.at ?? "*")) continue;
        behavior.unmount(element);
        own.delete(name);
      }
      if (own.size) continue;
      mounted.delete(element);
      element.removeAttribute(MARK);
    }
  };

  const observer = scope.track(
    new MutationObserver((records) => {
      let removed = false;
      for (const record of records) {
        if (record.type === "attributes") {
          // A class changed: the element itself may have become, or stopped being, a component.
          const element = record.target as HTMLElement;
          if (record.attributeName === MARK) {
            if (!element.hasAttribute(MARK)) remake(element);
            continue;
          }
          if (record.attributeName === WAIT) {
            if (!element.hasAttribute(WAIT)) void Promise.all(scan(element));
            continue;
          }
          if (mounted.has(element)) release(element);
          if (element.isConnected && all && element.matches(all)) void Promise.all(scan(element));
          continue;
        }
        removed ||= record.removedNodes.length > 0;
        for (const node of record.addedNodes) if (node.nodeType === 1) void Promise.all(scan(node as Element));
      }
      if (removed) release();
    }),
  );
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    // The class, and the data attributes that turn a behavior on.
    attributeFilter: [
      "class",
      MARK,
      WAIT,
      ...new Set(Array.from(all.matchAll(/\[([\w-]+)/g), ([, name]) => name ?? "")),
    ],
  });
  // Safari on iPhone shows :active, the press look of every control, only while the page listens for touches.
  scope.listen(root, "touchstart", () => undefined, { passive: true });
  // An unavailable link or summary (aria-disabled="true") stays focusable, so Enter would still follow or open it. Nothing
  // happens instead, as with a disabled button. The stylesheets already keep the pointer from reaching it.
  scope.listen(
    root,
    "click",
    (event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('a[aria-disabled="true"], summary[aria-disabled="true"]'))
        event.preventDefault();
    },
    { capture: true },
  );
  // The links of a phone are in a panel over the page. A page that changes without loading would leave it open.
  scope.listen(root, "click", (event) => {
    const { target, ctrlKey, metaKey, shiftKey } = event as MouseEvent;
    if (!(target instanceof Element) || ctrlKey || metaKey || shiftKey) return;
    const panel = target.closest<HTMLElement>(selector("sidebar,navbar-items"));
    if (target.closest('a[href]:not([aria-disabled="true"], [target="_blank"])') && panel?.matches(":popover-open"))
      panel.hidePopover();
  });
  scope.onDispose(() => {
    for (const [element, own] of mounted) {
      for (const behavior of own.values()) behavior.unmount(element);
      element.removeAttribute(MARK);
    }
    mounted.clear();
  });
  return {
    ready: Promise.all(scan(root)).then(() => undefined),
    async refresh(node = root) {
      if (scope.disposed) return;
      release();
      // Mounted anew: a behavior that holds a part a framework replaced takes the new one.
      for (const [element, own] of mounted) {
        if (element !== node && !node.contains(element)) continue;
        for (const behavior of own.values()) behavior.unmount(element);
        mounted.delete(element);
      }
      await Promise.all(scan(node));
    },
  };
}

interface Place<E extends object> {
  /** The selector of what needs it. */
  readonly at: string;
  readonly load: () => Promise<Behavior<E>>;
}

function matching(node: ParentNode, selector: string): HTMLElement[] {
  const inside = [...node.querySelectorAll<HTMLElement>(selector)];
  return node instanceof HTMLElement && node.matches(selector) ? [node, ...inside] : inside;
}
