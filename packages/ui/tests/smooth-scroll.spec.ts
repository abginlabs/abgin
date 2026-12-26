import { describe, expect, it } from "vitest";
import { createScrollMotion, SCROLL_STOPS, type ScrollStop } from "../src/smooth-scroll.ts";

/** The way of one step of the wheel, a place for each frame, and the seconds it took. */
function way(stop: ScrollStop, distance = 100): { places: number[]; seconds: number } {
  const motion = createScrollMotion(SCROLL_STOPS[stop]);
  motion.aim(distance);
  const places: number[] = [];
  while (motion.moving && places.length < 600) {
    motion.step(1 / 60);
    places.push(motion.at);
  }
  return { places, seconds: places.length / 60 };
}

describe("the five stops of a smooth scroll", () => {
  for (const stop of Object.keys(SCROLL_STOPS) as ScrollStop[])
    it(`${stop}: rests exactly where it was sent, in about its length`, () => {
      const { places, seconds } = way(stop);
      expect(places.at(-1)).toBe(100);
      expect(seconds / SCROLL_STOPS[stop].length).toBeGreaterThan(0.8);
      expect(seconds / SCROLL_STOPS[stop].length).toBeLessThan(1.3);
      // Only the spring goes past its place.
      expect(Math.max(...places) > 101).toBe(stop === "spring");
    });

  it("adds a second step to the first without a jerk back", () => {
    const motion = createScrollMotion(SCROLL_STOPS.glide);
    motion.aim(100);
    for (let i = 0; i < 6; i++) motion.step(1 / 60);
    const before = motion.at;
    motion.aim(200);
    motion.step(1 / 60);
    expect(motion.at).toBeGreaterThan(before);
    for (let i = 0; i < 120; i++) motion.step(1 / 60);
    expect(motion.at).toBe(200);
  });
});
