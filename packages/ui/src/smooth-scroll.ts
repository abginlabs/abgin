// Smooth scroll: `data-smooth-scroll` on <html>, or on a box that scrolls up and down. The steps of a mouse wheel become
// one movement, and it comes to rest in one of five ways, or on the style's own spring when the attribute is empty. The
// page's own scroll does the moving, so sticky parts, the scrollbar, find in page and the keyboard stay as they are. A
// finger and a touchpad are smooth already and are left to the browser: a movement that starts with less than
// `data-scroll-threshold` is one of theirs. A link to a part of the page takes the same motion. With reduced motion
// nothing of this happens, and the browser scrolls as ever.
//
//   <html data-smooth-scroll="float" data-scroll-speed="1.2" data-scroll-length="1.5" data-scroll-threshold="30">

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { advance, animate, motionScale, readSpring, springFromResponse } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** How a movement comes to rest. */
export type ScrollStop = "glide" | "brake" | "float" | "spring" | "magnet";

/** A stop as numbers: the seconds from one step of the wheel until it rests, and the damping of its spring. */
export interface ScrollStopShape {
  readonly length: number;
  /** 1 lands softly, less goes past and comes back, more floats. 0 is the brake: no spring, an even speed and a firm stop. */
  readonly damping: number;
}

export const SCROLL_STOPS: Readonly<Record<ScrollStop, ScrollStopShape>> = {
  glide: { length: 0.9, damping: 1 },
  brake: { length: 0.55, damping: 0 },
  float: { length: 2, damping: 1.5 },
  spring: { length: 1.15, damping: 0.6 },
  magnet: { length: 0.9, damping: 1 },
};

/** The share of the first speed a step has at once: the page answers the hand in the first frame. */
const KICK = 0.5;
/** The brake: the share of its time it slows down in, and how fast it reaches its speed, in seconds. */
const BRAKE_AT = 0.4;
const BRAKE_START = 0.04;
/** Nearer than this, in px, and slower than this, in px per second, it rests. */
const REST = 0.4;
const REST_SPEED = 10;
/** A pause of this long, in ms, ends a movement of the hand. */
const PAUSE = 180;
/** A line of the wheel in px, where the browser counts in lines. */
const LINE = 100 / 3;
/** The smallest first step that is a mouse wheel, in px. */
const THRESHOLD = 30;
/** How near a resting place must be for the magnet, as a share of the height one sees. */
const REACH = 0.4;

/** One motion toward a target, which may move on the way. Pure, so a curve can be drawn from it. */
export interface ScrollMotion {
  /** Where it is, and where it goes. */
  readonly at: number;
  readonly to: number;
  readonly moving: boolean;
  /** Aims at `to` from where it is; `length` stretches the time it takes. */
  aim(to: number, length?: number): void;
  /** Moves both by `by`: the page changed under the motion. */
  shift(by: number): void;
  /** Rests at `at`. */
  rest(at: number): void;
  /** Advances by `dt` seconds. */
  step(dt: number): void;
}

/** The time, in units of 1/ω, after which a spring of this damping is within 1% of its target. */
const restTime = (damping: number): number =>
  damping > 1 ? 4.8 / (damping - Math.sqrt(damping * damping - 1)) : damping === 1 ? 6 : 4.6 / damping;

export function createScrollMotion({ length: base, damping }: ScrollStopShape): ScrollMotion {
  let at = 0;
  let to = 0;
  let velocity = 0;
  let moving = false;
  let length = base;
  // The brake: its cruising speed and how hard it slows down.
  let cruise = 0;
  let force = 0;
  const speedOf = (): number => restTime(damping) / length;
  return {
    get at() {
      return at;
    },
    get to() {
      return to;
    },
    get moving() {
      return moving;
    },
    aim(next, stretch = 1) {
      const more = next - to;
      to = next;
      length = base * stretch;
      const way = Math.abs(to - at);
      if (damping) velocity += more * speedOf() * KICK;
      else {
        cruise = way / (length * (1 - BRAKE_AT / 2));
        force = cruise / (length * BRAKE_AT);
      }
      moving = way > 0;
    },
    shift(by) {
      at += by;
      to += by;
    },
    rest(place) {
      at = to = place;
      velocity = 0;
      moving = false;
    },
    step(dt) {
      if (!moving || !(dt > 0)) return;
      const way = to - at;
      if (damping) {
        const [x, v] = advance(-way, velocity, springFromResponse((2 * Math.PI) / speedOf(), damping), dt);
        at = to + x;
        velocity = v;
      } else {
        const wanted = Math.sign(way) * Math.min(cruise, Math.sqrt(2 * force * Math.abs(way)));
        const slower = Math.sign(velocity) === Math.sign(way) && Math.abs(velocity) > Math.abs(wanted);
        velocity = slower ? wanted : velocity + (wanted - velocity) * (1 - Math.exp(-dt / BRAKE_START));
        const go = velocity * dt;
        at = Math.sign(go) === Math.sign(way) && Math.abs(go) >= Math.abs(way) ? to : at + go;
      }
      if (Math.abs(to - at) < REST && Math.abs(velocity) < REST_SPEED * (damping ? 1 : 10)) this.rest(to);
    },
  };
}

const isStop = (value: string | null): value is ScrollStop => value !== null && Object.hasOwn(SCROLL_STOPS, value);

/** The style's own stop: its calm spring, the one its sheets and drawers move on. */
function ownStop(element: Element): ScrollStopShape {
  const { stiffness, damping } = readSpring(element, "smooth");
  const speed = Math.sqrt(stiffness);
  // Twice its response: in Standard that is the glide.
  return { length: (4 * Math.PI) / speed, damping: damping / (2 * speed) };
}

/** Whether something in the box under the pointer takes a step up or down itself: a list, a text field, a map. */
function takenInside(target: Element | null, box: Element, down: boolean, attribute: string): boolean {
  for (let el = target; el && el !== box; el = el.parentElement) {
    if (el.getAttribute(attribute) === "off") return true;
    const room = el.scrollHeight - el.clientHeight;
    if (room < 1) continue;
    const { overflowY, overscrollBehaviorY } = getComputedStyle(el);
    if (overflowY !== "auto" && overflowY !== "scroll" && el.localName !== "textarea") continue;
    if (overscrollBehaviorY !== "auto" || (down ? el.scrollTop < room - 1 : el.scrollTop > 0)) return true;
  }
  return false;
}

/** The mounted boxes, and how each brings a part of itself to its top; false when the browser should. */
const boxes = new WeakMap<Element, (to: Element) => boolean>();

/**
 * Moves to a part of the page, an element or its id, with the stop of the box it is in, and rests with it at the top.
 * Without a smooth scroll there, or with reduced motion, the browser goes there at once.
 */
export function smoothScrollTo(target: Element | string): void {
  const to = typeof target === "string" ? document.getElementById(target.replace(/^#/, "")) : target;
  for (let el = to?.parentElement; el; el = el.parentElement) if (to && boxes.get(el)?.(to)) return;
  to?.scrollIntoView();
}

/** Mount it on <html>, or on a box that scrolls, or let `@abgin/ui/auto` do it. The settings are read as they are. */
export const smoothScroll: Behavior = /* @__PURE__ */ defineBehavior({
  name: "smooth-scroll",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const attribute = `data-${prefix}smooth-scroll`;
    const page = element === doc.documentElement;
    const box = page ? ((doc.scrollingElement as HTMLElement | null) ?? element) : element;

    const setting = (of: string, fallback: number): number => {
      const value = Number.parseFloat(element.getAttribute(`data-${prefix}scroll-${of}`) ?? "");
      return Number.isFinite(value) && value >= 0 ? value : fallback;
    };
    const most = (): number => box.scrollHeight - box.clientHeight;
    const within = (top: number): number => Math.min(most(), Math.max(0, top));

    let motion = createScrollMotion(SCROLL_STOPS.glide);
    let magnet = false;
    let scale = 1;
    // The place this wrote last, as the browser rounds it: another one means that someone else scrolled.
    let written = 0;
    let running: (() => void) | null = null;
    // The movement of the hand: when its last step came, whether it is ours, and where it started.
    let last = Number.NEGATIVE_INFINITY;
    let ours = false;
    let from = 0;
    let down = true;
    let settled = true;

    // Each frame of the motion is a scroll of its own to the browser, and it says after each that the scroll ended. Whoever
    // waits for that hears it once, when the motion rests: from here, after the browser has spoken about the last frame.
    const target = page ? doc : box;
    const said = "scrollend";
    let ending = 0;
    scope.listen(
      doc.defaultView ?? doc,
      said,
      (event) => {
        if ((running ?? ending) && event.target === target) event.stopImmediatePropagation();
      },
      { capture: true },
    );
    const end = (): void => {
      if (!running) return;
      running();
      running = null;
      if ("onscrollend" in box)
        ending = requestAnimationFrame(() => {
          ending = requestAnimationFrame(() => {
            ending = 0;
            target.dispatchEvent(new Event(said, { bubbles: page }));
          });
        });
    };
    const halt = (): void => {
      end();
      motion.rest(box.scrollTop);
      settled = true;
    };
    const write = (top: number): void => {
      box.scrollTo({ top, behavior: "instant" });
      written = box.scrollTop;
    };
    /** Where the box is scrolled to when `el` is at its top, with the margin and the padding for a bar that lies there. */
    const topOf = (el: Element): number => {
      const start = page ? 0 : box.getBoundingClientRect().top + box.clientTop;
      const margin = Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      const room = getComputedStyle(box).scrollPaddingTop;
      const padding = (Number.parseFloat(room) || 0) * (room.endsWith("%") ? box.clientHeight / 100 : 1);
      return within(box.scrollTop + el.getBoundingClientRect().top - start - margin - padding);
    };
    /** The magnet: when the hand rests, the nearest resting place on the way, or one that was only just passed. */
    const settle = (): void => {
      settled = true;
      if (!magnet) return;
      const reach = box.clientHeight * REACH;
      let best = Number.POSITIVE_INFINITY;
      let place = motion.to;
      // The ones the box names by their id, and the ones that say so themselves.
      const rest = `data-${prefix}scroll-rest`;
      const named = (element.getAttribute(rest) ?? "").split(/\s+/).map((id) => doc.getElementById(id));
      for (const el of [...named, ...box.querySelectorAll(`[${rest}]`)]) {
        if (!el || !box.contains(el) || el === box) continue;
        const top = topOf(el);
        const ahead = down ? top - motion.to : motion.to - top;
        const passed = ahead < 0 && (down ? top > from + 1 : top < from - 1);
        const far = Math.abs(ahead);
        if ((ahead >= 0 || passed) && far <= reach && far < best) [best, place] = [far, top];
      }
      if (place !== motion.to) motion.aim(place);
    };
    const step = (dt: number): boolean => {
      const moved = box.scrollTop - written;
      if (Math.abs(moved) > box.clientHeight / 2) {
        halt();
        return false;
      }
      // Something above grew or shrank and the browser kept the page in place: the motion goes along.
      if (Math.abs(moved) > 1) motion.shift(moved);
      if (!settled && performance.now() - last > PAUSE) settle();
      motion.step(dt / scale);
      write(motion.at);
      if (motion.moving || !settled) return true;
      end();
      return false;
    };
    /** Reads the settings and gets ready to move; false when the browser should scroll as ever. */
    const ready = (): boolean => {
      const value = element.getAttribute(attribute);
      if (value === null || value === "off") return false;
      scale = motionScale(element);
      if (!scale) return false;
      const { overflowY } = getComputedStyle(box);
      if (overflowY === "hidden" || overflowY === "clip") return false;
      if (!running) {
        const { length, damping } = isStop(value) ? SCROLL_STOPS[value] : ownStop(element);
        magnet = value === "magnet";
        motion = createScrollMotion({ length: setting("length", 0) || length, damping });
        motion.rest(box.scrollTop);
        written = box.scrollTop;
      }
      return true;
    };
    const run = (): void => {
      cancelAnimationFrame(ending);
      ending = 0;
      running ??= animate(step);
    };

    /** Goes to `top` from where the page is. A long way takes a little longer, not as long as it is. */
    const travel = (top: number): void => {
      const start = box.scrollTop;
      motion.rest(start);
      motion.aim(top, Math.min(1.8, Math.max(1, Math.cbrt(Math.abs(top - start) / box.clientHeight))));
      run();
    };

    const wheel = (event: Event): void => {
      const e = event as WheelEvent;
      const px = e.deltaY * (e.deltaMode === 1 ? LINE : e.deltaMode === 2 ? box.clientHeight : 1);
      const now = performance.now();
      const begins = now - last > PAUSE;
      // A box inside took it. What it leaves over later is a movement of its own.
      last = e.defaultPrevented ? Number.NEGATIVE_INFINITY : now;
      if (e.defaultPrevented || e.ctrlKey || e.shiftKey || !px || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (begins) {
        ours = Math.abs(px) >= setting("threshold", THRESHOLD) && ready();
        from = running ? motion.at : box.scrollTop;
        if (!ours) halt();
      }
      if (!ours || takenInside(e.target as Element | null, box, px > 0, attribute)) return;
      if (!running && !ready()) return;
      const to = within(motion.to + px * setting("speed", 1));
      // At the end already: whatever is around the box may go on.
      if (to === motion.to && !running) return;
      e.preventDefault();
      down = px > 0;
      settled = false;
      motion.aim(to);
      run();
    };
    scope.listen(page ? (doc.defaultView ?? doc) : box, "wheel", wheel, { passive: false });

    // The hand takes over: a finger or a press stops the page where it is, and a key scrolls from there.
    scope.listen(page ? doc : box, "pointerdown", () => {
      if (running) halt();
    });
    scope.listen(page ? doc : box, "keydown", (event) => {
      if (running && !(event as KeyboardEvent).ctrlKey) halt();
    });

    // A link to a part of the page. The browser goes there itself, with the focus, the address and the history. Before that
    // is painted, the page is put back and moves there. Firefox may take a frame or two until it goes.
    let looks = 0;
    scope.listen(page ? doc : box, "click", (event) => {
      const e = event as MouseEvent;
      const link = (e.target as Element | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!link || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const here = doc.location;
      // The address of this page and a hash, also an empty one, which is the top.
      if (link.href.split("#")[0] !== here.href.split("#")[0] || !link.href.includes("#")) return;
      if (looks) {
        looks = 10;
        return;
      }
      halt();
      if (!ready()) return;
      looks = 10;
      const start = box.scrollTop;
      // `scroll-behavior: smooth` in the page's stylesheet would only set out for the place now, and not be there.
      const { scrollBehavior } = box.style;
      box.style.scrollBehavior = "auto";
      const look = (): void => {
        const to = box.scrollTop;
        const there = Math.abs(to - start) >= 1;
        if (!there && --looks && !running && !scope.disposed) {
          requestAnimationFrame(look);
          return;
        }
        looks = 0;
        box.style.scrollBehavior = scrollBehavior;
        if (!there || running || scope.disposed) return;
        write(start);
        travel(to);
      };
      requestAnimationFrame(look);
    });

    boxes.set(element, (el) => {
      halt();
      if (!ready()) return false;
      travel(topOf(el));
      return true;
    });
    scope.onDispose(() => {
      boxes.delete(element);
      halt();
    });
  },
});
