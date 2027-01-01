// Sidebar: collapses to a rail of icons and expands again. The toggles are buttons with the sidebar-toggle class inside the
// sidebar, or anywhere with aria-controls naming it. The state is the sidebar-collapsed class, so CSS, server templates,
// and other frameworks can set it too; this behavior keeps aria-expanded in step, can remember the state, and shows the
// label of a rail item in a tooltip, because the labels of a rail are hidden.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { anchorTo } from "./position.ts";
import { setState } from "./state-class.ts";

/** Detail of the `abgin:sidebar` event, dispatched on the sidebar after it collapsed or expanded. */
export interface SidebarToggleDetail {
  readonly collapsed: boolean;
}

/** Where a part stands, or NaN while it is hidden. */
const topOf = (part: Element): number => {
  const box = part.getBoundingClientRect();
  return box.height ? box.top : Number.NaN;
};

/** Collapses or expands a sidebar, as its toggle does; `force` sets the state. Returns whether it is collapsed now. */
export function setCollapsed(sidebar: HTMLElement, force?: boolean): boolean {
  const prefix = readPrefix(sidebar.ownerDocument.documentElement);
  const cls = `${prefix}sidebar-collapsed`;
  const collapsed = force ?? !sidebar.classList.contains(cls);
  if (sidebar.classList.contains(cls) === collapsed) return collapsed;
  // What moves up or down, because a title or a list left, glides there while the width changes.
  const parts = ["item", "title", "action", "toggle"].map((name) => `.${prefix}sidebar-${name}`);
  const before = [...sidebar.querySelectorAll(`${parts.join()}, hr`)].map((part) => [part, topOf(part)] as const);
  setState(sidebar, cls, collapsed);
  const { transitionDuration, transitionTimingFunction: easing } = getComputedStyle(sidebar);
  const timing = { duration: Number.parseFloat(transitionDuration) * 1000, easing };
  // A part on its way can reach past the end of the bar: no scroll bar flashes for it.
  sidebar.animate({ overflowY: ["hidden", "hidden"] }, timing);
  for (const [part, top] of before) {
    const y = top - topOf(part);
    if (y || Number.isNaN(top))
      part.animate(y ? { transform: [`translateY(${y}px)`, "none"] } : { opacity: [0, 1] }, timing);
  }
  sidebar.dispatchEvent(
    new CustomEvent<SidebarToggleDetail>("abgin:sidebar", { bubbles: true, detail: { collapsed } }),
  );
  return collapsed;
}

export const sidebar: Behavior = /* @__PURE__ */ defineBehavior({
  name: "sidebar",
  setup(element, scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const cls = (name: string): string => `${prefix}sidebar-${name}`;
    const storageKey = element.getAttribute(`data-${prefix}persist`);

    const toggles = (): HTMLElement[] => {
      const inside = [...element.querySelectorAll<HTMLElement>(`.${cls("toggle")}`)];
      const outside = element.id
        ? [...doc.querySelectorAll<HTMLElement>(`[aria-controls~="${CSS.escape(element.id)}"]`)]
        : [];
      return [...new Set([...inside, ...outside])];
    };
    const sync = (): void => {
      const expanded = String(!element.classList.contains(cls("collapsed")));
      for (const toggle of toggles()) toggle.setAttribute("aria-expanded", expanded);
    };

    // A remembered state wins over the markup; storage can be unavailable (private windows, blocked cookies).
    if (storageKey) {
      const saved = read(storageKey);
      if (saved !== null) setState(element, cls("collapsed"), saved === "collapsed");
    }
    sync();

    scope.listen(doc, "click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const toggle = target?.closest<HTMLElement>(`.${cls("toggle")}, [aria-controls]`);
      if (toggle && toggles().includes(toggle)) {
        setCollapsed(element);
        return;
      }
      // A group of a rail cannot show its items: the sidebar opens first, with the group open.
      const summary = target?.closest<HTMLElement>(`.${cls("group")} > summary`);
      if (summary && element.contains(summary) && element.classList.contains(cls("collapsed"))) {
        event.preventDefault();
        setCollapsed(element, false);
        summary.parentElement?.setAttribute("open", "");
      }
    });
    scope.listen(element, "abgin:sidebar", (event) => {
      if (event.target !== element) return;
      sync();
      hide();
      if (storageKey)
        write(storageKey, (event as CustomEvent<SidebarToggleDetail>).detail.collapsed ? "collapsed" : "expanded");
    });
    // Classes set by other code (a framework, a media query script) keep the toggles right.
    const observer = scope.track(new MutationObserver(sync));
    observer.observe(element, { attributes: true, attributeFilter: ["class"] });

    // Labels of a rail, as tooltips: one tooltip for the sidebar, in the top layer so the scrolling panel does not clip it.
    let tip: HTMLElement | null = null;
    let shown: Scope | null = null;
    const hide = (): void => {
      shown?.dispose();
      shown = null;
      if (tip?.matches(":popover-open")) tip.hidePopover();
    };
    const show = (item: HTMLElement): void => {
      const text = item.querySelector(`.${cls("label")}`)?.textContent.trim();
      if (
        !text ||
        !element.classList.contains(cls("collapsed")) ||
        typeof HTMLElement.prototype.showPopover !== "function"
      )
        return;
      hide();
      if (!tip) {
        tip = doc.createElement("span");
        tip.className = `${prefix}tooltip`;
        tip.setAttribute("popover", "manual");
        // The label is the item's name already; the tooltip only shows it.
        tip.setAttribute("aria-hidden", "true");
        tip.setAttribute("data-placement", "inline-end center");
        element.append(tip);
        scope.onDispose(() => tip?.remove());
      }
      tip.textContent = text;
      shown = scope.child();
      tip.showPopover();
      anchorTo(tip, item, shown, { fallback: { side: "inline-end", align: "center" }, offset: 10 });
    };
    const itemOf = (target: EventTarget | null): HTMLElement | null =>
      target instanceof Element
        ? target.closest<HTMLElement>(`.${cls("item")}, .${cls("action")}, .${cls("brand")}`)
        : null;

    scope.listen(element, "pointerover", (event) => {
      if ((event as PointerEvent).pointerType === "touch") return;
      const item = itemOf(event.target);
      if (item && element.contains(item)) show(item);
    });
    scope.listen(element, "pointerleave", hide);
    scope.listen(element, "focusin", (event) => {
      const item = itemOf(event.target);
      if (item && item.matches(":focus-visible")) show(item);
      else hide();
    });
    scope.listen(element, "focusout", (event) => {
      if (!element.contains((event as FocusEvent).relatedTarget as Node | null)) hide();
    });
    scope.listen(element, "scroll", hide, true);
    scope.listen(doc, "keydown", (event) => {
      if ((event as KeyboardEvent).key === "Escape" && shown) hide();
    });
    scope.onDispose(hide);
  },
});

function read(key: string): string | null {
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    globalThis.localStorage.setItem(key, value);
  } catch {
    // The state is not remembered; the sidebar still works.
  }
}
