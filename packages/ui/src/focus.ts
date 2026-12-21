// Focus utilities for composite widgets and overlays. They follow the platform: native focus order, native `:focus-visible`,
// native modality (`<dialog>.showModal()` makes the rest of the page inert and returns focus; nothing here traps focus).
// No state is kept outside the given scope, and nothing runs until a function is called.

import type { Scope } from "@abgin/core/lifecycle";
import { directionOf } from "./direction.ts";
import { navigationIndex, navigationIntent, usesArrowKeys, type Orientation } from "./keyboard.ts";
import { together } from "./together.ts";

const CANDIDATES =
  'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, iframe, audio[controls], ' +
  'video[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]';

/** Whether an element is rendered: not hidden by `display`, `visibility`, or `content-visibility`. */
function isRendered(element: Element): boolean {
  if (typeof element.checkVisibility === "function")
    return element.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: false });
  return element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible";
}

/** Whether `focus()` on the element would focus it now. */
export function isFocusable(element: Element): element is HTMLElement {
  if (!element.matches(CANDIDATES) || element.matches(":disabled") || element.closest("[inert]")) return false;
  // Only the first `summary` of a `details` is a control.
  if (element.localName === "summary" && !element.hasAttribute("tabindex")) {
    const parent = element.parentElement;
    if (parent?.localName !== "details" || parent.querySelector(":scope > summary") !== element) return false;
  }
  return isRendered(element);
}

/** Whether Tab reaches the element: focusable, and not taken out of the order by a negative `tabindex`. */
export function isTabbable(element: Element): element is HTMLElement {
  if (!isFocusable(element)) return false;
  // Browsers report `tabIndex` -1 for editing hosts, which Tab reaches.
  return element.tabIndex >= 0 || (element.isContentEditable && !element.hasAttribute("tabindex"));
}

/** The elements inside `container` that Tab reaches, in document order. */
export function tabbable(container: ParentNode): HTMLElement[] {
  return [...container.querySelectorAll(CANDIDATES)].filter(isTabbable);
}

export interface FocusReturn {
  /**
   * Focuses the remembered element again if it can still be focused, otherwise `fallback` or the nearest remaining
   * ancestor that can. Returns whether something was focused. Does nothing when the user moved focus elsewhere
   * meanwhile, unless `force` is set.
   */
  restore(options?: { readonly fallback?: HTMLElement | null; readonly force?: boolean }): boolean;
}

/**
 * Remembers the focused element before content that takes focus opens, or before focused content is removed. Native
 * dialogs and popovers do this themselves; use it where they are not involved.
 */
export function rememberFocus(doc: Document = document): FocusReturn {
  const element = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
  const ancestors: Element[] = [];
  for (let e = element?.parentElement ?? null; e && e !== doc.body; e = e.parentElement) ancestors.push(e);
  const focus = (target: HTMLElement): boolean => {
    target.focus();
    return doc.activeElement === target;
  };
  return {
    restore({ fallback = null, force = false } = {}) {
      const active = doc.activeElement;
      // Focus rests on the body (or nothing) when its element was removed or hidden; anything else is the user's choice.
      const lost = active === null || active === doc.body || !isRendered(active);
      if (!force && !lost) return false;
      if (element && element !== doc.body && element.isConnected && isFocusable(element) && focus(element)) return true;
      if (fallback?.isConnected && isFocusable(fallback) && focus(fallback)) return true;
      for (const ancestor of ancestors)
        if (ancestor.isConnected && isFocusable(ancestor) && focus(ancestor)) return true;
      return false;
    },
  };
}

export interface RovingOptions {
  /** Selector of the items inside the container. */
  readonly items: string;
  /** The axis; a function is read per key, so it may change. */
  readonly orientation?: Orientation | (() => Orientation);
  /** Which of the matching elements belong to this widget (not to one inside it); all by default. */
  readonly owns?: (item: HTMLElement) => boolean;
  /** Whether navigation continues at the other end (default `true`). */
  readonly wrap?: boolean;
  /** Finds the first Tab stop together with the other components a page starts with, a moment after this call. */
  readonly later?: boolean;
  /** Called after the user moved to an item with the keyboard. */
  readonly onMove?: (item: HTMLElement) => void;
}

export interface Roving {
  /** The item Tab reaches, or `null` without items. */
  readonly current: HTMLElement | null;
  /** Makes an item the one Tab reaches, without moving focus. */
  set(item: HTMLElement): void;
  /** Evaluates the items again; insertions, removals, and `disabled` and `hidden` changes are noticed by themselves. */
  update(): void;
}

/**
 * Roving focus for a composite widget (toolbar, tab list, menu): the widget is one Tab stop, and arrow keys, Home, and
 * End move between its items. The direction is read per key press. Items keep their own keys (arrow keys in a text field
 * stay there). Everything is released with the scope, and `tabindex` attributes are restored.
 */
export function rovingFocus(container: HTMLElement, scope: Scope, options: RovingOptions): Roving {
  const { items, orientation = "horizontal", owns = () => true, wrap = true, later = false, onMove } = options;
  const original = new Map<HTMLElement, string | null>();
  let current: HTMLElement | null = null;

  const list = (): HTMLElement[] =>
    [...container.querySelectorAll<HTMLElement>(items)].filter(
      (item) => owns(item) && !item.matches(":disabled") && !item.closest("[inert]") && isRendered(item),
    );
  const itemOf = (event: Event): HTMLElement | null => {
    const target = event.composedPath().find((node): node is HTMLElement => node instanceof HTMLElement);
    const item = target?.closest<HTMLElement>(items) ?? null;
    return item && container.contains(item) && owns(item) ? item : null;
  };
  const write = (item: HTMLElement, value: string): void => {
    if (!original.has(item)) original.set(item, item.getAttribute("tabindex"));
    if (item.getAttribute("tabindex") !== value) item.setAttribute("tabindex", value);
  };
  const preferred = (all: readonly HTMLElement[]): HTMLElement | null => {
    const focused = container.ownerDocument.activeElement;
    return (
      all.find((item) => item === focused) ??
      all.find((item) => item === current) ??
      all.find((item) =>
        item.matches('[aria-selected="true"], [aria-checked="true"], [aria-current]:not([aria-current="false"])'),
      ) ??
      all[0] ??
      null
    );
  };
  const apply = (item: HTMLElement | null, all: readonly HTMLElement[]): void => {
    current = item;
    for (const other of all) write(other, other === item ? "0" : "-1");
    // Items that cannot be reached now (disabled, hidden) must not come back as a second Tab stop.
    for (const known of [...original.keys()]) {
      if (!known.isConnected) original.delete(known);
      else if (known !== item) write(known, "-1");
    }
  };
  const update = (): void => {
    const all = list();
    apply(preferred(all), all);
  };

  scope.listen(container, "keydown", (event) => {
    const e = event as KeyboardEvent;
    const item = itemOf(e);
    if (!item || (e.target instanceof Element && usesArrowKeys(e.target))) return;
    const axis = typeof orientation === "function" ? orientation() : orientation;
    const intent = navigationIntent(e, { orientation: axis, direction: directionOf(container) });
    if (!intent) return;
    const all = list();
    const target = all[navigationIndex(intent, all.indexOf(item), all.length, wrap)];
    if (!target) return;
    e.preventDefault();
    if (target === item) return;
    apply(target, all);
    target.focus();
    onMove?.(target);
  });
  scope.listen(container, "focusin", (event) => {
    const item = itemOf(event);
    if (item && item !== current) {
      const all = list();
      if (all.includes(item)) apply(item, all);
    }
  });
  // Without it, removing or disabling the current item would leave the widget without a Tab stop.
  const observer = scope.track(new MutationObserver(update));
  observer.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled", "hidden", "inert"],
  });
  scope.onDispose(() => {
    for (const [item, value] of original) {
      if (value === null) item.removeAttribute("tabindex");
      else item.setAttribute("tabindex", value);
    }
    original.clear();
    current = null;
  });
  if (later)
    together(() => {
      if (scope.disposed) return undefined;
      const all = list();
      return () => {
        apply(preferred(all), all);
      };
    });
  else update();

  return {
    get current() {
      return current;
    },
    set(item) {
      const all = list();
      if (all.includes(item)) apply(item, all);
    },
    update,
  };
}
