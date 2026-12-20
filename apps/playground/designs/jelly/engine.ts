// The engine of Jelly: the script a page loads with the pack (the manifest's `engine`). It starts the light the motion
// profile asks for (shared/engine.ts), so the shine and the glint follow it, and adds what CSS can't do alone:
// - a knob you drag (the toggle's bead, the range's thumb, the segmented control's thumb, the sheet's grabber) stretches
//   along the drag with its speed and springs back round when it slows or you let go (shared/stretch.ts);
// - a piece tapped quickly, or pressed from the keyboard, still wobbles: a quick tap ends before the CSS squash shows;
// - a toggle's bead squishes when it lands at the other end;
// - a count in a badge jiggles when its number changes (shared/counts.ts).
// How much is the profile's: --ab-drag-stretch and --ab-press-squish. Reduced motion stops all of it. Nothing runs
// while nothing moves. Development only, until the pack ships.

import { motionScale } from "@abgin/core/motion";
import { watchCounts } from "../../../../packages/styles/src/shared/counts.ts";
import { inStyle, once, playOnce } from "../../../../packages/styles/src/shared/dom.ts";
import { startLight, type Engine, type EngineOptions } from "../../../../packages/styles/src/shared/engine.ts";
import { watchDrags } from "../../../../packages/styles/src/shared/stretch.ts";

export { profileOf, type Engine, type EngineOptions } from "../../../../packages/styles/src/shared/engine.ts";

/** Whether Jelly is the style in force where `element` is. */
const inJelly = (element: Element): boolean => inStyle(element, "jelly");

/** A count that changed jiggles: it swells, rocks from side to side and settles. */
function jiggle(badge: HTMLElement): void {
  const scale = motionScale(badge);
  if (!(scale > 0)) return;
  playOnce(
    badge,
    "jl-count",
    {
      scale: ["1", `${1 + 0.32 * scale}`, `${1 - 0.1 * scale}`, `${1 + 0.05 * scale}`, "1"],
      rotate: ["0deg", `${-7 * scale}deg`, `${5 * scale}deg`, `${-2 * scale}deg`, "0deg"],
      offset: [0, 0.25, 0.5, 0.75, 1],
    },
    { duration: 600 * scale, easing: "ease-in-out" },
  );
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
  const give = Number.parseFloat(style.getPropertyValue("--jl-give")) || 1;
  const k = squish * give * scale;
  if (!(k > 0)) return;
  const s = (x: number, y: number): string => `${(1 + x * k).toFixed(4)} ${(1 + y * k).toFixed(4)}`;
  playOnce(
    piece,
    "jl-wobble",
    {
      scale: ["1 1", s(0.1, -0.15), s(-0.06, 0.08), s(0.03, -0.035), s(-0.01, 0.012), "1 1"],
      offset: [0, 0.18, 0.42, 0.64, 0.84, 1],
    },
    { duration: 560 * scale, easing: "ease-in-out" },
  );
}

/** A toggle's bead lands at the other end: stretched along its way, it squishes against the end and settles. */
function land(toggle: HTMLElement): void {
  const scale = motionScale(toggle);
  const stretch = Number.parseFloat(getComputedStyle(toggle).getPropertyValue("--ab-drag-stretch")) || 0;
  const k = stretch * scale;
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

/** Quick taps and presses from the keyboard wobble; a toggle that changes lands. */
function watchPresses(doc: Document): void {
  const downs = new WeakMap<Element, number>();
  doc.addEventListener(
    "pointerdown",
    (event) => {
      const piece = event.target instanceof Element ? event.target.closest(PIECES) : null;
      if (piece && inJelly(piece)) downs.set(piece, event.timeStamp);
    },
    true,
  );
  doc.addEventListener(
    "pointerup",
    (event) => {
      const piece = event.target instanceof Element ? event.target.closest<HTMLElement>(PIECES) : null;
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
      const piece = event.target instanceof Element ? event.target.closest<HTMLElement>(PIECES) : null;
      if (piece && inJelly(piece)) wobble(piece);
    },
    true,
  );
  doc.addEventListener(
    "change",
    (event) => {
      const toggle = event.target;
      if (toggle instanceof HTMLInputElement && toggle.matches(".toggle") && inJelly(toggle)) land(toggle);
    },
    true,
  );
}

/** Watches a document's knobs, pieces and badges, wherever Jelly is in force in it. Watching twice changes nothing. */
export function watch(doc: Document): void {
  once(doc, "jelly", () => {
    watchCounts(doc, "jelly", jiggle);
    watchPresses(doc);
    // Jelly stretches half again as long at most.
    watchDrags(doc, "jelly", { most: 0.5 });
  });
}

/** Starts the pack's motion for `region` (an element with `data-design="jelly"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  watch(region.ownerDocument);
  return startLight(region, options);
}
