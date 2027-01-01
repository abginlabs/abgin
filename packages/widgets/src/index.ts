// The parent script of every widget. A widget that only shows something needs no script at all. A widget that lives,
// such as a clock, is a plain object that this file runs:
//
//   start(analogClock);
//
// `start` runs a widget on every element with its class, now and later, and cleans up after the ones that leave.
// Nothing here knows the name of any widget, so an app ships only the widgets it imports.

import { createMountRegistry, type Scope } from "@abgin/core/lifecycle";

export type WidgetBeat = "second" | "minute";

/** What the parent hands a widget, beside its element. */
export interface WidgetTools {
  /** From `@abgin/core`: `listen()`, `track()` and `onDispose()` clean up by themselves when the widget leaves. */
  readonly scope: Scope;
  /** The language around the widget, for numbers and dates; `undefined` is the reader's own. */
  readonly lang: string | undefined;
  /**
   * Runs `run` now, and then at every new second or minute, but only while the widget can be seen. After a pause it
   * runs at once with the time of that moment. All widgets of a page share one timer.
   */
  readonly every: (beat: WidgetBeat, run: (date: Date) => void) => void;
}

/** A widget with a script. Spread one to change a part of it: `{ ...analogClock, now: () => serverTime() }`. */
export interface Widget {
  /** Its name in the class: `"analog-clock"` runs on `.widget-analog-clock`. */
  readonly name: string;
  /** Runs on another selector than the class of its name. */
  readonly match?: string;
  /** Attributes it reads. When one changes, the widget begins again. */
  readonly options?: readonly string[];
  setup(element: HTMLElement, tools: WidgetTools): void;
}

/* ---- One heartbeat for the page. Every widget ticks together, and nothing runs while the page is hidden ---- */

const LENGTH: Readonly<Record<WidgetBeat, number>> = { second: 1000, minute: 60_000 };

interface Listener {
  readonly length: number;
  readonly run: (date: Date) => void;
  /** The second or minute it last ran in. */
  turn: number;
}
const listeners = new Set<Listener>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** One broken widget never stops the others. */
function guard(work: () => void): void {
  try {
    work();
  } catch (error) {
    console.error("[abgin widgets]", error);
  }
}

function plan(): void {
  clearTimeout(timer);
  if (!listeners.size || document.hidden) return;
  const length = Math.min(...[...listeners].map((listener) => listener.length));
  // A little after the new second, so a timer that is early doesn't land in the old one.
  timer = setTimeout(pulse, length - (Date.now() % length) + 2);
}

function pulse(): void {
  const now = Date.now();
  for (const listener of [...listeners]) {
    const turn = Math.floor(now / listener.length);
    if (turn === listener.turn) continue;
    listener.turn = turn;
    guard(() => {
      listener.run(new Date(now));
    });
  }
  plan();
}

function add(listener: Listener): void {
  if (!listeners.size) document.addEventListener("visibilitychange", pulse);
  listeners.add(listener);
  plan();
}

function remove(listener: Listener): void {
  if (!listeners.delete(listener)) return;
  if (!listeners.size) document.removeEventListener("visibilitychange", pulse);
  plan();
}

function toolsFor(element: HTMLElement, scope: Scope): WidgetTools {
  return {
    scope,
    lang: element.closest<HTMLElement>("[lang]")?.lang || undefined,
    every(beat, run) {
      const length = LENGTH[beat];
      const listener: Listener = { length, run, turn: 0 };
      const now = (): void => {
        listener.turn = Math.floor(Date.now() / length);
        run(new Date());
      };
      now();
      scope.onDispose(() => {
        remove(listener);
      });
      scope
        .track(
          new IntersectionObserver((entries) => {
            const seen = entries.at(-1)?.isIntersecting ?? false;
            if (seen === listeners.has(listener)) return;
            if (!seen) {
              remove(listener);
              return;
            }
            // What it wrote at the start, or before a short pause, still holds.
            if (listener.turn !== Math.floor(Date.now() / length)) guard(now);
            add(listener);
          }),
        )
        .observe(element);
    },
  };
}

/**
 * Runs these widgets on the page, on the elements that are there and the ones that come later. Returns a function that
 * stops them. An element runs one widget: if several fit, the last one given wins, so a changed copy can replace ours.
 * Call it once, in the browser.
 */
export function start(...widgets: readonly Widget[]): () => void {
  if (!widgets.length) return () => undefined;
  const root = document.documentElement;
  const selectorOf = (widget: Widget): string => widget.match ?? `.widget-${widget.name}`;
  const any = widgets.map(selectorOf).join();
  const last = [...widgets].reverse();
  const find = (element: Element): Widget | undefined => last.find((widget) => element.matches(selectorOf(widget)));
  const running = new WeakMap<Element, Widget>();

  const registry = createMountRegistry<HTMLElement>((element, scope) => {
    const widget = find(element);
    if (!widget) return;
    running.set(element, widget);
    scope.onDispose(() => running.delete(element));
    widget.setup(element, toolsFor(element, scope));
  });
  const mount = (element: HTMLElement): void => {
    // A framework hasn't taken over this part of the page yet (@abgin/ui/auto-mount).
    if (element.closest("[data-abgin-wait]")) return;
    guard(() => registry.mount(element));
  };
  const mountIn = (node: HTMLElement): void => {
    if (node.matches(any)) mount(node);
    node.querySelectorAll<HTMLElement>(any).forEach(mount);
  };

  const observer = new MutationObserver((changes) => {
    let left = false;
    for (const { type, target, addedNodes, removedNodes, attributeName } of changes) {
      if (type === "childList") {
        left ||= removedNodes.length > 0;
        for (const node of addedNodes) if (node instanceof HTMLElement && node.isConnected) mountIn(node);
        continue;
      }
      if (!(target instanceof HTMLElement)) continue;
      if (attributeName === "data-abgin-wait") {
        mountIn(target);
        continue;
      }
      const widget = find(target);
      if (widget === running.get(target) && !widget?.options?.includes(attributeName ?? "")) continue;
      // An option changed, or the element became (or stopped being) this widget: begin again.
      guard(() => registry.unmount(target));
      if (widget) mount(target);
    }
    if (left) guard(() => registry.prune());
  });

  mountIn(root);
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributeFilter: ["class", "data-abgin-wait", ...new Set(widgets.flatMap((widget) => widget.options ?? []))],
  });
  return () => {
    observer.disconnect();
    guard(() => {
      registry.dispose();
    });
  };
}
