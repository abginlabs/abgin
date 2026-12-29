// What the windows (./window.ts) and the layouts at their maximize button (./snap-layouts.ts) both need to know about a
// window: its name, its icon, and the box a zone takes in an area. Not an entry of its own.

import { classOf } from "./area.ts";
import type { Box, Zone, ZoneLines } from "./geometry.ts";
import { wordsOf } from "./words.ts";

export const titleOf = (win: HTMLElement): string =>
  win.querySelector(`.${classOf(win, "window-bar-title")}`)?.textContent.trim() ??
  win.getAttribute("aria-label") ??
  wordsOf(win, { window: "Window" }).window;

/** The icon in a window's title, which stands for it in the dock too. */
export const iconOf = (win: HTMLElement): Element | null =>
  win.querySelector(`.${classOf(win, "window-bar-title")} > :is(svg, img, [aria-hidden="true"])`);

/** For each area with windows, the box of a zone in its room, above the dock. */
export const zoneRooms: WeakMap<HTMLElement, (zone: Zone | ZoneLines) => Box | null> = new WeakMap();

/** What ./snap-layouts.ts adds to the bar of each window an area gets. */
export const barDressers: WeakMap<HTMLElement, (win: HTMLElement) => void> = new WeakMap();
