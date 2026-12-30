// Tabs (Authoring Practices, tabs pattern): one Tab stop, arrow keys along the list, and the panel of the selected tab. The
// state is in the document (`aria-selected`, `hidden`), so server rendering, morphing, and scripts may change it; this keeps
// it consistent. `select()` and an `abgin:select` event are for applications.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { rovingFocus, tabbable } from "./focus.ts";
import { together } from "./together.ts";

export interface TabSelectDetail {
  readonly tab: HTMLElement;
  readonly panel: HTMLElement | null;
  readonly previous: HTMLElement | null;
}

const TAB = '[role="tab"]';
const selected = (tab: Element): boolean => tab.getAttribute("aria-selected") === "true";
const usable = (tab: Element): boolean => !tab.matches(':disabled, [aria-disabled="true"], [hidden]');

/** Selects a tab, as a click on it would; false if it cannot be selected. Works on any mounted tabs. */
export function select(tab: HTMLElement): boolean {
  if (!usable(tab)) return false;
  // The behavior of its list notices the attribute and does the rest.
  tab.setAttribute("aria-selected", "true");
  return true;
}

let ids = 0;

function setup(element: HTMLElement, scope: Scope): void {
  const doc = element.ownerDocument;
  const prefix = readPrefix(doc.documentElement);
  const list = element.querySelector<HTMLElement>('[role="tablist"]');
  if (!list) return;
  const root = element.getRootNode() as Document | ShadowRoot;
  const horizontal = (): boolean => list.getAttribute("aria-orientation") !== "vertical";
  const tabsOf = (): HTMLElement[] =>
    [...list.querySelectorAll<HTMLElement>(TAB)].filter((t) => t.closest('[role="tablist"]') === list);
  const panelOf = (tab: Element): HTMLElement | null => {
    const id = tab.getAttribute("aria-controls");
    return id ? root.querySelector<HTMLElement>(`#${CSS.escape(id)}`) : null;
  };
  const made = new Set<HTMLElement>();

  let current: HTMLElement | null = null;
  /** Position of the selected tab in the list when it was selected, for when it is removed. */
  let place = 0;

  /** The tab's box at rest: while it is pressed, and as it springs back, it is drawn smaller around its middle. */
  const boxOf = (tab: HTMLElement): DOMRect => {
    const { left, top, width, height } = tab.getBoundingClientRect();
    const [x = 1, y = x] = getComputedStyle(tab)
      .scale.split(" ")
      .map((value) => Number.parseFloat(value) || 1);
    return new DOMRect(left + (width - width / x) / 2, top + (height - height / y) / 2, width / x, height / y);
  };

  const indicator = doc.createElement("span");
  indicator.className = `${prefix}tabs-indicator`;
  indicator.setAttribute("aria-hidden", "true");
  indicator.setAttribute("data-sort-ignore", "");
  let measured: number[] = [];
  /** Measures where the mark belongs, and returns the change that puts it there, if it has to move. */
  const placed = (move: boolean): (() => void) | undefined => {
    if (!current?.isConnected) return undefined;
    // Distances from the inline start are the same in both directions, so nothing is measured when the direction changes.
    const style = getComputedStyle(list);
    const rtl = style.direction === "rtl";
    const l = list.getBoundingClientRect();
    const t = boxOf(current);
    const scale = l.width / list.offsetWidth;
    const values: Record<string, number> =
      Math.abs(scale - 1) < 0.02
        ? {
            inline:
              (rtl ? l.right - t.right - list.scrollLeft : t.left - l.left + list.scrollLeft) -
              Number.parseFloat(style.borderInlineStartWidth),
            "inline-size": t.width,
            block: t.top - l.top + list.scrollTop - Number.parseFloat(style.borderBlockStartWidth),
            "block-size": t.height,
          }
        : {
            // Transformed: the layout, in whole pixels.
            inline: rtl ? list.clientWidth - current.offsetLeft - current.offsetWidth : current.offsetLeft,
            "inline-size": current.offsetWidth,
            block: current.offsetTop,
            "block-size": current.offsetHeight,
          };
    // Nothing moved: a mark that is on its way goes on. A tab that still springs back measures a hair off.
    const now = Object.values(values);
    if (now.every((value, k) => Math.abs(value - (measured[k] ?? NaN)) < 0.1)) return undefined;
    return () => {
      measured = now;
      indicator.toggleAttribute("data-moving", move);
      for (const [name, value] of Object.entries(values))
        indicator.style.setProperty(`--ab-private-tab-${name}`, `${String(value)}px`);
    };
  };
  const attach = (): void => {
    if (indicator.parentElement !== list) list.append(indicator);
  };
  const measure = (move: boolean): void => {
    if (current?.isConnected) attach();
    placed(move)?.();
  };

  /** Measures how far the list has to scroll for the tab to be in view, and returns the change: it, and nothing around it. */
  const revealed = (tab: HTMLElement): (() => void) => {
    const l = list.getBoundingClientRect();
    const t = boxOf(tab);
    const x = t.left < l.left ? t.left - l.left : Math.max(0, t.right - l.right);
    const y = t.top < l.top ? t.top - l.top : Math.max(0, t.bottom - l.bottom);
    return () => {
      if (x) list.scrollLeft += x;
      if (y) list.scrollTop += y;
    };
  };

  /** A panel without anything to focus is a Tab stop itself, so its content can be reached and scrolled. */
  const reachable = (panel: HTMLElement | null): (() => void) | undefined => {
    if (!panel || panel.hasAttribute("tabindex") || tabbable(panel).length) return undefined;
    return () => {
      panel.tabIndex = 0;
      made.add(panel);
    };
  };

  function show(tab: HTMLElement | null, event: boolean, first = false): void {
    const previous = current;
    current = tab;
    const all = tabsOf();
    place = tab ? all.indexOf(tab) : 0;
    for (const other of all) {
      const value = String(other === tab);
      if (other.getAttribute("aria-selected") !== value) other.setAttribute("aria-selected", value);
      const panel = panelOf(other);
      if (!panel) continue;
      if (panel.hidden !== (other !== tab)) panel.hidden = other !== tab;
      if (!panel.hasAttribute("aria-labelledby") && !panel.hasAttribute("aria-label")) {
        other.id ||= `ab-tab-${String(++ids)}`;
        panel.setAttribute("aria-labelledby", other.id);
      }
    }
    const panel = tab ? panelOf(tab) : null;
    if (!tab) indicator.remove();
    if (first) {
      // A page may start with many tabs: they measure together, and before the first paint.
      if (tab) attach();
      together(() => {
        if (scope.disposed) return undefined;
        const changes = [reachable(panel), placed(false), tab && tab === current ? revealed(tab) : undefined];
        return () => {
          for (const change of changes) change?.();
          // The selected tab is the Tab stop, also when another one has the focus.
          if (tab && tab === current && roving.current !== tab) roving.set(tab);
        };
      });
    } else {
      reachable(panel)?.();
      if (tab) {
        roving.set(tab);
        measure(previous !== null && previous !== tab && previous.isConnected);
        revealed(tab)();
      }
    }
    if (event && tab && tab !== previous)
      element.dispatchEvent(
        new CustomEvent<TabSelectDetail>("abgin:select", { bubbles: true, detail: { tab, panel, previous } }),
      );
  }

  const roving = rovingFocus(list, scope, {
    items: TAB,
    later: true,
    orientation: () => (horizontal() ? "horizontal" : "vertical"),
    owns: (item) => item.closest('[role="tablist"]') === list,
    onMove(tab) {
      // Selection follows focus, unless showing a panel is expensive or has side effects.
      if (element.getAttribute(`data-${prefix}activation`) !== "manual" && usable(tab)) show(tab, true);
    },
  });

  scope.listen(list, "click", (event) => {
    const tab = (event.target as Element | null)?.closest<HTMLElement>(TAB) ?? null;
    if (!tab || tab.closest('[role="tablist"]') !== list || event.defaultPrevented) return;
    if (usable(tab)) {
      if (tab !== current) show(tab, true);
    } else event.preventDefault();
  });

  // Tabs that come, go, or are selected or disabled by a script or a server.
  const update = (): void => {
    const all = tabsOf();
    const wanted = all.filter(selected);
    const next =
      wanted.find((t) => t !== current && usable(t)) ??
      (current && all.includes(current) && selected(current) ? current : null) ??
      wanted.find(usable) ??
      // The selected one is gone: its neighbor takes its place.
      all.slice(Math.min(place, Math.max(0, all.length - 1))).find(usable) ??
      [...all].reverse().find(usable) ??
      null;
    if (next !== current || wanted.length !== (next ? 1 : 0)) show(next, true);
    else {
      place = current ? all.indexOf(current) : 0;
      // A morph may have taken the attributes away that make one Tab stop.
      if (all.some((t) => t.tabIndex === 0 && t !== roving.current)) roving.update();
      reachable(current && panelOf(current))?.();
      measure(false);
    }
    observer.takeRecords();
  };
  const observer = scope.track(new MutationObserver(update));
  const sizes = scope.track(
    new ResizeObserver(() => {
      measure(false);
    }),
  );

  const initial = tabsOf();
  show(initial.find(selected) ?? initial.find(usable) ?? null, false, true);
  observer.observe(list, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      "aria-selected",
      "aria-disabled",
      "disabled",
      "hidden",
      "tabindex",
      "aria-controls",
      "aria-orientation",
    ],
  });
  // Sizes of tabs change the size of the list, or what it scrolls over.
  sizes.observe(list);
  for (const tab of initial) sizes.observe(tab);
  scope.onDispose(() => {
    indicator.remove();
    for (const panel of made) panel.removeAttribute("tabindex");
    made.clear();
  });
}

export const tabs: Behavior = /* @__PURE__ */ defineBehavior({ name: "tabs", setup });
