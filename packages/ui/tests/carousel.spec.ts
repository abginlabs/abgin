// The pages of a carousel: where the previous and next buttons glide the track, without a browser.
import { describe, expect, it } from "vitest";
import { pageTo, type Track } from "../src/carousel.ts";

/** A track of `count` items, each `size` wide and `gap` apart, in a view `width` wide. */
function track(count: number, size: number, gap: number, width: number, center = false): Track {
  const starts = Array.from({ length: count }, (_, i) => i * (size + gap));
  const ends = starts.map((start) => start + size);
  return { starts, ends, width, max: Math.max(0, (ends.at(-1) ?? 0) - width), center };
}

describe("pageTo", () => {
  it("goes one item at a time when each item fills the track", () => {
    const pages = track(4, 300, 16, 300);
    expect(pageTo(pages, 0, 1)).toBe(316);
    expect(pageTo(pages, 316, 1)).toBe(632);
    expect(pageTo(pages, 632, -1)).toBe(316);
    expect(pageTo(pages, 0, -1)).toBe(0);
    expect(pageTo(pages, pages.max, 1)).toBe(pages.max);
  });

  it("brings the item that peeks in to the start, and goes back as many items as fit", () => {
    // Three and a half items show: 0, 1 and 2 whole, 3 in part.
    const shelf = track(8, 100, 10, 350);
    expect(pageTo(shelf, 0, 1)).toBe(330);
    // From 330, back to 0: items 0, 1 and 2 fit before item 3.
    expect(pageTo(shelf, 330, -1)).toBe(0);
    // Near the end, next stops at the last offset.
    expect(pageTo(shelf, 660, 1)).toBe(shelf.max);
    // Halfway through an item, previous brings that item in whole.
    expect(pageTo(shelf, 380, -1)).toBe(110);
  });

  it("moves an item that is wider than the track a whole track at a time", () => {
    const wide = track(2, 900, 0, 300);
    expect(pageTo(wide, 0, 1)).toBe(300);
    expect(pageTo(wide, 300, 1)).toBe(600);
  });

  it("goes one item at a time when the items stop in the middle", () => {
    const centered = track(4, 240, 16, 300, true);
    // The middle of item 1 is at 376, so it lines up at 376 - 150.
    expect(pageTo(centered, 0, 1)).toBe(226);
    expect(pageTo(centered, 226, 1)).toBe(482);
    expect(pageTo(centered, 482, -1)).toBe(226);
    expect(pageTo(centered, 0, -1)).toBe(0);
  });

  it("stays put with no items", () => {
    expect(pageTo(track(0, 100, 0, 300), 0, 1)).toBe(0);
  });
});
