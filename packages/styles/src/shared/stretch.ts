// A knob you drag: the toggle's bead, the range's thumb, the segmented control's
// thumb and the sheet's grabber stretch along the drag with its speed, and spring back round when it slows or you let
// go. The engine writes the stretch to --pack-stretch-x and --pack-stretch-y on the knob; the pack's stylesheet scales
// the knob by them. How much is the profile's --ab-drag-stretch, as far as --ab-drag-reach; with Standard's 0 nothing
// stretches. Reduced motion keeps every knob round. Nothing runs while nothing is dragged.

import { animate, createSpring, motionScale, readSpring, velocityOf, type PointerSample } from "@abgin/core/motion";
import { prefixOf, withPrefix } from "./dom.ts";

/** The knobs that stretch, and the way each one moves. */
const KNOBS = ".toggle, .range, .segmented, .sheet-grabber";
const along = (knob: Element, prefix: string): "x" | "y" =>
  knob.matches(withPrefix(".sheet-grabber, .range-vertical", prefix)) ? "y" : "x";
/** A drag this fast (px per second) stretches a knob by its full amount at --ab-drag-stretch 1. */
const FULL_SPEED = 1200;

/** Stretches `knob` while the pointer `id` drags it. */
function follow(knob: HTMLElement, id: number, prefix: string): void {
  const doc = knob.ownerDocument;
  const style = getComputedStyle(knob);
  const amount = Number.parseFloat(style.getPropertyValue("--ab-drag-stretch")) || 0;
  /** The most it stretches at --ab-drag-stretch 1, as a share of its length: 0.4 is two fifths longer. */
  const most = Number.parseFloat(style.getPropertyValue("--ab-drag-reach")) || 0;
  const scale = motionScale(knob);
  if (!(amount > 0) || !(scale > 0)) return;
  const axis = along(knob, prefix);
  const samples: PointerSample[] = [];
  const stretch = createSpring({ parameters: readSpring(knob, "snappy") });
  let held = true;

  const write = (): void => {
    const s = stretch.value;
    if (Math.abs(s) < 0.001 && stretch.settled) {
      knob.style.removeProperty("--pack-stretch-x");
      knob.style.removeProperty("--pack-stretch-y");
      return;
    }
    // Longer along the drag, thinner across it, so it seems to keep its stuff.
    const long = (1 + s).toFixed(4);
    const thin = (1 - s * 0.5).toFixed(4);
    knob.style.setProperty("--pack-stretch-x", axis === "x" ? long : thin);
    knob.style.setProperty("--pack-stretch-y", axis === "x" ? thin : long);
  };
  /** How far the drag stretches the knob now, from the speed of the pointer at `now`. */
  const aim = (now: number): void => {
    const [vx, vy] = velocityOf(samples, now);
    const speed = Math.abs(axis === "x" ? vx : vy);
    stretch.to(Math.min(1, speed / FULL_SPEED) * most * amount * scale);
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

/** Watches the drags of a document's knobs: each stretches as the style where it is says. */
export function watchDrags(doc: Document): void {
  const prefix = prefixOf(doc);
  const knobs = withPrefix(KNOBS, prefix);
  doc.addEventListener(
    "pointerdown",
    (event) => {
      const knob = event.target instanceof Element ? event.target.closest<HTMLElement>(knobs) : null;
      if (knob) follow(knob, event.pointerId, prefix);
    },
    true,
  );
}
