// The engine of Jelly: the script a page loads with the pack (the manifest's `engine`). It starts the light the motion
// profile asks for (shared/engine.ts), so the shine and the glint follow it, and adds what CSS can't do alone:
// - a knob you drag (the toggle's bead, the range's thumb, the segmented control's thumb, the sheet's grabber) stretches
//   along the drag with its speed and springs back round when it slows or you let go (the stylesheet reads
//   --jl-stretch-x and --jl-stretch-y);
// - a piece tapped quickly, or pressed from the keyboard, still wobbles: a quick tap ends before the CSS squash shows;
// - a toggle's bead squishes when it lands at the other end;
// - a count in a badge jiggles when its number changes.
// How much is the profile's: --ab-drag-stretch and --ab-press-squish. Reduced motion stops all of it. Nothing runs
// while nothing moves. Development only, until the pack ships.

import { animate, createSpring, motionScale, readSpring, velocityOf, type PointerSample } from "@abgin/core/motion";
import { startLight, type Engine, type EngineOptions } from "../shared/engine.ts";

export { profileOf, type Engine, type EngineOptions } from "../shared/engine.ts";

/** The knobs that stretch, and the way each one moves. */
const KNOBS = ".toggle, .range, .segmented, .sheet-grabber";
const along = (knob: Element): "x" | "y" => (knob.matches(".sheet-grabber") ? "y" : "x");
/** A drag this fast (px per second) stretches a knob by its full amount at --ab-drag-stretch 1. */
const FULL_SPEED = 1200;
/** The most a knob stretches at --ab-drag-stretch 1: half again as long. */
const MOST = 0.5;

/** Stretches `knob` while the pointer `id` drags it. */
function follow(knob: HTMLElement, id: number): void {
  const doc = knob.ownerDocument;
  const amount = Number.parseFloat(getComputedStyle(knob).getPropertyValue("--ab-drag-stretch")) || 0;
  const scale = motionScale(knob);
  if (!(amount > 0) || !(scale > 0)) return;
  const axis = along(knob);
  const samples: PointerSample[] = [];
  const stretch = createSpring({ parameters: readSpring(knob, "snappy") });
  let held = true;

  const write = (): void => {
    const s = stretch.value;
    if (Math.abs(s) < 0.001 && stretch.settled) {
      knob.style.removeProperty("--jl-stretch-x");
      knob.style.removeProperty("--jl-stretch-y");
      return;
    }
    // Longer along the drag, thinner across it, so it seems to keep its jelly.
    const long = (1 + s).toFixed(4);
    const thin = (1 - s * 0.5).toFixed(4);
    knob.style.setProperty("--jl-stretch-x", axis === "x" ? long : thin);
    knob.style.setProperty("--jl-stretch-y", axis === "x" ? thin : long);
  };
  /** How far the drag stretches the knob now, from the speed of the pointer at `now`. */
  const aim = (now: number): void => {
    const [vx, vy] = velocityOf(samples, now);
    const speed = Math.abs(axis === "x" ? vx : vy);
    stretch.to(Math.min(1, speed / FULL_SPEED) * MOST * amount * scale);
  };
  const step = (dt: number): boolean => {
    // A pointer that stops moving lets the knob come back round while it is still held.
    if (held) aim(performance.now());
    stretch.step(dt);
    write();
    return held || !stretch.settled;
  };
  const move = (event: PointerEvent): void => {
    if (event.pointerId !== id) return;
    samples.push({ t: event.timeStamp, x: event.clientX, y: event.clientY });
    if (samples.length > 12) samples.shift();
    aim(event.timeStamp);
    animate(step);
  };
  const end = (event: PointerEvent): void => {
    if (event.pointerId !== id) return;
    held = false;
    // Let go: it springs back round, past round a little, on the bouncy spring.
    stretch.to(0, { parameters: readSpring(knob, "bouncy") });
    animate(step);
    doc.removeEventListener("pointermove", move, true);
    doc.removeEventListener("pointerup", end, true);
    doc.removeEventListener("pointercancel", end, true);
  };
  doc.addEventListener("pointermove", move, true);
  doc.addEventListener("pointerup", end, true);
  doc.addEventListener("pointercancel", end, true);
}

/** Badges whose count jiggles when it changes. */
const COUNTS = ".badge, .tabbar-badge, .indicator-item";

/** Whether Jelly is the style in force where `element` is: a region of another style inside Jelly keeps its own. */
const inJelly = (element: Element): boolean =>
  element.closest("[data-design]")?.getAttribute("data-design") === "jelly";

/** A count that changed jiggles: it swells, rocks from side to side and settles. */
function jiggle(badge: HTMLElement): void {
  const scale = motionScale(badge);
  if (!(scale > 0)) return;
  for (const running of badge.getAnimations()) if (running.id === "jl-count") running.cancel();
  const animation = badge.animate(
    {
      scale: ["1", `${1 + 0.32 * scale}`, `${1 - 0.1 * scale}`, `${1 + 0.05 * scale}`, "1"],
      rotate: ["0deg", `${-7 * scale}deg`, `${5 * scale}deg`, `${-2 * scale}deg`, "0deg"],
      offset: [0, 0.25, 0.5, 0.75, 1],
    },
    { duration: 600 * scale, easing: "ease-in-out" },
  );
  animation.id = "jl-count";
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
  for (const running of piece.getAnimations()) if (running.id === "jl-wobble") running.cancel();
  const s = (x: number, y: number): string => `${(1 + x * k).toFixed(4)} ${(1 + y * k).toFixed(4)}`;
  const animation = piece.animate(
    {
      scale: ["1 1", s(0.1, -0.15), s(-0.06, 0.08), s(0.03, -0.035), s(-0.01, 0.012), "1 1"],
      offset: [0, 0.18, 0.42, 0.64, 0.84, 1],
    },
    { duration: 560 * scale, easing: "ease-in-out" },
  );
  animation.id = "jl-wobble";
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

/** Watches a document for counts that change in Jelly's badges. Only a change inside a badge counts: a badge that
    arrives with a page doesn't bounce. */
function watchCounts(doc: Document): void {
  const observer = new MutationObserver((records) => {
    const changed = new Set<HTMLElement>();
    for (const record of records) {
      const at = record.target instanceof Element ? record.target : record.target.parentElement;
      const badge = at?.closest<HTMLElement>(COUNTS);
      if (badge && inJelly(badge)) changed.add(badge);
    }
    for (const badge of changed) jiggle(badge);
  });
  observer.observe(doc.documentElement, { subtree: true, childList: true, characterData: true });
}

const watched = new WeakSet<Document>();

/** Watches a document's knobs, pieces and badges, wherever Jelly is in force in it. Watching twice changes nothing. */
export function watch(doc: Document): void {
  if (watched.has(doc)) return;
  watched.add(doc);
  watchCounts(doc);
  watchPresses(doc);
  doc.addEventListener(
    "pointerdown",
    (event) => {
      const knob = event.target instanceof Element ? event.target.closest<HTMLElement>(KNOBS) : null;
      if (knob && inJelly(knob)) follow(knob, event.pointerId);
    },
    true,
  );
}

/** Starts the pack's motion for `region` (an element with `data-design="jelly"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  watch(region.ownerDocument);
  return startLight(region, options);
}
