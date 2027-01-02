// Toasts (COMPONENT_STANDARD.md section 13): messages that appear over the page and are read to assistive technology. A toaster
// owns one region with two live regions, a queue, and the timers. It never moves focus; it waits while someone reads (pointer
// or focus on a toast, a hidden page). A line on each one shows the time it has left. A message with an action gives more of
// it, and one the caller wants to stay, stays, with a button that closes it.

import { readPrefix } from "@abgin/core/config";
import { createScope, type Scope } from "@abgin/core/lifecycle";
import { leaveTogether, motionScale, moveTogether } from "@abgin/core/motion";
import { rememberFocus, type FocusReturn } from "./focus.ts";

export type ToastColor = "neutral" | "info" | "success" | "warning" | "error";

export interface ToastOptions {
  readonly message: string;
  readonly title?: string;
  readonly color?: ToastColor;
  /** Milliseconds it stays, or `Infinity`. Default: 6000, and twice as long with an action. */
  readonly duration?: number;
  /** A button; it closes the toast unless the handler returns `false`. */
  readonly action?: { readonly label: string; readonly onClick: () => unknown };
  /** Gives it a button that closes it, with this label. Only one that stays (`Infinity`) has one without asking. */
  readonly dismissLabel?: string | null;
  /** Interrupts assistive technology; errors do by default. */
  readonly assertive?: boolean;
  /** Called once, when it is gone. */
  readonly onClose?: () => void;
}

export interface Toast {
  /** The element, while it is shown. */
  readonly element: HTMLElement | null;
  readonly closed: boolean;
  close(): void;
}

export interface ToasterOptions {
  /** `<block side> <inline alignment>`, default `block-end end`. */
  readonly placement?: string;
  /** Toasts shown at once; the others wait (default 3). */
  readonly max?: number;
  /** Accessible name of the region (default `Notifications`). */
  readonly label?: string;
  /** Label of the button that closes a toast that stays (default `Dismiss`). */
  readonly dismissLabel?: string;
  readonly duration?: number;
  /** Where the region is, for its theme, design, and direction (default: the body; a modal dialog while one is open). */
  readonly container?: HTMLElement;
  readonly document?: Document;
}

export interface Toaster {
  show(options: ToastOptions | string): Toast;
  /** Closes all, also those that wait. */
  clear(): void;
  readonly shown: number;
  readonly waiting: number;
}

/** A live region is noticed only if it exists before its content. */
const ANNOUNCE = 100;

interface Item {
  readonly options: ToastOptions;
  element: HTMLElement | null;
  scope: Scope | null;
  /** The line that shows the time left. */
  line: HTMLElement | null;
  remaining: number;
  startedAt: number;
  timer: ReturnType<typeof setTimeout> | null;
  closed: boolean;
}

export function createToaster(scope: Scope, options: ToasterOptions = {}): Toaster {
  const doc = options.document ?? document;
  const prefix = readPrefix(doc.documentElement);
  const { max = 3, label = "Notifications", dismissLabel = "Dismiss", duration = 6000 } = options;
  const cls = (name: string): string => `${prefix}${name}`;
  const own = createScope(scope);
  const items: Item[] = [];
  let region: HTMLElement | null = null;
  let polite: HTMLElement | null = null;
  let assertive: HTMLElement | null = null;
  let regionScope: Scope | null = null;
  let filling: ReturnType<typeof setTimeout> | null = null;
  let order = 0;
  let paused = false;
  let memory: FocusReturn | null = null;

  const visible = (): Item[] => items.filter((i) => i.element);
  /** The toasts that stay make room, or close the gap, as one. */
  const glide = (change: () => void): void => {
    moveTogether(
      visible().flatMap((i) => i.element ?? []),
      change,
    );
  };

  /** The page behind a modal dialog is inert: toasts go into the topmost one. */
  const host = (): HTMLElement => {
    const modals = [...doc.querySelectorAll<HTMLElement>("dialog:modal")];
    return modals.at(-1) ?? (options.container?.isConnected ? options.container : doc.body);
  };

  function stop(item: Item): void {
    if (item.timer === null) return;
    clearTimeout(item.timer);
    item.timer = null;
    item.remaining -= performance.now() - item.startedAt;
    if (item.line) item.line.style.animationPlayState = "paused";
  }
  function start(item: Item): void {
    if (paused || item.timer !== null || !item.element || !Number.isFinite(item.remaining)) return;
    item.startedAt = performance.now();
    if (item.line) item.line.style.animationPlayState = "running";
    item.timer = setTimeout(
      () => {
        close(item);
      },
      Math.max(0, item.remaining),
    );
  }
  /** Time to read: nothing disappears while someone is at a toast, or while the page is not visible. */
  function pause(value: boolean): void {
    if (paused === value) return;
    paused = value;
    for (const item of visible())
      if (value) stop(item);
      else start(item);
  }
  const reading = (): void => {
    pause(doc.hidden || (region?.matches(":hover, :focus-within") ?? false));
  };

  function live(value: "polite" | "assertive"): HTMLElement {
    const element = doc.createElement("div");
    element.setAttribute("aria-live", value);
    element.setAttribute("aria-relevant", "additions");
    element.setAttribute("aria-atomic", "false");
    return element;
  }
  function open(): HTMLElement {
    if (region?.isConnected) {
      if (region.parentElement !== host()) {
        host().append(region);
        lift();
      }
      return region;
    }
    // New, or removed by something that replaced the page: what was shown is shown again.
    regionScope?.dispose();
    regionScope = own.child();
    // Not a <section>, and with its position on it: pages style their own sections and what stands in the body, as with
    // `section { position: relative; min-height: 100vh }`, and that would pull the region out of the corner of the window.
    region = doc.createElement("div");
    region.style.cssText = "position: fixed !important";
    region.className = cls("toast-region");
    region.setAttribute("role", "region");
    region.setAttribute("aria-label", label);
    region.setAttribute("popover", "manual");
    region.setAttribute(`data-${prefix}placement`, options.placement ?? "block-end end");
    region.append((polite = live("polite")), (assertive = live("assertive")));
    for (const type of ["pointerenter", "pointerleave", "focusin"]) regionScope.listen(region, type, reading);
    regionScope.listen(region, "focusin", (event) => {
      const from = (event as FocusEvent).relatedTarget;
      if (!memory && !(from instanceof Node && region?.contains(from))) memory = returnTo(from);
    });
    regionScope.listen(region, "focusout", (event) => {
      const to = (event as FocusEvent).relatedTarget;
      if (to instanceof Node && !region?.contains(to)) memory = null;
      queueMicrotask(reading);
    });
    regionScope.listen(region, "keydown", (e) => {
      const event = e as KeyboardEvent;
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const item = items.find((i) => i.element?.contains(event.target as Node));
      if (!item) return;
      event.preventDefault();
      event.stopPropagation();
      close(item);
    });
    host().append(region);
    lift();
    return region;
  }
  /** Where focus goes when the last toast with focus closes. */
  function returnTo(from: EventTarget | null): FocusReturn {
    return {
      restore: () => {
        if (from instanceof HTMLElement && from.isConnected) from.focus();
        return doc.activeElement === from;
      },
    };
  }
  /** On top of what opened meanwhile. */
  function lift(): void {
    if (!region || typeof region.showPopover !== "function") return;
    if (region.matches(":popover-open")) region.hidePopover();
    region.showPopover();
  }

  function build(item: Item): HTMLElement {
    const { message, title, color = "neutral", action } = item.options;
    const element = doc.createElement("div");
    element.className = [cls("toast"), color === "neutral" ? "" : cls(`toast-${color}`)].filter(Boolean).join(" ");
    element.setAttribute("dir", "auto");
    element.style.order = String(++order);
    const body = doc.createElement("div");
    body.className = cls("toast-body");
    if (title) {
      const strong = doc.createElement("strong");
      strong.textContent = title;
      body.append(strong);
    }
    const text = doc.createElement("p");
    text.textContent = message;
    body.append(text);
    element.append(body);
    const itemScope = own.child();
    item.scope = itemScope;
    const button = (name: string, classes: string[]): HTMLButtonElement => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = classes.map(cls).join(" ");
      b.textContent = name;
      element.append(b);
      return b;
    };
    if (action) {
      const b = button(action.label, ["btn", "btn-outline", "btn-sm"]);
      itemScope.listen(b, "click", () => {
        if (action.onClick() !== false) close(item);
      });
    }
    const timed = Number.isFinite(item.remaining);
    // Something that stays can always be closed.
    if (item.options.dismissLabel || !timed) {
      const b = button("×", ["btn", "btn-ghost", "btn-square", "btn-sm"]);
      b.setAttribute("aria-label", item.options.dismissLabel ?? dismissLabel);
      itemScope.listen(b, "click", () => {
        close(item);
      });
    }
    // Without motion no line runs: one that only jumps to its end would say the wrong thing.
    if (timed && motionScale(region ?? doc.documentElement) > 0) {
      const line = (item.line = doc.createElement("span"));
      line.className = cls("toast-time");
      line.setAttribute("aria-hidden", "true");
      line.style.setProperty("--ab-toast-time", `${String(item.remaining)}ms`);
      line.style.animationPlayState = "paused";
      element.append(line);
    }
    return element;
  }

  function fill(): void {
    filling = null;
    if (own.disposed) return;
    const free = max - visible().length;
    glide(() => {
      for (const item of items.filter((i) => !i.element).slice(0, Math.max(0, free))) {
        open();
        const loud = item.options.assertive ?? item.options.color === "error";
        item.element = build(item);
        (loud ? assertive : polite)?.append(item.element);
        start(item);
      }
    });
  }
  function schedule(): void {
    if (filling !== null || own.disposed) return;
    const fresh = !region?.isConnected;
    open();
    filling = setTimeout(fill, fresh ? ANNOUNCE : 0);
  }

  function close(item: Item): void {
    if (item.closed) return;
    item.closed = true;
    stop(item);
    const index = items.indexOf(item);
    items.splice(index, 1);
    const element = item.element;
    item.line = null;
    const focused = element?.contains(doc.activeElement) ?? false;
    item.scope?.dispose();
    item.element = null;
    if (focused) {
      // The next toast, or where focus was before it came here.
      const next = visible()[Math.min(index, visible().length - 1)]?.element?.querySelector<HTMLElement>("button");
      if (next) next.focus();
      else (memory ?? rememberFocus(doc)).restore();
    }
    // It goes the way it came, and the others close the gap.
    const side = region?.getAttribute(`data-${prefix}placement`)?.startsWith("block-start")
      ? "block-start"
      : "block-end";
    const gone = element ? leaveTogether([element], { side }) : Promise.resolve();
    if (!visible().length) {
      memory = null;
      pause(false);
    }
    if (items.length) schedule();
    else
      void gone.then(() => {
        if (!items.length) closeRegion();
      });
    item.options.onClose?.();
  }
  function closeRegion(): void {
    if (region?.isConnected && region.matches(":popover-open")) region.hidePopover();
    regionScope?.dispose();
    regionScope = null;
    region?.remove();
    region = polite = assertive = null;
  }

  own.listen(doc, "visibilitychange", reading);
  // A modal dialog opened or closed: the region belongs to the topmost one.
  own.listen(
    doc,
    "toggle",
    (event) => {
      if ((event.target as Element).localName === "dialog" && region) {
        open();
        lift();
      }
    },
    true,
  );
  own.listen(
    doc,
    "close",
    () => {
      if (region) open();
    },
    true,
  );
  own.onDispose(() => {
    if (filling !== null) clearTimeout(filling);
    for (const item of items) {
      stop(item);
      item.closed = true;
      item.element = null;
    }
    items.length = 0;
    closeRegion();
  });

  return {
    show(input) {
      const given = typeof input === "string" ? { message: input } : input;
      const item: Item = {
        options: given,
        element: null,
        scope: null,
        line: null,
        remaining: given.duration ?? duration * (given.action ? 2 : 1),
        startedAt: 0,
        timer: null,
        closed: own.disposed,
      };
      if (!own.disposed) {
        items.push(item);
        schedule();
      }
      return {
        get element() {
          return item.element;
        },
        get closed() {
          return item.closed;
        },
        close() {
          close(item);
        },
      };
    },
    clear() {
      for (const item of [...items].reverse()) close(item);
    },
    get shown() {
      return visible().length;
    },
    get waiting() {
      return items.length - visible().length;
    },
  };
}
