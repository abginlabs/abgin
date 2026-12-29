// What the browser tests of @abgin/move share (move-*.e2e.ts): a desk made from markup with the parts a test needs, a
// log of the events the package sends, where an object stands, what a screen reader heard, and drags with a mouse or
// a finger. Everything waits for a state, never for a time: GitHub's machines are slower than this one.

import { expect, type Locator, type Page } from "@playwright/test";
import type { MoveHistory } from "@abgin/move/history";
import { CSS, open } from "./helpers.ts";

export const MOVE_SHEETS = [CSS.all, "/packages/move/dist/move.css"] as const;
export const WINDOW_SHEETS = [
  ...MOVE_SHEETS,
  "/packages/css/dist/components/window-bar.css",
  "/packages/move/dist/window.css",
  "/packages/move/dist/snap-layouts.css",
] as const;

/** The parts a desk can mount besides the engine, as they are exported. */
const BEHAVIORS = {
  resize: "moveResize",
  snap: "moveSnap",
  menu: "moveMenu",
  drop: "moveDrop",
  window: "moveWindows",
  "snap-layouts": "moveSnapLayouts",
} as const;
export type Part = keyof typeof BEHAVIORS;

const EVENTS = [
  "abgin:move",
  "abgin:move-change",
  "abgin:order",
  "abgin:resize",
  "abgin:drop",
  "abgin:dropped",
  "abgin:open",
  "abgin:move-menu",
  "abgin:history",
  "abgin:close",
  "abgin:closed",
  "abgin:window",
] as const;

export interface Logged {
  readonly type: string;
  /** The detail, with every element as its data-move name or its id. */
  readonly detail: Record<string, unknown>;
}

declare global {
  interface Window {
    moveLog: Logged[];
    moveHistory?: MoveHistory;
    /** Unmounts every part from every area, the parts before the engine, and ends the history. */
    moveUnmount: () => void;
  }
}

export interface DeskOptions {
  readonly parts?: readonly Part[];
  /** Undo and redo on the first area. */
  readonly history?: boolean;
  readonly sheets?: readonly string[];
  /** One of the six styles; the four of @abgin/styles bring their own sheet. */
  readonly look?: string;
}

/** Opens a page with the markup and mounts the engine and the parts on every area, the outer ones first. */
export async function desk(page: Page, html: string, options: DeskOptions = {}): Promise<void> {
  const { look } = options;
  const own = look && look !== "standard" && look !== "glass" ? [`/packages/styles/dist/${look}.css`] : [];
  await open(page, [...(options.sheets ?? MOVE_SHEETS), ...own], html);
  await page.evaluate(
    async ([names, history, events, style]) => {
      if (style) document.documentElement.dataset["style"] = style;
      const log: Logged[] = [];
      window.moveLog = log;
      const plain = (value: unknown): unknown => {
        if (value instanceof HTMLElement) return value.dataset["move"] ?? value.id;
        if (Array.isArray(value)) return value.map(plain);
        if (value && typeof value === "object")
          return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, plain(inner)]));
        return value;
      };
      for (const type of events)
        document.addEventListener(type, (event) => {
          log.push({ type, detail: plain((event as CustomEvent).detail) as Record<string, unknown> });
        });
      const { moveArea } = await import("@abgin/move");
      const behaviors = [moveArea];
      for (const [part, name] of names) {
        const module = (await import(`@abgin/move/${part}`)) as Record<string, typeof moveArea>;
        const behavior = module[name];
        if (behavior) behaviors.push(behavior);
      }
      const areas = [...document.querySelectorAll<HTMLElement>(".move-area")];
      for (const area of areas) for (const behavior of behaviors) behavior.mount(area);
      const { createScope } = await import("@abgin/core/lifecycle");
      const scope = createScope();
      if (history) {
        const { moveHistory } = await import("@abgin/move/history");
        const root = areas[0];
        if (root) window.moveHistory = moveHistory(root, scope);
      }
      window.moveUnmount = () => {
        scope.dispose();
        for (const area of [...areas].reverse())
          for (const behavior of [...behaviors].reverse()) behavior.unmount(area);
      };
    },
    [
      (options.parts ?? []).map((part) => [part, BEHAVIORS[part]] as const),
      options.history ?? false,
      EVENTS,
      look ?? "",
    ] as const,
  );
}

/** An object of a desk, by its data-move name. */
export const object = (page: Page, name: string): Locator => page.locator(`[data-move="${name}"]`);

/** Where an object rests, from the start and top of its area's room, rounded to whole pixels. */
export const place = (page: Page, name: string): Promise<{ x: number; y: number; width: number; height: number }> =>
  object(page, name).evaluate(async (el) => {
    if (!(el instanceof HTMLElement)) throw new Error("not an element of the page");
    const { areaAround, moveAreaOf } = await import("@abgin/move");
    const area = areaAround(el.parentElement);
    const box = area && moveAreaOf(area)?.placeOf(el);
    if (!box) throw new Error(`${el.dataset["move"] ?? ""} is in no area`);
    return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
  });

/** Waits until an object rests at a place, give or take a pixel. */
export async function restsAt(page: Page, name: string, x: number, y: number): Promise<void> {
  await expect
    .poll(async () => {
      const p = await place(page, name);
      return Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1 ? "there" : `${String(p.x)}, ${String(p.y)}`;
    })
    .toBe("there");
}

/** Waits until an object is seen where it rests: its glide is over. */
export async function still(page: Page, name: string): Promise<void> {
  await expect
    .poll(() =>
      object(page, name).evaluate(async (el) => {
        if (!(el instanceof HTMLElement)) return false;
        const { areaAround, moveAreaOf } = await import("@abgin/move");
        const area = areaAround(el.parentElement);
        const box = area && moveAreaOf(area)?.placeOf(el);
        if (!area || !box) return false;
        const r = el.getBoundingClientRect();
        const a = area.getBoundingClientRect();
        const s = getComputedStyle(area);
        // Rectangles are in pixels of the screen, which a zoomed page makes larger than the area's own.
        const zoom = a.width / area.offsetWidth;
        const x =
          s.direction === "rtl"
            ? (a.right - r.right) / zoom -
              (area.offsetWidth - area.clientWidth - area.clientLeft) -
              parseFloat(s.paddingRight)
            : (r.left - a.left) / zoom - area.clientLeft - parseFloat(s.paddingLeft);
        const y = (r.top - a.top) / zoom - area.clientTop - parseFloat(s.paddingTop);
        return Math.abs(x - box.x) < 1.5 && Math.abs(y - box.y) < 1.5;
      }),
    )
    .toBe(true);
}

/** The events of a type sent so far. */
export const sent = (page: Page, type: string): Promise<Record<string, unknown>[]> =>
  page.evaluate((t) => window.moveLog.filter((e) => e.type === t).map((e) => e.detail), type);

/** Waits until a screen reader has heard these words, in any live region of the page. */
export async function heard(page: Page, words: string | RegExp): Promise<void> {
  await expect(page.locator("[aria-live]").filter({ hasText: words })).toHaveCount(1);
}

/** The middle of an element on the screen. */
export async function middle(target: Locator): Promise<{ x: number; y: number }> {
  const box = await target.boundingBox();
  if (!box) throw new Error("not on the screen");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Drags with the mouse from a point by an offset, in steps, as a hand does, holding the keys given. */
export async function drag(
  page: Page,
  from: { x: number; y: number },
  dx: number,
  dy: number,
  options: { readonly keys?: readonly string[]; readonly steps?: number; readonly release?: boolean } = {},
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (const key of options.keys ?? []) await page.keyboard.down(key);
  await page.mouse.move(from.x + dx, from.y + dy, { steps: options.steps ?? 8 });
  if (options.release === false) return;
  await page.mouse.up();
  for (const key of options.keys ?? []) await page.keyboard.up(key);
}

/**
 * A finger, as pointer events of the type touch: Playwright has no touch drag, so the events are made in the page, at
 * the element under the point. Real touch screens stay a check by hand.
 */
export const finger = (
  page: Page,
  type: "pointerdown" | "pointermove" | "pointerup",
  x: number,
  y: number,
): Promise<void> =>
  page.evaluate(
    ([type, x, y]) => {
      const target = document.elementFromPoint(x, y);
      // After the press the pointer stays with what it pressed, as a finger does.
      const held = (window as unknown as { held?: Element | undefined }).held;
      const to = type === "pointerdown" ? target : (held ?? target);
      if (type === "pointerdown") (window as unknown as { held?: Element | undefined }).held = target ?? undefined;
      to?.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 7,
          pointerType: "touch",
          isPrimary: true,
          bubbles: true,
          cancelable: true,
          composed: true,
          clientX: x,
          clientY: y,
          button: type === "pointermove" ? -1 : 0,
          buttons: type === "pointerup" ? 0 : 1,
        }),
      );
    },
    [type, x, y] as const,
  );
