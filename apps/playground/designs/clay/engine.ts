// The engine of Clay: the script a page loads with the pack (the manifest's `engine`). It starts the light the motion
// profile asks for (shared/engine.ts) and adds Clay's own stretch: a knob you drag stretches along the drag with its
// speed, and springs back round when it slows or you let go. The knobs are the toggle's bead, the range's thumb, the
// segmented control's thumb and the sheet's grabber; the stylesheet reads the stretch from --cl-stretch-x and
// --cl-stretch-y. How much is the profile's --ab-drag-stretch; reduced motion keeps every knob round. Nothing runs
// while nothing is dragged. A count in a badge bounces when its number changes. Development only, until the pack
// ships.

import { animate, createSpring, motionScale, readSpring, velocityOf, type PointerSample } from "@abgin/core/motion";
import { startLight, type Engine, type EngineOptions } from "../shared/engine.ts";

export { profileOf, type Engine, type EngineOptions } from "../shared/engine.ts";

/** The knobs that stretch, and the way each one moves. */
const KNOBS = ".toggle, .range, .segmented, .sheet-grabber";
const along = (knob: Element): "x" | "y" => (knob.matches(".sheet-grabber") ? "y" : "x");
/** A drag this fast (px per second) stretches a knob by its full amount at --ab-drag-stretch 1. */
const FULL_SPEED = 1200;
/** The most a knob stretches at --ab-drag-stretch 1: two fifths longer. */
const MOST = 0.4;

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
      knob.style.removeProperty("--cl-stretch-x");
      knob.style.removeProperty("--cl-stretch-y");
      return;
    }
    // Longer along the drag, thinner across it, so it seems to keep its clay.
    const long = (1 + s).toFixed(4);
    const thin = (1 - s * 0.5).toFixed(4);
    knob.style.setProperty("--cl-stretch-x", axis === "x" ? long : thin);
    knob.style.setProperty("--cl-stretch-y", axis === "x" ? thin : long);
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

/** Badges whose count bounces when it changes. */
const COUNTS = ".badge, .tabbar-badge, .indicator-item";

/** A count that changed bounces: it grows past its size and settles, on about the bouncy spring's time. */
function bounce(badge: HTMLElement): void {
  const scale = motionScale(badge);
  if (!(scale > 0)) return;
  const seconds = Number.parseFloat(getComputedStyle(badge).getPropertyValue("--ab-spring-bouncy-duration")) || 0.6;
  for (const running of badge.getAnimations()) if (running.id === "cl-count") running.cancel();
  const animation = badge.animate(
    { scale: ["1", `${1 + 0.3 * scale}`, `${1 - 0.06 * scale}`, "1"], offset: [0, 0.3, 0.65, 1] },
    { duration: seconds * 1000 * scale, easing: "ease-out" },
  );
  animation.id = "cl-count";
}

/** Watches a document for counts that change in Clay's badges. Only a change inside a badge counts: a badge that
    arrives with a page doesn't bounce. */
function watchCounts(doc: Document): void {
  const observer = new MutationObserver((records) => {
    const changed = new Set<HTMLElement>();
    for (const record of records) {
      const at = record.target instanceof Element ? record.target : record.target.parentElement;
      const badge = at?.closest<HTMLElement>(COUNTS);
      if (badge?.closest("[data-design]")?.getAttribute("data-design") === "clay") changed.add(badge);
    }
    for (const badge of changed) bounce(badge);
  });
  observer.observe(doc.documentElement, { subtree: true, childList: true, characterData: true });
}

const watched = new WeakSet<Document>();

/** Watches the drags of a document's knobs, wherever Clay is in force in it. Watching twice changes nothing. */
export function watch(doc: Document): void {
  if (watched.has(doc)) return;
  watched.add(doc);
  watchCounts(doc);
  doc.addEventListener(
    "pointerdown",
    (event) => {
      const knob = event.target instanceof Element ? event.target.closest<HTMLElement>(KNOBS) : null;
      // Only where Clay is the style in force: a region of another style inside Clay keeps its knobs.
      if (knob?.closest("[data-design]")?.getAttribute("data-design") === "clay") follow(knob, event.pointerId);
    },
    true,
  );
}

/** Starts the pack's motion for `region` (an element with `data-design="clay"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  watch(region.ownerDocument);
  return startLight(region, options);
}
