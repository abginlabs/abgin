// Beads (docs/components/beads.md): things that hang on a string, `<ul class="beads">` with an `<li>` for each. The
// stylesheet hangs them straight and draws the string, so the page is right before this script comes. This lets them swing:
// a pointer that passes takes the near ones along, and one that is pulled takes the string with it and springs back.
//
// - `beads-garland`: the string hangs between two ends, and its middle sags.
// - `data-beads-loose`: a bead that is pulled far enough comes off, and so does the one with the focus with Delete. It
//   sends `abgin:bead`; if nobody cancels that, the item leaves the list.
// - A new item grows on its place, and `hangBead()` lets it fly there from anywhere on the page.
// - With reduced motion nothing swings. Pulling still works.
//
// Every bead keeps its place in the layout and is only moved from there with `translate`. The clock stops as soon as all is
// still.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { motionScale } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";
import { tabbable } from "./focus.ts";

export interface BeadDetail {
  /** The item of the list that came off. */
  readonly item: HTMLElement;
}
/** Sent on a bead that comes off its string; cancelable. */
export const BEAD_EVENT = "abgin:bead";
/** On a mounted string; `pulling` while a bead is in the hand. */
export const BEADS_ATTRIBUTE = "data-abgin-beads";

/** One step of the clock, in milliseconds: the same on every screen. */
const STEP = 16;
/** How much a bead is pulled down in one step. */
const WEIGHT = 0.55;
/** The longest way a bead makes in one step. */
const MOST = 22;
/** How often one step sets the lengths of the string right. */
const TURNS = 20;
/** A pointer passes near when it is this far from the edge of a bead. */
const REACH = 26;
/** From here a press is a pull. */
const SLOP = 6;

interface Bead {
  readonly item: HTMLElement;
  /** Half its height, or half its width in a garland. */
  r: number;
  /** Its middle in the layout, inside the list. */
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  /** Where it was a step before. */
  wasX: number;
  wasY: number;
  /** The string between it and the one before, and how long that will be. */
  gap: number;
  aim: number;
  held: boolean;
  /** The one before it. */
  before: Bead | null;
  /** On its way to the string: from where, and how far it is, from 0 to 1. */
  flight: { readonly x: number; readonly y: number; at: number } | null;
}

interface Strand {
  push(force: number): void;
  /** False when it doesn't know the item yet. */
  fly(item: HTMLElement, x: number, y: number): boolean;
}
const strands = new WeakMap<Element, Strand>();
/** Items that wait for their string to notice them, and where on the page they come from. */
const waiting = new WeakMap<Element, { readonly x: number; readonly y: number }>();

/** Gives a string a push, as air does: `force` is about 1 for a breath and 10 for a gust, and below 0 to the left. */
export function swingBeads(list: Element, force = 4): void {
  strands.get(list)?.push(force);
}

/**
 * Lets an item fly to its place on the string from `from`: an element, or a place in the window. Call it before or right
 * after you put the item in the list.
 */
export function hangBead(item: HTMLElement, from: Element | { readonly x: number; readonly y: number }): void {
  let place = from as { readonly x: number; readonly y: number };
  if ("getBoundingClientRect" in from) {
    const box = from.getBoundingClientRect();
    place = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }
  const strand = item.parentElement && strands.get(item.parentElement);
  if (!strand?.fly(item, place.x, place.y)) waiting.set(item, place);
}

/** Mount it on each `beads`, or let `@abgin/ui/auto` do it. */
export const beads: Behavior = /* @__PURE__ */ defineBehavior({
  name: "beads",
  setup(list: HTMLElement, scope: Scope) {
    const doc = list.ownerDocument;
    const view = doc.defaultView ?? window;
    const prefix = readPrefix(doc.documentElement);
    const garland = list.classList.contains(`${prefix}beads-garland`);
    const calm = (): boolean => motionScale(list) === 0;
    let all: Bead[] = [];
    /** Where the string begins, and ends in a garland. */
    let top = { x: 0, y: 0 };
    let end: { x: number; y: number } | null = null;
    let endGap = 0;
    let endAim = 0;
    let fastest = 1;
    /** For this many steps the air is thick, after a bead has left. */
    let soft = 0;
    /** The bead under the pointer or with the focus: its string comes to rest, so it is easy to press. */
    let rest = false;

    const number = (name: string, fallback: number): number => {
      const value = Number.parseFloat(view.getComputedStyle(list).getPropertyValue(name));
      return Number.isFinite(value) ? value : fallback;
    };

    /** Reads the layout: where each bead belongs. Beads that hang already stay where they are and go on from there. */
    const measure = (): void => {
      const known = new Map(all.map((bead) => [bead.item, bead]));
      const first = !all.length;
      const items = [...list.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.hidden);
      const next: Bead[] = [];
      for (const item of items) {
        const ball = item.firstElementChild;
        if (!(ball instanceof HTMLElement)) continue;
        // The layout, without what the beads are moved by now.
        let x = ball.offsetWidth / 2;
        let y = ball.offsetHeight / 2;
        for (let at: HTMLElement | null = ball; at && at !== list; at = at.offsetParent as HTMLElement | null) {
          x += at.offsetLeft;
          y += at.offsetTop;
        }
        const r = (garland ? ball.offsetWidth : ball.offsetHeight) / 2;
        item.style.setProperty("--ab-private-beads-middle", `${String(ball.offsetTop + ball.offsetHeight / 2)}px`);
        const old = known.get(item);
        if (old) next.push(Object.assign(old, { r, homeX: x, homeY: y }));
        else {
          const bead: Bead = {
            item,
            r,
            homeX: x,
            homeY: y,
            x,
            y,
            wasX: x,
            wasY: y,
            gap: 0,
            aim: 0,
            held: false,
            before: null,
            flight: null,
          };
          next.push(bead);
          const from = waiting.get(item);
          waiting.delete(item);
          if (from && !calm()) lift(bead, from.x, from.y);
        }
      }
      all = next;
      if (!all.length) return;
      const wide = list.offsetWidth;
      const slack = garland ? Math.max(1, number("--ab-beads-slack", 1.08)) : 1;
      const [head] = all;
      // A garland begins where a line of text does.
      const back = directionOf(list) === "rtl";
      top = garland ? { x: back ? wide : 0, y: 0 } : { x: head?.homeX ?? 0, y: 0 };
      end = garland ? { x: back ? 0 : wide, y: 0 } : null;
      // In a garland the free string is shared out evenly between the beads.
      const taken = all.reduce((sum, bead) => sum + bead.r * 2, 0);
      const free = Math.max(4, (wide * slack - taken) / (all.length + 1));
      all.forEach((bead, i) => {
        const before = all[i - 1];
        bead.aim = garland ? (before?.r ?? 0) + free + bead.r : Math.max(1, bead.homeY - (before?.homeY ?? top.y));
        const from = before ?? top;
        const now = Math.hypot(bead.x - from.x, bead.y - from.y);
        if (first) bead.gap = bead.aim;
        // A bead that comes between two others takes its share of the string that is there.
        else if (!known.has(bead.item)) bead.gap = Math.min(bead.aim, now);
        // The one before it went away or is new: the string is as long as it is, and takes its length softly.
        else if (bead.before !== (before ?? null)) {
          bead.gap = now;
          // A string that gets shorter swings higher and higher. This takes the force out of it.
          soft = 60;
        }
        bead.before = before ?? null;
      });
      endAim = (all.at(-1)?.r ?? 0) + free;
      if (first) endGap = endAim;
      if (first && garland)
        all.forEach((bead) => {
          // It starts sagging, or the string would be too long for a straight line and could go up as well.
          bead.y = bead.wasY = bead.homeY + Math.sin((Math.PI * bead.homeX) / Math.max(1, wide)) * 30;
        });
    };

    const lift = (bead: Bead, x: number, y: number): void => {
      const box = list.getBoundingClientRect();
      bead.flight = { x: x - box.left, y: y - box.top, at: 0 };
      bead.x = bead.wasX = x - box.left;
      bead.y = bead.wasY = y - box.top;
    };

    /** Brings two points as near or as far as their string says. */
    const pull = (
      a: { x: number; y: number; r?: number },
      b: { x: number; y: number; r?: number },
      long: number,
      fixedA: boolean,
      fixedB: boolean,
    ): void => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const far = Math.hypot(dx, dy) || 1;
      // A string pulls and never pushes; beads keep each other away.
      if (far < long && !garland && far > (a.r ?? 0) + (b.r ?? 0)) return;
      const off = (far - long) / far;
      const lightA = fixedA ? 0 : 1 / ((a.r ?? 0) + 6);
      const lightB = fixedB ? 0 : 1 / ((b.r ?? 0) + 6);
      const both = lightA + lightB || 1;
      a.x += dx * off * (lightA / both);
      a.y += dy * off * (lightA / both);
      b.x -= dx * off * (lightB / both);
      b.y -= dy * off * (lightB / both);
    };

    const step = (): void => {
      // The last small movements end soon instead of trembling on.
      const keeps = fastest < 0.25 ? 0.93 : rest || soft-- > 0 ? 0.88 : 0.975;
      const cut = (way: number): number => Math.max(-MOST, Math.min(MOST, way * keeps));
      const before = new Map(all.map((bead) => [bead, [bead.x, bead.y] as const]));
      for (const bead of all) {
        bead.gap += (bead.aim - bead.gap) * 0.12;
        if (bead.flight) continue;
        if (bead.held) {
          bead.wasX = bead.x;
          bead.wasY = bead.y;
          continue;
        }
        const vx = cut(bead.x - bead.wasX);
        const vy = cut(bead.y - bead.wasY);
        bead.wasX = bead.x;
        bead.wasY = bead.y;
        bead.x += vx;
        bead.y += vy + WEIGHT;
      }
      endGap += (endAim - endGap) * 0.12;
      for (let turn = 0; turn < TURNS; turn++) {
        let last: { x: number; y: number; r?: number } = top;
        let long = 0;
        for (const bead of all) {
          long += bead.gap;
          // While a bead is on its way, the string is whole without it and keeps its room.
          if (bead.flight) continue;
          pull(last, bead, long, last === top || (last as Bead).held, bead.held);
          last = bead;
          long = 0;
        }
        if (end) pull(last, end, long + endGap, last === top || (last as Bead).held, true);
      }
      fastest = 0;
      all.forEach((bead, i) => {
        const { flight } = bead;
        if (flight) {
          fastest = 1;
          flight.at = Math.min(1, flight.at + 0.03);
          const a = all[i - 1] ?? top;
          const b = all[i + 1] ?? end;
          const after = all[i + 1]?.gap ?? endGap;
          const share = bead.gap / Math.max(1, bead.gap + after);
          const x = b ? a.x + (b.x - a.x) * share : a.x;
          const y = b ? a.y + (b.y - a.y) * share : a.y + bead.gap;
          const t = flight.at;
          const ease = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
          bead.wasX = bead.x;
          bead.wasY = bead.y;
          bead.x = flight.x + (x - flight.x) * ease;
          // In a small arc, as a thing that is thrown.
          bead.y = flight.y + (y - flight.y) * ease - Math.sin(Math.PI * ease) * 46;
          if (t === 1) {
            bead.flight = null;
            // Its weight gives the string a small push.
            bead.wasX = bead.x - 3;
            bead.wasY = bead.y;
          }
          return;
        }
        const [x, y] = before.get(bead) ?? [bead.x, bead.y];
        if (!bead.held) fastest = Math.max(fastest, Math.hypot(bead.x - x, bead.y - y));
        fastest = Math.max(fastest, Math.abs(bead.aim - bead.gap));
      });
    };

    /** The string of an element: from its own middle to the next bead, as a length and an angle for the stylesheet. */
    const line = (el: HTMLElement, a: { x: number; y: number }, b: { x: number; y: number } | null): void => {
      const long = b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
      const turn = b ? Math.atan2(a.x - b.x, b.y - a.y) : 0;
      el.style.setProperty("--ab-private-beads-long", `${long.toFixed(1)}px`);
      el.style.setProperty("--ab-private-beads-turn", `${turn.toFixed(4)}rad`);
    };
    const draw = (): void => {
      const hung = all.filter((bead) => !bead.flight);
      const first = hung[0] ?? end;
      line(list, top, first);
      for (const bead of all) {
        bead.item.style.translate = `${(bead.x - bead.homeX).toFixed(2)}px ${(bead.y - bead.homeY).toFixed(2)}px`;
        line(bead.item, bead, bead.flight ? null : (hung[hung.indexOf(bead) + 1] ?? end));
      }
    };

    let frame = 0;
    let late = 0;
    let last = 0;
    let still = 0;
    const tick = (now: number): void => {
      late += Math.min(50, now - (last || now - STEP));
      last = now;
      while (late >= STEP) {
        late -= STEP;
        step();
      }
      draw();
      still = fastest < 0.03 && !pulled ? still + 1 : 0;
      frame = still < 20 ? view.requestAnimationFrame(tick) : 0;
    };
    const settle = (): void => {
      for (let i = 0; i < 300; i++) step();
      draw();
    };
    const wake = (): void => {
      still = 0;
      if (calm()) settle();
      else if (!frame) {
        last = 0;
        frame = view.requestAnimationFrame(tick);
      }
    };
    const push = (force: number): void => {
      if (calm()) return;
      all.forEach((bead, i) => {
        if (!bead.held && !bead.flight) bead.wasX -= force * (0.35 + (i + 1) / all.length);
      });
      wake();
    };

    // A pointer that passes takes the near beads along.
    let seen = false;
    let lastX = 0;
    let lastY = 0;
    scope.listen(
      doc,
      "pointermove",
      (raw) => {
        const e = raw as PointerEvent;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (!seen || e.pointerType === "touch" || pulled || Math.abs(dx) + Math.abs(dy) > 200 || calm()) return;
        const box = list.getBoundingClientRect();
        let touched = false;
        for (const bead of all) {
          if (bead.flight) continue;
          const far = Math.hypot(bead.x + box.left - e.clientX, bead.y + box.top - e.clientY);
          const near = Math.max(0, 1 - far / (bead.r + REACH));
          if (!near) continue;
          touched = true;
          bead.wasX -= Math.max(-14, Math.min(14, dx)) * near * 0.4;
          bead.wasY -= Math.max(-14, Math.min(14, dy)) * near * 0.15;
        }
        if (touched) wake();
      },
      { passive: true },
    );
    for (const kind of ["pointerover", "pointerleave", "focusin", "focusout"])
      scope.listen(list, kind, (e) => {
        rest = kind === "pointerover" ? e.target !== list : kind === "focusin";
      });

    // Pull a bead: its string comes along. Let it go: it swings back, or it is off.
    let pulled: Bead | null = null;
    const loose = (): boolean => list.hasAttribute("data-beads-loose");
    const takeOff = (bead: Bead): void => {
      const { item } = bead;
      const next = all[all.indexOf(bead) + 1] ?? all[all.indexOf(bead) - 1];
      const focused = item.contains(doc.activeElement);
      const go = item.dispatchEvent(
        new CustomEvent<BeadDetail>(BEAD_EVENT, { bubbles: true, cancelable: true, detail: { item } }),
      );
      if (go) item.remove();
      if (focused)
        void Promise.resolve().then(() => {
          if (!item.isConnected && next) (tabbable(next.item)[0] ?? next.item).focus({ preventScroll: true });
        });
    };
    scope.listen(list, "pointerdown", (raw) => {
      const e = raw as PointerEvent;
      const bead = all.find(({ item }) => item.firstElementChild?.contains(e.target as Node));
      if (!bead || pulled || e.button || !e.isPrimary || bead.item.hasAttribute("data-beads-fixed")) return;
      const from = { x: bead.x, y: bead.y };
      const hold = scope.child();
      let far = 0;
      const drop = (): void => {
        hold.dispose();
        bead.held = false;
        pulled = null;
        bead.item.removeAttribute("data-beads-off");
        list.setAttribute(BEADS_ATTRIBUTE, "");
        wake();
      };
      hold.listen(doc, "pointermove", (move) => {
        const { pointerId, clientX, clientY } = move as PointerEvent;
        if (pointerId !== e.pointerId) return;
        const dx = clientX - e.clientX;
        const dy = clientY - e.clientY;
        far = Math.hypot(dx, dy);
        if (!pulled) {
          if (far < SLOP) return;
          pulled = bead;
          bead.held = true;
          list.setAttribute(BEADS_ATTRIBUTE, "pulling");
          if (e.isTrusted) list.setPointerCapture(e.pointerId);
        }
        bead.x = from.x + dx;
        bead.y = from.y + dy;
        bead.item.toggleAttribute("data-beads-off", loose() && far > number("--ab-beads-reach", 150));
        if (calm()) {
          for (let i = 0; i < 30; i++) step();
          draw();
        } else wake();
      });
      for (const kind of ["pointerup", "pointercancel"])
        hold.listen(doc, kind, (up) => {
          if ((up as PointerEvent).pointerId !== e.pointerId) return;
          const was = pulled;
          const off = bead.item.hasAttribute("data-beads-off") && kind === "pointerup";
          drop();
          if (!was) return;
          // The press that ends a pull is not a press on the bead.
          const quiet = scope.child();
          quiet.listen(
            doc,
            "click",
            (click) => {
              click.stopPropagation();
              click.preventDefault();
            },
            true,
          );
          setTimeout(() => {
            quiet.dispose();
          });
          if (off) takeOff(bead);
        });
    });
    // Pictures and links have a drag of their own.
    scope.listen(list, "dragstart", (e) => {
      e.preventDefault();
    });
    scope.listen(list, "keydown", (raw) => {
      const e = raw as KeyboardEvent;
      const bead = all.find(({ item }) => item.contains(e.target as Node));
      if (e.key !== "Delete" || !bead || !loose() || bead.item.hasAttribute("data-beads-fixed")) return;
      e.preventDefault();
      takeOff(bead);
    });

    const again = (): void => {
      measure();
      if (all.length) wake();
    };
    const watch = new MutationObserver(again);
    watch.observe(list, { childList: true });
    const size = new ResizeObserver(again);
    size.observe(list);
    const eye = new IntersectionObserver(([entry]) => {
      const before = seen;
      seen = entry?.isIntersecting ?? false;
      // The first time somebody sees it, it moves a little, so they know that it can.
      if (seen && !before) push(garland ? 1.5 : 2.5);
    });
    eye.observe(list);

    strands.set(list, {
      push,
      fly(item, x, y) {
        const bead = all.find((each) => each.item === item);
        if (!bead) return false;
        if (calm()) return true;
        lift(bead, x, y);
        wake();
        return true;
      },
    });
    list.setAttribute(BEADS_ATTRIBUTE, "");
    measure();
    if (garland) settle();
    else draw();

    scope.onDispose(() => {
      view.cancelAnimationFrame(frame);
      watch.disconnect();
      size.disconnect();
      eye.disconnect();
      strands.delete(list);
      list.removeAttribute(BEADS_ATTRIBUTE);
      for (const el of [list, ...all.map((bead) => bead.item)])
        for (const name of [
          "translate",
          "--ab-private-beads-long",
          "--ab-private-beads-turn",
          "--ab-private-beads-middle",
        ])
          el.style.removeProperty(name);
    });
  },
});
