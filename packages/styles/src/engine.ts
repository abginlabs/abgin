// The motion engine of the styles (@abgin/styles/engine), optional. One engine serves every style: a style ships no
// script, it only gives values in its CSS, and the engine reads them where each piece is. With Standard's values (all 0)
// it does nothing. It adds what CSS can't do alone:
// - the one light of the page moves with the mouse or the tilt, when a page asks for it (`follow`, shared/light.ts);
// - a knob you drag stretches along the drag with its speed and springs back round (--ab-drag-stretch, as far as
//   --ab-drag-reach, shared/stretch.ts);
// - a count in a badge bounces (--ab-count-bounce) or jiggles (--ab-count-jiggle) when its number changes
//   (shared/counts.ts);
// - a piece tapped quickly, or pressed from the keyboard, wobbles when it is let go, and a switch's bead squishes as it
//   lands (--ab-press-wobble): a quick tap ends before the CSS squash shows.
// Reduced motion stops all of it. Nothing runs while nothing moves.

import { motionScale } from "@abgin/core/motion";
import { watchCounts } from "./shared/counts.ts";
import { once, playOnce, prefixOf, withPrefix } from "./shared/dom.ts";
import { profileOf, startLight, type Engine, type EngineOptions } from "./shared/engine.ts";
import { watchDrags } from "./shared/stretch.ts";

export { profileOf, type Engine, type EngineOptions };

/** A number the style gives where `element` is, or 0. */
const value = (element: Element, name: string): number =>
  Number.parseFloat(getComputedStyle(element).getPropertyValue(name)) || 0;

/** A count that changed moves, as the style says: a bounce, a jiggle, or nothing. */
function count(badge: HTMLElement): void {
  const scale = motionScale(badge);
  if (!(scale > 0)) return;
  const style = getComputedStyle(badge);
  const jiggle = Number.parseFloat(style.getPropertyValue("--ab-count-jiggle")) || 0;
  const bounce = Number.parseFloat(style.getPropertyValue("--ab-count-bounce")) || 0;
  if (jiggle > 0) {
    // It swells, rocks from side to side and settles.
    const k = jiggle * scale;
    playOnce(
      badge,
      "ab-count",
      {
        scale: ["1", `${1 + 0.32 * k}`, `${1 - 0.1 * k}`, `${1 + 0.05 * k}`, "1"],
        rotate: ["0deg", `${-7 * k}deg`, `${5 * k}deg`, `${-2 * k}deg`, "0deg"],
        offset: [0, 0.25, 0.5, 0.75, 1],
      },
      { duration: 600 * scale, easing: "ease-in-out" },
    );
  } else if (bounce > 0) {
    // It grows past its size and settles, on about the bouncy spring's time.
    const k = bounce * scale;
    const seconds = Number.parseFloat(style.getPropertyValue("--ab-spring-bouncy-duration")) || 0.6;
    playOnce(
      badge,
      "ab-count",
      { scale: ["1", `${1 + 0.3 * k}`, `${1 - 0.06 * k}`, "1"], offset: [0, 0.3, 0.65, 1] },
      { duration: seconds * 1000 * scale, easing: "ease-out" },
    );
  }
}

/** The pieces that wobble when they are let go. */
const PIECES =
  ".btn:not(.btn-ghost, .btn-link), .fab, .chip:is(button, a, label), .tile:is(a, button, label), .checkbox, .radio, .tab, .stepper-button, .pagination :is(a, button)";
/** A press shorter than this ends before the squash of the stylesheet shows: the engine wobbles the piece itself. */
const QUICK = 220;

/** A wobble: squashed, then taller than it is, then a little squashed again, then still, on about half a second. */
function wobble(piece: HTMLElement): void {
  const scale = motionScale(piece);
  const style = getComputedStyle(piece);
  const squish = Number.parseFloat(style.getPropertyValue("--ab-press-squish")) || 0;
  const give = Number.parseFloat(style.getPropertyValue("--ab-press-give")) || 1;
  const k = value(piece, "--ab-press-wobble") * squish * give * scale;
  if (!(k > 0)) return;
  const s = (x: number, y: number): string => `${(1 + x * k).toFixed(4)} ${(1 + y * k).toFixed(4)}`;
  playOnce(
    piece,
    "ab-wobble",
    {
      scale: ["1 1", s(0.1, -0.15), s(-0.06, 0.08), s(0.03, -0.035), s(-0.01, 0.012), "1 1"],
      offset: [0, 0.18, 0.42, 0.64, 0.84, 1],
    },
    { duration: 560 * scale, easing: "ease-in-out" },
  );
}

/** A switch's bead lands at the other end: stretched along its way, it squishes against the end and settles. */
function land(toggle: HTMLElement): void {
  const scale = motionScale(toggle);
  const k = value(toggle, "--ab-press-wobble") * value(toggle, "--ab-drag-stretch") * scale;
  if (!(k > 0)) return;
  const s = (x: number, y: number): string => `${(1 + x * k).toFixed(4)} ${(1 + y * k).toFixed(4)}`;
  toggle.animate(
    {
      scale: ["1 1", s(0.28, -0.14), s(-0.14, 0.12), s(0.05, -0.04), "1 1"],
      offset: [0, 0.3, 0.55, 0.78, 1],
    },
    { duration: 600 * scale, easing: "ease-in-out", pseudoElement: "::before" },
  );
}

/** Quick taps and presses from the keyboard wobble; a switch that changes lands. */
function watchPresses(doc: Document): void {
  const prefix = prefixOf(doc);
  const pieces = withPrefix(PIECES, prefix);
  const toggles = withPrefix(".toggle", prefix);
  const wobbles = (element: Element): boolean => value(element, "--ab-press-wobble") > 0;
  const downs = new WeakMap<Element, number>();
  doc.addEventListener(
    "pointerdown",
    (event) => {
      const piece = event.target instanceof Element ? event.target.closest(pieces) : null;
      if (piece && wobbles(piece)) downs.set(piece, event.timeStamp);
    },
    true,
  );
  doc.addEventListener(
    "pointerup",
    (event) => {
      const piece = event.target instanceof Element ? event.target.closest<HTMLElement>(pieces) : null;
      const down = piece ? downs.get(piece) : undefined;
      if (!piece || down === undefined) return;
      downs.delete(piece);
      if (event.timeStamp - down < QUICK && !piece.matches(":disabled, [aria-disabled='true']")) wobble(piece);
    },
    true,
  );
  // A click with no pointer behind it (detail 0) came from the keyboard.
  doc.addEventListener(
    "click",
    (event) => {
      if (event.detail !== 0) return;
      const piece = event.target instanceof Element ? event.target.closest<HTMLElement>(pieces) : null;
      if (piece && wobbles(piece)) wobble(piece);
    },
    true,
  );
  doc.addEventListener(
    "change",
    (event) => {
      const toggle = event.target;
      if (toggle instanceof HTMLInputElement && toggle.matches(toggles) && wobbles(toggle)) land(toggle);
    },
    true,
  );
}

/** Watches a document's knobs, pieces and badges, wherever a style asks for their motion. Watching twice changes
    nothing. A document that has no root yet, such as a frame's while it loads, is watched once it has one. */
export function watch(doc: Document): void {
  if (!(doc.documentElement as HTMLElement | null)) {
    doc.addEventListener(
      "readystatechange",
      () => {
        watch(doc);
      },
      { once: true },
    );
    return;
  }
  once(doc, "engine", () => {
    watchCounts(doc, count);
    watchPresses(doc);
    watchDrags(doc);
  });
}

/** Starts the motion of the styles for the page of `region` (an element with `data-style`, or the page itself). */
export function start(region: HTMLElement = document.documentElement, options: EngineOptions = {}): Engine {
  watch(region.ownerDocument);
  return startLight(region, options);
}
