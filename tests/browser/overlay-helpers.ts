// What the tests of overlay behaviors share: mounting them, and counting what they leave behind.

import type { Page } from "@playwright/test";
import { open } from "./helpers.ts";

export type Root = "dropdown" | "popover" | "tooltip" | "modal" | "drawer";

export const still = `<style>*, *::before, *::after, ::backdrop { transition: none !important; animation: none !important }</style>`;

interface Live {
  listeners: number;
  observers: number;
}
declare global {
  interface Window {
    /** Listeners and observers that exist now. */
    live: () => Live;
    log: string[];
  }
}

/** Counts listeners and observers from the start of the page. */
export const COUNT = `(() => {
  const targets = new Map();
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  const keyOf = (type, options) => type + "|" + String(typeof options === "boolean" ? options : Boolean(options?.capture));
  const drop = (target, key, listener) => targets.get(target)?.get(key)?.delete(listener);
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (listener && !(typeof options === "object" && options?.once)) {
      const key = keyOf(type, options);
      let byKey = targets.get(this);
      if (!byKey) targets.set(this, (byKey = new Map()));
      let set = byKey.get(key);
      if (!set) byKey.set(key, (set = new Set()));
      set.add(listener);
      const signal = typeof options === "object" ? options?.signal : null;
      if (signal) add.call(signal, "abort", () => drop(this, key, listener), { once: true });
    }
    return add.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    drop(this, keyOf(type, options), listener);
    return remove.call(this, type, listener, options);
  };
  const observers = new Set();
  for (const name of ["MutationObserver", "ResizeObserver", "IntersectionObserver"]) {
    const { observe, disconnect } = window[name].prototype;
    window[name].prototype.observe = function (...args) { observers.add(this); return observe.apply(this, args); };
    window[name].prototype.disconnect = function () { observers.delete(this); return disconnect.call(this); };
  }
  window.live = () => {
    let listeners = 0;
    for (const byKey of targets.values()) for (const set of byKey.values()) listeners += set.size;
    return { listeners, observers: observers.size };
  };
  window.log = [];
})();`;

/** Opens the fixture with the counters and the body; transitions are off unless \`motion\` is set. */
export async function overlayPage(
  page: Page,
  css: readonly string[],
  body: string,
  { motion = false }: { motion?: boolean } = {},
): Promise<void> {
  await page.addInitScript(COUNT);
  await open(page, css, (motion ? "" : still) + body);
  // What Playwright adds to the page for evaluating locators is not counted.
  await page.locator("html").evaluate(() => {
    const count = window.live;
    const before = count();
    window.live = () => {
      const now = count();
      return { listeners: now.listeners - before.listeners, observers: now.observers - before.observers };
    };
  });
}

/** Mounts behaviors on the document. */
export async function mountRoot(page: Page, ...names: Root[]): Promise<void> {
  await page.evaluate(async (names) => {
    const { dropdown } = await import("@abgin/ui/dropdown");
    const { popover } = await import("@abgin/ui/popover");
    const { tooltip } = await import("@abgin/ui/tooltip");
    const { modal } = await import("@abgin/ui/modal");
    const { drawer } = await import("@abgin/ui/drawer");
    const all = { dropdown, popover, tooltip, modal, drawer };
    for (const name of names) all[name].mount(document);
  }, names);
}
export async function unmountRoot(page: Page, ...names: Root[]): Promise<void> {
  await page.evaluate(async (names) => {
    const { dropdown } = await import("@abgin/ui/dropdown");
    const { popover } = await import("@abgin/ui/popover");
    const { tooltip } = await import("@abgin/ui/tooltip");
    const { modal } = await import("@abgin/ui/modal");
    const { drawer } = await import("@abgin/ui/drawer");
    const all = { dropdown, popover, tooltip, modal, drawer };
    for (const name of names) all[name].unmount(document);
  }, names);
}

/** A page on which the browser cannot anchor: neither the rules of the stylesheets apply, nor does the script see support. */
export const NO_ANCHORS = `<style>[popover] { position-area: none !important; position-try-fallbacks: none !important; inset: auto; margin: 0 }</style>`;
export const withoutAnchors = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (property: string, value?: string): boolean =>
      value === undefined ? supports(property) : property !== "position-area" && supports(property, value);
  });

/** The element with focus, in documents and dialogs. */
export const active = (page: Page): Promise<string> =>
  page.evaluate(() => document.activeElement?.id || (document.activeElement?.localName ?? ""));

export const isOpen = (page: Page, id: string): Promise<boolean> =>
  page.evaluate((id) => {
    const el = document.getElementById(id);
    return el !== null && (el.matches(":popover-open") || (el.localName === "dialog" && el.hasAttribute("open")));
  }, id);

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export const rect = (page: Page, selector: string): Promise<Rect> =>
  page.locator(selector).evaluate((el) => {
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return { left, top, right, bottom };
  });
