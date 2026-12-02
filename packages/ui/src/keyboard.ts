// Keyboard navigation (COMPONENT_STANDARD.md section 8): which way a key moves inside a composite widget. The arrow that
// points toward the inline end moves to the next item, so ArrowLeft is "next" in RTL. Vertical arrows never reverse.

import type { Direction } from "./direction.ts";

export type Orientation = "horizontal" | "vertical" | "both";
export type NavigationIntent = "next" | "previous" | "first" | "last";

/** The part of a `KeyboardEvent` the decision needs. */
export interface NavigationKey {
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly metaKey?: boolean;
  readonly shiftKey?: boolean;
  readonly isComposing?: boolean;
  readonly defaultPrevented?: boolean;
}

export interface NavigationOptions {
  /** The axis of the widget; `both` for grids of one dimension (default `horizontal`). */
  readonly orientation?: Orientation;
  /** Direction of the widget (default `ltr`); read it per event with `directionOf()`, so it can change at any time. */
  readonly direction?: Direction;
}

/**
 * What a key means for navigation, or `null`: not a navigation key, a key with a modifier (those belong to the browser,
 * the platform, or assistive technology), a key handled already, or one that composes text (IME).
 */
export function navigationIntent(event: NavigationKey, options: NavigationOptions = {}): NavigationIntent | null {
  if (event.defaultPrevented || event.isComposing) return null;
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return null;
  const { orientation = "horizontal", direction = "ltr" } = options;
  switch (event.key) {
    case "Home":
      return "first";
    case "End":
      return "last";
    case "ArrowDown":
      return orientation === "horizontal" ? null : "next";
    case "ArrowUp":
      return orientation === "horizontal" ? null : "previous";
    case "ArrowRight":
      return orientation === "vertical" ? null : direction === "rtl" ? "previous" : "next";
    case "ArrowLeft":
      return orientation === "vertical" ? null : direction === "rtl" ? "next" : "previous";
    default:
      return null;
  }
}

/** Index of the item an intent leads to, `-1` without items. `wrap`: past the end continues at the other end. */
export function navigationIndex(intent: NavigationIntent, current: number, count: number, wrap = true): number {
  if (count <= 0) return -1;
  if (intent === "first") return 0;
  if (intent === "last") return count - 1;
  const step = intent === "next" ? 1 : -1;
  // Nothing is current yet: enter at the near end.
  if (current < 0 || current >= count) return intent === "next" ? 0 : count - 1;
  const next = current + step;
  if (next >= 0 && next < count) return next;
  return wrap ? (next + count) % count : current;
}

const TEXT_INPUT =
  'input:not([type="button"], [type="submit"], [type="reset"], [type="image"], [type="checkbox"], [type="color"], [type="file"])';

/** Whether an element uses arrow keys, Home, or End itself: text fields, selects, radio groups, sliders, and editors. */
export function usesArrowKeys(element: Element): boolean {
  return element.matches(
    `${TEXT_INPUT}, textarea, select, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), ` +
      '[role="textbox"], [role="searchbox"], [role="spinbutton"], [role="slider"], [role="combobox"]',
  );
}
