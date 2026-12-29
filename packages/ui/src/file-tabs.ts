// File tabs: `<div class="tabs file-tabs">`, the open files of an editor or the pages of an app. They are the tabs of
// tabs.ts, sorted by sortable.ts. This adds what makes them files: a cross that closes one, a mark for unsaved work, and
// the way of a tab into another pane or to the edge of one, where a new pane opens (split.ts).
//
// Nothing here decides for the app. Closing sends `abgin:file-close`, a new order or another group `abgin:sort`, and a
// new pane `abgin:file-split`. An app that draws the page itself cancels the event and changes its state; without that
// this script changes the page.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { createAnnouncer } from "./announce.ts";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { inlineSign, directionOf } from "./direction.ts";
import { flowFrom } from "./drag.ts";
import { sortable, sortTo, sortZones, type SortDetail, type SortZone } from "./sortable.ts";
import { removePane, split } from "./split.ts";
import { select, tabs } from "./tabs.ts";

/** Detail of `abgin:file-close`, sent on the file tabs before a tab closes. Cancel it to ask, or to close it yourself. */
export interface FileCloseDetail {
  /** `data-sort-id` of the tab, or an empty text. */
  readonly id: string;
  readonly tab: HTMLElement;
}
/** The side of a pane where a new one opens. `start` is where people begin to read a line. */
export type PaneSide = "start" | "end" | "top" | "bottom";
/** Detail of `abgin:file-split`, sent on the file tabs a tab leaves for a new pane. Cancel it to draw the pane yourself. */
export interface FileSplitDetail {
  readonly id: string;
  readonly tab: HTMLElement;
  /** The pane that gives half of its room, and the side of it where the new one stands. */
  readonly pane: HTMLElement;
  readonly side: PaneSide;
}

const WORDS = {
  "data-label-unsaved": "Not saved",
  "data-label-place": "{place} of {count}",
};
/** How near the edge of a pane a tab opens a new one, as a share of the pane. */
const EDGE = 0.28;

const mounted = new Set<HTMLElement>();
const listOf = (root: Element | null | undefined): HTMLElement | null =>
  root?.querySelector<HTMLElement>('[role="tablist"]') ?? null;
const tabsIn = (list: Element | null): HTMLElement[] =>
  list ? [...list.querySelectorAll<HTMLElement>('[role="tab"]')] : [];
const rootOf = (el: Element | null | undefined): HTMLElement | null =>
  [...mounted].find((root) => el && root.contains(el)) ?? null;
/** A tab that people can't close: `data-keep`, or one that is not available. */
const stays = (tab: Element): boolean => tab.matches('[data-keep], :disabled, [aria-disabled="true"]');
const idOf = (tab: Element): string => tab.getAttribute("data-sort-id") ?? "";
const panelOf = (tab: Element): HTMLElement | null =>
  tab.ownerDocument.getElementById(tab.getAttribute("aria-controls") ?? "");
/** The pane of a split that these tabs stand in, if they do. */
const paneOf = (root: HTMLElement): HTMLElement | null => {
  const pane = root.closest<HTMLElement>(`.${readPrefix(root.ownerDocument.documentElement)}split-pane`);
  return pane?.parentElement && split.isMounted(pane.parentElement) ? pane : null;
};

/** Notes where the tabs stand, and lets them glide once the list has changed. Returns what gives the focus on. */
function soften(list: HTMLElement): void {
  const seen = new Map(tabsIn(list).map((tab) => [tab, tab.getBoundingClientRect()]));
  const focused = list.contains(list.ownerDocument.activeElement);
  const watch = new MutationObserver(() => {
    done();
    // The tabs choose the next one first.
    void Promise.resolve().then(() => {
      flowFrom(seen, list);
      if (focused && !list.contains(list.ownerDocument.activeElement))
        list.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    });
  });
  // An app may ask first whether the work should be saved.
  const timer = setTimeout(() => {
    done();
  }, 1200);
  const done = (): void => {
    clearTimeout(timer);
    watch.disconnect();
  };
  watch.observe(list, { childList: true });
}

/** A pane whose last tab is gone gives its room back. The only one stays, empty. */
function tidy(root: HTMLElement): void {
  const pane = paneOf(root);
  if (!pane || tabsIn(listOf(root)).length || root.hasAttribute("data-keep")) return;
  const group = listOf(root)?.getAttribute("data-sort-group");
  if (
    [...mounted].some(
      (each) => each !== root && each.isConnected && listOf(each)?.getAttribute("data-sort-group") === group,
    )
  )
    void removePane(pane);
}

/** Closes a tab as its cross does: sends `abgin:file-close`, and when nobody cancels it takes the tab and its panel away. */
export function closeTab(tab: HTMLElement): void {
  const root = rootOf(tab);
  const list = listOf(root);
  if (!root || !list) return;
  soften(list);
  const detail: FileCloseDetail = { id: idOf(tab), tab };
  if (
    !root.dispatchEvent(
      new CustomEvent<FileCloseDetail>("abgin:file-close", { bubbles: true, cancelable: true, detail }),
    )
  )
    return;
  panelOf(tab)?.remove();
  tab.remove();
  tidy(root);
}

/** The same element without what is in it, and without what belongs to the other one. */
function shell(el: HTMLElement): HTMLElement {
  const copy = el.cloneNode(false) as HTMLElement;
  for (const name of copy.getAttributeNames())
    if (name === "id" || name === "tabindex" || /^data-(split|abgin)-/.test(name)) copy.removeAttribute(name);
  for (const name of [...copy.style])
    if (name.startsWith("--ab-private-") || name === "--ab-split-size") copy.style.removeProperty(name);
  return copy;
}

/** Opens a new pane beside a pane and puts the tab into it: for a button "Split right", a menu or a key. */
export function splitTab(tab: HTMLElement, side: PaneSide, pane: HTMLElement | null = null): void {
  const root = rootOf(tab);
  const from = root && paneOf(root);
  const beside = pane ?? from;
  const around = beside?.parentElement;
  if (!root || !from || !beside || !around) return;
  const doc = root.ownerDocument;
  const list = listOf(root) as HTMLElement;
  const focused = tab.contains(doc.activeElement);
  const detail: FileSplitDetail = { id: idOf(tab), tab, pane: beside, side };
  if (
    !root.dispatchEvent(
      new CustomEvent<FileSplitDetail>("abgin:file-split", { bubbles: true, cancelable: true, detail }),
    )
  )
    return;

  // The new pane is made like the one the tab comes from, with every element down to its list.
  const made = shell(from);
  let inner = made;
  const way: HTMLElement[] = [];
  for (let each: HTMLElement | null = list; each && each !== from; each = each.parentElement) way.unshift(each);
  let group = made;
  for (const each of way) {
    const copy = shell(each);
    inner.append(copy);
    inner = copy;
    if (each === root) group = copy;
  }
  beside.id ||= `pane-${Math.random().toString(36).slice(2, 8)}`;
  made.setAttribute("data-split-new", beside.id);
  const panel = panelOf(tab);
  const place = (): void => {
    if (side === "start" || side === "top") beside.before(made);
    else beside.after(made);
  };
  const cls = (name: string): string => `${readPrefix(doc.documentElement)}split${name}`;
  const down = side === "top" || side === "bottom";
  if (down === around.classList.contains(cls("-vertical"))) place();
  else {
    // The other direction: the pane becomes a split of its own.
    const wrap = doc.createElement("div");
    wrap.className = [...around.classList]
      .filter((name) => name === cls("") || [cls("-gap"), cls("-grip"), cls("-quiet")].includes(name))
      .join(" ");
    wrap.classList.toggle(cls("-vertical"), down);
    wrap.classList.add(cls("-pane"));
    const size = beside.style.getPropertyValue("--ab-split-size");
    if (size) wrap.style.setProperty("--ab-split-size", size);
    beside.style.removeProperty("--ab-split-size");
    beside.replaceWith(wrap);
    wrap.append(beside);
    place();
    split.mount(wrap);
  }
  inner.append(tab);
  if (panel) group.append(panel);
  fileTabs.mount(group);
  select(tab);
  if (focused) tab.focus({ preventScroll: true });
  tidy(root);
}

/** What is under a tab in the hand beside the lists: the middle of a pane is its list, and an edge a new pane. */
function zoneAt(tab: HTMLElement, from: HTMLElement, x: number, y: number): SortZone | HTMLElement | null {
  const source = rootOf(from);
  if (!source) return null;
  const under = tab.ownerDocument.elementFromPoint(x, y);
  const near = rootOf(under) ?? rootOf(under?.closest('[class*="split-pane"]')?.querySelector('[role="tablist"]'));
  const list = listOf(near);
  if (!near || !list || list.getAttribute("data-sort-group") !== from.getAttribute("data-sort-group")) return null;
  const pane = paneOf(near);
  const other = near === source ? null : list;
  const bar = list.getBoundingClientRect();
  if (!pane || (y >= bar.top && y <= bar.bottom) || (!other && tabsIn(list).length < 2)) return other;
  const box = pane.getBoundingClientRect();
  const rtl = inlineSign(directionOf(pane)) < 0;
  const [across, down] = [(x - box.left) / box.width, (y - box.top) / box.height];
  const [far, side] = (
    [
      [across, rtl ? "end" : "start"],
      [1 - across, rtl ? "start" : "end"],
      [down, "top"],
      [1 - down, "bottom"],
    ] as [number, PaneSide][]
  ).reduce((a, b) => (b[0] < a[0] ? b : a));
  if (far > EDGE) return other;
  const [w, h] = side === "top" || side === "bottom" ? [box.width, box.height / 2] : [box.width / 2, box.height];
  return {
    box: { x: far === 1 - across ? box.right - w : box.left, y: side === "bottom" ? box.bottom - h : box.top, w, h },
    drop() {
      splitTab(tab, side, pane);
    },
  };
}

function setup(root: HTMLElement, scope: Scope): void {
  const doc = root.ownerDocument;
  const prefix = readPrefix(doc.documentElement);
  const list = listOf(root);
  if (!list) return;
  const announcer = createAnnouncer(scope);
  const cls = `${prefix}file-tabs-close`;
  const word = (name: keyof typeof WORDS): string => root.getAttribute(name) ?? WORDS[name];

  /** Every tab has its cross, and says that it isn't saved. */
  const made = new Set<Element>();
  const ready = (): void => {
    for (const tab of tabsIn(list)) {
      const cross = tab.querySelector(`.${cls}`);
      const keeps = stays(tab);
      if (!cross && !keeps) {
        const sign = doc.createElement("span");
        sign.className = cls;
        // A tab is one thing for a screen reader, so the cross is only for the pointer. The key is Delete.
        sign.setAttribute("aria-hidden", "true");
        tab.append(sign);
        made.add(sign);
      } else if (cross && keeps && made.delete(cross)) cross.remove();
      if (!keeps && !tab.hasAttribute("aria-keyshortcuts")) tab.setAttribute("aria-keyshortcuts", "Delete");
      const unsaved = tab.hasAttribute("data-unsaved");
      if (unsaved && !tab.hasAttribute("aria-description"))
        tab.setAttribute("aria-description", word("data-label-unsaved"));
      else if (!unsaved && tab.getAttribute("aria-description") === word("data-label-unsaved"))
        tab.removeAttribute("aria-description");
    }
  };
  ready();
  mounted.add(root);
  list.classList.add(`${prefix}sortable`);
  tabs.mount(root);
  sortable.mount(list);
  if (mounted.size === 1) sortZones.add(zoneAt);

  const watch = scope.track(
    new MutationObserver((changes) => {
      ready();
      // The one in the hand is the one to look at.
      for (const { target, attributeName } of changes)
        if (attributeName === "data-sort-lifted" && target instanceof HTMLElement && target.hasAttribute(attributeName))
          select(target);
    }),
  );
  watch.observe(list, {
    childList: true,
    subtree: true,
    attributeFilter: ["data-unsaved", "data-keep", "data-sort-lifted", "disabled", "aria-disabled"],
  });

  const tabAt = (target: EventTarget | null): HTMLElement | null => {
    const tab = target instanceof Element ? target.closest<HTMLElement>('[role="tab"]') : null;
    return tab && list.contains(tab) ? tab : null;
  };
  /** Whether a press is on the cross. Not every browser says so for what is in a button, so its place is asked. */
  const onCross = (tab: HTMLElement, e: MouseEvent): boolean => {
    const r = tab.querySelector(`.${cls}`)?.getBoundingClientRect();
    if (!r?.width) return false;
    const reach = Math.max(0, 24 - r.width) / 2;
    return (
      e.clientX >= r.left - reach &&
      e.clientX <= r.right + reach &&
      e.clientY >= r.top - reach &&
      e.clientY <= r.bottom + reach
    );
  };
  let pressed: HTMLElement | null = null;
  scope.listen(
    list,
    "pointerdown",
    (raw) => {
      const e = raw as PointerEvent;
      const tab = tabAt(e.target);
      pressed = tab && e.button === 0 && onCross(tab, e) ? tab : null;
      if (pressed) e.stopPropagation();
      else if (tab && e.button === 0 && e.pointerType === "mouse") select(tab);
    },
    { capture: true },
  );
  scope.listen(
    list,
    "click",
    (raw) => {
      const e = raw as MouseEvent;
      const tab = tabAt(e.target);
      if (!tab || !pressed) return;
      e.preventDefault();
      e.stopPropagation();
      if (pressed === tab && onCross(tab, e)) closeTab(tab);
      pressed = null;
    },
    { capture: true },
  );
  // The middle button closes, as in a browser.
  scope.listen(list, "mousedown", (e) => {
    if ((e as MouseEvent).button === 1 && tabAt(e.target)) e.preventDefault();
  });
  scope.listen(list, "auxclick", (e) => {
    const tab = tabAt(e.target);
    if (tab && (e as MouseEvent).button === 1 && !stays(tab)) closeTab(tab);
  });

  scope.listen(
    list,
    "keydown",
    (raw) => {
      const e = raw as KeyboardEvent;
      const tab = tabAt(e.target);
      if (!tab) return;
      if (e.key === "Delete" && !stays(tab)) closeTab(tab);
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.startsWith("Arrow")) {
        const by =
          e.key === "ArrowDown"
            ? 1
            : e.key === "ArrowUp"
              ? -1
              : (e.key === "ArrowRight" ? 1 : -1) * inlineSign(directionOf(list));
        // Past the last place it goes on in the next group.
        const groups = tabsIn(list).indexOf(tab) + by;
        const all = [...mounted].map(listOf).filter((each): each is HTMLElement => !!each);
        const same = all
          .filter((each) => each.getAttribute("data-sort-group") === list.getAttribute("data-sort-group"))
          .sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
        const within = groups >= 0 && groups < tabsIn(list).length;
        const to = within ? list : list.hasAttribute("data-sort-group") ? same[same.indexOf(list) + by] : undefined;
        if (to) {
          sortTo(tab, within ? groups : by > 0 ? 0 : tabsIn(to).length, to);
          const now = tabsIn(to);
          const words = { place: now.indexOf(tab) + 1, count: now.length };
          if (words.place)
            announcer.announce(
              word("data-label-place").replace(/\{(\w+)\}/g, (_, k: string) => String(words[k as "place"])),
            );
        }
      } else return;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true },
  );

  // A tab that went to another group takes what it shows along, and may leave an empty pane.
  scope.listen(doc, "abgin:sort", (event) => {
    const { item, from, to } = (event as CustomEvent<SortDetail>).detail;
    if (from !== list || to === list) return;
    queueMicrotask(() => {
      if (event.defaultPrevented) return;
      const panel = panelOf(item);
      if (panel && root.contains(panel)) rootOf(to)?.append(panel);
      tidy(root);
    });
  });

  scope.onDispose(() => {
    mounted.delete(root);
    if (!mounted.size) sortZones.delete(zoneAt);
    for (const sign of made) sign.remove();
    sortable.unmount(list);
    tabs.unmount(root);
  });
}

/** Mount it on each `file-tabs`, or let `@abgin/ui/auto` do it. It mounts the tabs and the sorting of its list too. */
export const fileTabs: Behavior = /* @__PURE__ */ defineBehavior({ name: "file-tabs", setup });
