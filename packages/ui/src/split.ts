// Split (docs/components/split.md): the lines between the panes of a `split`, and what happens when people move them. The
// sizes live in the stylesheet: a pane has the size, the least and the most its own CSS says, and this script only writes
// what people chose, in the unit the pane was written in. So a pane of 16rem stays 16rem in a wider window, one of 30% stays
// 30%, and nothing has to be measured again when the window changes.
//
// A line follows the ARIA pattern of a window splitter: a focusable separator that the arrow keys move.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { animate, createSpring, motionScale, readSpring, rubberBand } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf, inlineSign } from "./direction.ts";

/** Detail of the `abgin:split` event, sent on the split after its panes got another size. */
export interface SplitDetail {
  /** Each pane's size as CSS (`240px`, `32.5%`), or its share of the rest (`1.2fr`). Put them back with `setSplit()`. */
  readonly sizes: readonly string[];
  /** Whether each pane is closed. */
  readonly closed: readonly boolean[];
}

const WORDS = {
  "data-label-handle": "Resize {name}",
};
/** How near a line has to come to one of its stops, in CSS px. */
const PULL = 9;
/** How far an arrow key moves a line, in CSS px. */
const STEP = 16;
/** Movement before a press is a drag, in CSS px. */
const SLOP = 3;
/** Two presses within this time put a line back, in ms. */
const TWICE = 350;

interface Limits {
  readonly min: number;
  readonly max: number;
  /** What is left when it is closed. */
  readonly rail: number;
  readonly closes: boolean;
}
interface Layout {
  sizes: number[];
  closed: boolean[];
}
interface Solved extends Layout {
  /** How far the hand is past the end, in px. */
  over: number;
}

interface Part {
  readonly root: HTMLElement;
  handles(): HTMLElement[];
  vertical(): boolean;
  /** Takes the line; the returned functions move it, put it back or let it go. */
  take(handle: HTMLElement): { move(by: number): void; cancel(): void; drop(): void };
  toggle(pane: HTMLElement, open?: boolean): boolean;
  resize(pane: HTMLElement, size: string | null): void;
  set(sizes: readonly string[], closed?: readonly boolean[]): void;
  read(): SplitDetail;
}
const parts = new WeakMap<Element, Part>();

/** Opens or closes a pane; without `open`, the other way round. Returns whether it is open now. */
export function toggleSplit(pane: HTMLElement, open?: boolean): boolean {
  return (pane.parentElement && parts.get(pane.parentElement)?.toggle(pane, open)) ?? true;
}
/** Gives a pane another size, such as `20rem` or `50%`. With null it gets the size of its CSS back. */
export function splitTo(pane: HTMLElement, size: string | null): void {
  if (pane.parentElement) parts.get(pane.parentElement)?.resize(pane, size);
}
/** Puts all panes back to sizes that the event told, for example from your server. */
export function setSplit(split: HTMLElement, sizes: readonly string[], closed?: readonly boolean[]): void {
  parts.get(split)?.set(sizes, closed);
}

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Where everything stands after the line behind pane `at` moved by `want` px. */
function solve(from: Layout, limits: readonly Limits[], at: number, want: number): Solved {
  const sizes = [...from.sizes];
  const closed = [...from.closed];
  const count = sizes.length;
  const before = Array.from({ length: at + 1 }, (_, k) => at - k);
  const after = Array.from({ length: count - at - 1 }, (_, k) => at + 1 + k);
  const [grow, shrink] = want >= 0 ? [before, after] : [after, before];
  const limit = (k: number): Limits => limits[k] as Limits;
  const size = (k: number): number => sizes[k] as number;
  let go = Math.abs(want);
  const [first, next] = [grow[0] as number, shrink[0] as number];

  // A closed pane opens once the hand is half way to its least size.
  if (closed[first]) {
    const need = limit(first).min - limit(first).rail;
    const free = sum(shrink.map((k) => (closed[k] ? 0 : size(k) - limit(k).min)));
    if (go < need / 2 || free < need) return { sizes, closed, over: want };
    closed[first] = false;
    go = Math.max(go, need);
  }
  const roomFor = sum(grow.map((k) => (closed[k] ? 0 : limit(k).max - size(k))));
  const roomIn = sum(shrink.map((k) => (closed[k] ? 0 : size(k) - limit(k).min)));
  let moved = Math.min(go, roomFor, roomIn);
  let left = moved;
  for (const k of shrink) {
    if (closed[k]) continue;
    const some = Math.min(left, size(k) - limit(k).min);
    sizes[k] = size(k) - some;
    left -= some;
  }
  // Past its least size, a pane that can close closes.
  const { min, rail, closes } = limit(next);
  const gain = min - rail;
  if (closes && !closed[next] && go - moved > gain / 2 && roomFor - moved >= gain && size(next) <= min + 0.5) {
    closed[next] = true;
    sizes[next] = rail;
    moved += gain;
  }
  left = moved;
  for (const k of grow) {
    if (closed[k]) continue;
    const some = Math.min(left, limit(k).max - size(k));
    sizes[k] = size(k) + some;
    left -= some;
  }
  return { sizes, closed, over: Math.sign(want) * Math.max(0, go - moved) };
}

/** Mount it on each `split`, or let `@abgin/ui/auto` do it. */
export const split: Behavior = /* @__PURE__ */ defineBehavior({
  name: "split",
  setup(root: HTMLElement, scope: Scope) {
    const doc = root.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const cls = (name: string): string => `${prefix}split-${name}`;
    const key = root.getAttribute(`data-${prefix}persist`);

    const children = (name: string): HTMLElement[] =>
      [...root.children].filter(
        (el): el is HTMLElement => el.classList.contains(cls(name)) && !(el as HTMLElement).hidden,
      );
    const panes = (): HTMLElement[] => children("pane");
    const handles = (): HTMLElement[] => children("handle");
    const vertical = (): boolean => getComputedStyle(root).flexDirection.startsWith("column");
    const sign = (): 1 | -1 => (vertical() ? 1 : inlineSign(directionOf(root)));
    const word = (name: keyof typeof WORDS, value: string): string =>
      (root.getAttribute(name) ?? WORDS[name]).replace("{name}", value);

    // --- What people chose, by pane. It is written on the pane, and written again when a framework wipes it off. ---

    interface Choice {
      now?: string;
      grow?: string;
      basis?: string;
    }
    const chosen = new WeakMap<HTMLElement, Choice>();
    const write = (pane: HTMLElement): void => {
      const choice = chosen.get(pane) ?? {};
      for (const name of ["now", "grow", "basis"] as const) {
        const property = `--ab-private-split-${name}`;
        const value = choice[name] ?? "";
        if (pane.style.getPropertyValue(property) === value) continue;
        if (value) pane.style.setProperty(property, value);
        else pane.style.removeProperty(property);
      }
    };
    const own = (pane: HTMLElement): string => getComputedStyle(pane).getPropertyValue("--ab-split-size").trim();
    /** The pane that takes the rest when all of them have a size in px. */
    const fluid = (list: readonly HTMLElement[]): HTMLElement | null =>
      list.some((pane) => !own(pane) || own(pane).includes("%")) ? null : (list.at(-1) ?? null);

    const whole = (): number => {
      const style = getComputedStyle(root);
      return vertical()
        ? root.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom)
        : root.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    };
    const px = (value: string, fallback: number, all: number): number => {
      const n = Number.parseFloat(value);
      if (Number.isNaN(n)) return fallback;
      return value.endsWith("%") ? (n / 100) * all : n;
    };
    /** Any CSS length in px. A share is one of the whole split. */
    const length = (size: string): number => {
      const all = whole();
      const line = handles()[0];
      if (!line || /^-?[\d.]+(px|%)$/.test(size)) return px(size, 0, all);
      const probe = doc.createElement("i");
      const plain = size.replace(/([\d.]+)%/g, (_, n: string) => `${String((Number(n) / 100) * all)}px`);
      probe.style.cssText = `position:absolute;visibility:hidden;inline-size:${plain}`;
      line.append(probe);
      const value = probe.offsetWidth;
      probe.remove();
      return value;
    };

    /** On a phone a `split-stack` has no lines: its panes are as large as what is in them. */
    const stacked = (): boolean => {
      const line = handles()[0];
      return !!line && getComputedStyle(line).display === "none";
    };

    const measure = (): { from: Layout; limits: Limits[] } => {
      const list = panes();
      const down = vertical();
      const all = whole();
      const styles = list.map((pane) => getComputedStyle(pane));
      // A closed pane has no least size: its own is asked for.
      const limits = list.map((pane, k) => {
        const style = styles[k] as CSSStyleDeclaration;
        const least = style.getPropertyValue("--ab-split-min").trim();
        const most = style.getPropertyValue("--ab-split-max").trim();
        const closes = pane.hasAttribute("data-split-closes");
        const min = least ? length(least) : closes ? Math.min(160, all / 4) : 0;
        return {
          min,
          max: Math.max(min, most ? length(most) : all),
          rail: pane.classList.contains(cls("rail")) ? length(style.getPropertyValue("--ab-split-rail").trim()) : 0,
          closes,
        };
      });
      const sizes = list.map((pane) => (down ? pane.offsetHeight : pane.offsetWidth));
      return { from: { sizes, closed: list.map((pane) => pane.hasAttribute("data-split-closed")) }, limits };
    };

    // --- Showing a layout. What jumps (a pane that closes, a line that is put back) glides there on one spring. ---

    let shown: number[] | null = null;
    let apart: number[] = [];
    let target: Layout = { sizes: [], closed: [] };
    const glide = createSpring({ restDelta: 0.002 });
    let running = false;

    /** A layout as CSS: each pane in its own unit, and those without a size by their share of the rest. */
    const asCSS = (layout: Layout, moving: boolean): Choice[] => {
      const list = panes();
      const all = Math.max(1, whole());
      const last = fluid(list);
      return list.map((pane, k) => {
        const size = layout.sizes[k] ?? 0;
        const unit = own(pane);
        if (layout.closed[k]) return moving ? { now: `${size.toFixed(2)}px`, basis: `${size.toFixed(2)}px` } : {};
        if (pane === last) return { grow: size.toFixed(2), now: "100%", basis: "0px" };
        if (!unit) return { grow: size.toFixed(2) };
        return { now: unit.includes("%") ? `${((size / all) * 100).toFixed(3)}%` : `${size.toFixed(2)}px` };
      });
    };
    const paint = (sizes: number[], moving: boolean): void => {
      const list = panes();
      asCSS({ sizes, closed: target.closed }, moving).forEach((choice, k) => {
        const pane = list[k] as HTMLElement;
        chosen.set(pane, choice);
        write(pane);
      });
    };
    /** The size an open pane had, and the room in it, for when it opens again. */
    const kept = new WeakMap<HTMLElement, { size: number; room: number }>();
    const flags = (moving: boolean): void => {
      const down = vertical();
      panes().forEach((pane, k) => {
        const closed = target.closed[k] ?? false;
        const was = pane.hasAttribute("data-split-closed");
        const on = pane.hasAttribute("data-split-moving");
        const going = moving && Math.abs(apart[k] ?? 0) > 0.5 && (closed || was || on);
        if (going && !on) {
          const style = getComputedStyle(pane);
          const padding = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
          const size = was ? (target.sizes[k] ?? 0) : (apart[k] ?? 0) + (target.sizes[k] ?? 0);
          kept.set(pane, { size, room: down ? pane.clientWidth - padding : size - padding });
        }
        // The focus must not stay in a pane that nobody sees.
        if (closed && !was && !pane.classList.contains(cls("rail")) && pane.contains(doc.activeElement))
          (handles()[k] ?? handles()[k - 1])?.focus({ preventScroll: true });
        pane.toggleAttribute("data-split-moving", going);
        pane.toggleAttribute("data-split-closed", closed);
        if (going) pane.style.setProperty("--ab-private-split-hold", `${String(kept.get(pane)?.room ?? 0)}px`);
        else pane.style.removeProperty("--ab-private-split-hold");
      });
    };
    const render = (): void => {
      const p = glide.value;
      shown = target.sizes.map((size, k) => size + (apart[k] ?? 0) * p);
      paint(shown, true);
    };
    const settle = (): void => {
      running = false;
      apart = [];
      flags(false);
      paint(target.sizes, false);
      shown = null;
      tell();
    };
    const step = (dt: number): boolean => {
      glide.step(dt / Math.max(0.01, motionScale(root)));
      if (glide.settled) {
        if (held) {
          running = false;
          apart = [];
          flags(true);
          render();
        } else settle();
        return false;
      }
      render();
      return true;
    };
    let held = 0;
    /** Shows a layout, at once under the hand and on a spring after a jump. */
    const show = (next: Layout, soft: boolean): void => {
      const from = shown ?? measure().from.sizes;
      target = next;
      if (soft && motionScale(root)) {
        apart = from.map((size, k) => size - (next.sizes[k] ?? 0));
        flags(true);
        glide.set(1);
        glide.to(0, { velocity: 0, parameters: readSpring(root, "snappy") });
        if (!running) animate(step);
        running = true;
        render();
      } else if (running || held) {
        if (!running) flags(true);
        render();
      } else settle();
    };

    // --- What a screen reader hears, and the buttons that open and close a pane. ---

    const nameOf = (pane: HTMLElement): string =>
      pane.getAttribute("aria-label") ??
      (
        doc.getElementById(pane.getAttribute("aria-labelledby") ?? "") ?? pane.querySelector("h1, h2, h3")
      )?.textContent.trim() ??
      "";
    const buttons = (pane: HTMLElement): NodeListOf<HTMLElement> | [] =>
      pane.id ? doc.querySelectorAll<HTMLElement>(`[data-split-toggle="${CSS.escape(pane.id)}"]`) : [];
    const made = new Set<HTMLElement>();
    /** Panes that Tab reaches because this script says so. */
    const reached = new Set<HTMLElement>();
    const tell = (): void => {
      const list = panes();
      const { from: now, limits } = measure();
      const from = running ? target : now;
      const all = Math.max(1, whole());
      const down = vertical();
      const place = (layout: Layout, at: number): number => (sum(layout.sizes.slice(0, at + 1)) / all) * 100;
      handles().forEach((handle, at) => {
        const pane = list[at];
        if (!pane || !list[at + 1]) return;
        pane.id ||= `split-${Math.random().toString(36).slice(2, 8)}`;
        const about = {
          role: "separator",
          "aria-orientation": down ? "horizontal" : "vertical",
          "aria-controls": pane.id,
          "aria-valuemin": place(solve(from, limits, at, -all), at),
          "aria-valuemax": place(solve(from, limits, at, all), at),
          "aria-valuenow": place(from, at),
        };
        for (const [name, value] of Object.entries(about))
          handle.setAttribute(name, typeof value === "number" ? String(Math.round(value)) : value);
        handle.setAttribute("aria-valuetext", `${String(Math.round(about["aria-valuenow"]))}%`);
        if (made.has(handle) || !handle.hasAttribute("aria-label"))
          handle.setAttribute("aria-label", word("data-label-handle", nameOf(pane)).trim());
        if (!handle.hasAttribute("tabindex")) handle.tabIndex = 0;
      });
      for (const pane of list) {
        for (const button of buttons(pane))
          button.setAttribute("aria-expanded", String(!pane.hasAttribute("data-split-closed")));
        // A pane that scrolls and holds nothing Tab stops at is a stop itself, so the arrow keys can scroll it.
        const scrolls = pane.scrollHeight > pane.clientHeight + 1 || pane.scrollWidth > pane.clientWidth + 1;
        if (reached.has(pane) || !pane.hasAttribute("tabindex")) {
          if (scrolls && !pane.querySelector("a[href], button, input, select, textarea, summary, [tabindex]")) {
            pane.tabIndex = 0;
            reached.add(pane);
          } else if (reached.delete(pane)) pane.removeAttribute("tabindex");
        }
      }
    };

    /** A line between every two panes, also when an app adds or takes away a pane. */
    const arrange = (): void => {
      let last: Element | null = null;
      let line: HTMLElement | null = null;
      for (const child of [...root.children] as HTMLElement[]) {
        if (child.classList.contains(cls("handle"))) {
          if ((!last || line) && made.has(child)) {
            made.delete(child);
            child.remove();
          } else line = child;
        } else if (child.classList.contains(cls("pane")) && !child.hidden) {
          if (last && !line) {
            line = doc.createElement("div");
            line.className = cls("handle");
            made.add(line);
            child.before(line);
          }
          line = null;
          last = child;
        }
      }
      if (line && made.has(line)) {
        made.delete(line);
        line.remove();
      }
      for (const handle of handles())
        if (!handle.firstElementChild) {
          const grabber = doc.createElement("span");
          grabber.className = cls("grabber");
          handle.append(grabber);
        }
    };

    /** Panes that closed because the window got too narrow for all of them, and the size each gets back. */
    const tight = new Map<HTMLElement, Choice>();
    let axis = vertical();
    /** After the split itself got another size. */
    const fit = (): void => {
      const list = panes();
      if (axis !== vertical()) {
        // A width is no height: the other direction starts from the stylesheet.
        axis = !axis;
        for (const pane of list) {
          chosen.set(pane, {});
          write(pane);
        }
      }
      const down = axis;
      const stack = stacked();
      const { limits } = measure();
      const room = whole() - sum(handles().map((line) => (down ? line.offsetHeight : line.offsetWidth)));
      if (room <= 0) return;
      const over = (): number =>
        sum(limits.map(({ min, rail }, k) => (list[k]?.hasAttribute("data-split-closed") ? rail : min))) - room;
      const shut = list.filter(
        (pane, k) => limits[k]?.closes && (tight.has(pane) || !pane.hasAttribute("data-split-closed")),
      );
      for (const pane of [...shut].reverse())
        if (!stack && over() > 0.5 && !tight.has(pane)) {
          kept.set(pane, { size: down ? pane.offsetHeight : pane.offsetWidth, room: 0 });
          tight.set(pane, chosen.get(pane) ?? {});
          chosen.set(pane, {});
          write(pane);
          pane.setAttribute("data-split-closed", "");
        }
      for (const pane of shut) {
        const before = tight.get(pane);
        if (!before) continue;
        pane.removeAttribute("data-split-closed");
        if (!stack && over() > 0.5) pane.setAttribute("data-split-closed", "");
        else {
          tight.delete(pane);
          chosen.set(pane, before);
          write(pane);
        }
      }
      tell();
    };

    // --- Moving. ---

    const told = (): SplitDetail => {
      const layout = running ? target : measure().from;
      const list = panes();
      return {
        // A closed pane tells the size it opens to.
        sizes: asCSS({ sizes: layout.sizes, closed: [] }, false).map((choice, k) => {
          const pane = list[k] as HTMLElement;
          if (layout.closed[k]) return `${String(Math.round(kept.get(pane)?.size ?? length(own(pane) || "0px")))}px`;
          return choice.grow ? `${(Number(choice.grow) / Math.max(1, whole())).toFixed(4)}fr` : (choice.now ?? "");
        }),
        closed: layout.closed,
      };
    };
    const send = (): void => {
      const detail = told();
      if (key) save(key, detail);
      root.dispatchEvent(new CustomEvent<SplitDetail>("abgin:split", { bubbles: true, detail }));
    };
    const same = (a: Layout, b: Layout): boolean =>
      a.closed.join() === b.closed.join() && a.sizes.every((size, k) => Math.abs(size - (b.sizes[k] ?? 0)) < 0.5);
    /** Changes the layout at once, as a key or a button does. */
    const change = (make: (from: Layout, limits: Limits[]) => Layout): void => {
      const { from, limits } = measure();
      const base = running ? target : from;
      const next = make(base, limits);
      if (same(base, next)) return;
      show(next, true);
      // The new sizes are true at once for whoever asks, not after the glide.
      queueMicrotask(() => {
        tell();
        send();
      });
    };
    const locked = (handle: HTMLElement): boolean => handle.getAttribute("aria-disabled") === "true";

    const stops = (from: Layout, at: number): number[] => {
      const all = whole();
      const [line, before] = [handles()[at], sum(from.sizes.slice(0, at + 1))];
      const names = line?.getAttribute("data-split-stops") ?? root.getAttribute("data-split-stops") ?? "";
      return names
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((stop) => px(stop, 0, all) - before);
    };

    const take: Part["take"] = (handle) => {
      const at = handles().indexOf(handle);
      const { from, limits } = measure();
      const base: Layout = running ? { sizes: target.sizes, closed: target.closed } : from;
      const points = stops(base, at);
      let state: Solved = { ...base, over: 0 };
      let stop: number | null = null;
      held++;
      target = base;
      const pull = (over: number): void => {
        const scale = motionScale(root);
        const off = scale ? rubberBand(over * sign(), 26, 0.3) : 0;
        handle.style.setProperty("--ab-private-split-pull", `${off.toFixed(1)}px`);
        if (Math.abs(over) > 1) handle.setAttribute("data-split-end", over * sign() < 0 ? "min" : "max");
        else handle.removeAttribute("data-split-end");
      };
      const drop = (): void => {
        held--;
        handle.removeAttribute("data-split-end");
        const off = Number.parseFloat(handle.style.getPropertyValue("--ab-private-split-pull")) || 0;
        const back = createSpring({ value: off, restDelta: 0.1 });
        back.to(0, { parameters: readSpring(root, "bouncy") });
        animate((dt) => {
          back.step(dt);
          if (back.settled) handle.style.removeProperty("--ab-private-split-pull");
          else handle.style.setProperty("--ab-private-split-pull", `${back.value.toFixed(1)}px`);
          return !back.settled;
        });
        if (!running) settle();
      };
      return {
        move(by) {
          const want = by * sign();
          const near = points.find((point) => Math.abs(point - want) < PULL) ?? null;
          const next = solve(base, limits, at, near ?? want);
          const jump = next.closed.join() !== state.closed.join() || near !== stop;
          stop = near;
          state = next;
          pull(next.over);
          show(next, jump);
        },
        cancel() {
          state = { ...base, over: 0 };
          pull(0);
          show(base, true);
          drop();
        },
        drop() {
          // Pulled shut in one go: it opens again as large as it was before the hand took the line.
          panes().forEach((pane, k) => {
            const was = kept.get(pane);
            if (was && state.closed[k] && !base.closed[k]) kept.set(pane, { ...was, size: base.sizes[k] ?? was.size });
          });
          drop();
          if (!same(base, state)) send();
        },
      };
    };

    const toggle = (pane: HTMLElement, open?: boolean): boolean => {
      const k = panes().indexOf(pane);
      const isOpen = !pane.hasAttribute("data-split-closed");
      const want = open ?? !isOpen;
      if (k < 0 || want === isOpen) return isOpen;
      tight.delete(pane);
      if (stacked()) {
        pane.toggleAttribute("data-split-closed", !want);
        tell();
        send();
        return want;
      }
      change((from, limits) => {
        const { min, max, rail } = limits[k] as Limits;
        const list = panes();
        const back = want ? clamp(kept.get(pane)?.size ?? length(own(pane) || "0px"), min, max) : rail;
        // What it takes or gives comes from the nearest open pane, and then from the next ones.
        const others = list.map((_, n) => n).filter((n) => n !== k && !from.closed[n]);
        others.sort((a, b) => Math.abs(a - k) - Math.abs(b - k) || b - a);
        const sizes = [...from.sizes];
        let need = back - (sizes[k] ?? 0);
        sizes[k] = back;
        for (const n of others) {
          const { min: least, max: most } = limits[n] as Limits;
          const next = clamp((sizes[n] ?? 0) - need, least, most);
          need -= (sizes[n] ?? 0) - next;
          sizes[n] = next;
        }
        const closed = from.closed.map((was, n) => (n === k ? !want : was));
        // No room for one more: others that can close make place.
        for (const n of others) {
          const { rail: strip, closes } = limits[n] as Limits;
          if (need < 0.5 || !closes) continue;
          need -= (sizes[n] ?? 0) - strip;
          sizes[n] = strip;
          closed[n] = true;
          const other = list[n] as HTMLElement;
          kept.set(other, { size: from.sizes[n] ?? 0, room: 0 });
          tight.set(other, chosen.get(other) ?? {});
        }
        // What that gave too much goes to the nearest pane that is still open.
        const rest = others.find((n) => !closed[n]);
        if (need < 0 && rest !== undefined) sizes[rest] = (sizes[rest] ?? 0) - need;
        else sizes[k] = back - need;
        return { sizes, closed };
      });
      return want;
    };

    /** The sizes the panes have by their CSS alone. */
    const natural = (): Layout => {
      const list = panes();
      const before = list.map((pane) => chosen.get(pane));
      const shut = list.map((pane) => pane.hasAttribute("data-split-closed"));
      for (const pane of list) {
        chosen.set(pane, {});
        write(pane);
        pane.removeAttribute("data-split-closed");
      }
      const { from } = measure();
      list.forEach((pane, k) => {
        chosen.set(pane, before[k] ?? {});
        write(pane);
        pane.toggleAttribute("data-split-closed", shut[k]);
      });
      return from;
    };
    /** Puts one line back to where the CSS has it. */
    const back = (at: number): void => {
      change((from, limits) => {
        const there = sum(natural().sizes.slice(0, at + 1));
        return solve(from, limits, at, there - sum(from.sizes.slice(0, at + 1)));
      });
    };

    const part: Part = {
      root,
      handles,
      vertical,
      take,
      toggle,
      resize(pane, size) {
        const at = panes().indexOf(pane);
        if (at < 0) return;
        change((from, limits) => {
          const to = size === null ? (natural().sizes[at] ?? 0) : length(size);
          const by = to - (from.sizes[at] ?? 0);
          return at < handles().length ? solve(from, limits, at, by) : solve(from, limits, at - 1, -by);
        });
      },
      set(sizes, closed) {
        const last = fluid(panes());
        panes().forEach((pane, k) => {
          const size = sizes[k];
          const shut = closed?.[k] ?? false;
          if (closed) pane.toggleAttribute("data-split-closed", shut);
          if (shut) {
            if (size) kept.set(pane, { size: length(size), room: 0 });
            chosen.set(pane, {});
          } else if (size?.endsWith("fr")) {
            const grow = String(Number.parseFloat(size) * 1000);
            chosen.set(pane, pane === last ? { grow, now: "100%", basis: "0px" } : { grow });
          } else if (size) chosen.set(pane, { now: size });
          write(pane);
        });
        tell();
      },
      read: told,
    };
    parts.set(root, part);
    scope.onDispose(() => {
      parts.delete(root);
      for (const handle of made) handle.remove();
      for (const pane of reached) pane.removeAttribute("tabindex");
    });

    // --- Pointers. Where two lines meet, one hand moves both. ---

    const together = (handle: HTMLElement, x: number, y: number, reach: number): [Part, HTMLElement][] => {
      let top = root;
      for (let up: HTMLElement | null = root; (up = up.parentElement?.closest<HTMLElement>(`.${prefix}split`) ?? null);)
        top = up;
      const found: [Part, HTMLElement][] = [[part, handle]];
      for (const other of top.querySelectorAll<HTMLElement>(`.${cls("handle")}`)) {
        const its = other.parentElement && parts.get(other.parentElement);
        if (!its || other === handle || its.vertical() === vertical() || locked(other)) continue;
        const r = other.getBoundingClientRect();
        if (x > r.left - reach && x < r.right + reach && y > r.top - reach && y < r.bottom + reach)
          found.push([its, other]);
      }
      return found;
    };
    const handleOf = (target: EventTarget | null): HTMLElement | null => {
      const handle = target instanceof Element ? target.closest<HTMLElement>(`.${cls("handle")}`) : null;
      return handle?.parentElement === root && !locked(handle) ? handle : null;
    };
    interface Press {
      readonly id: number;
      readonly x: number;
      readonly y: number;
      moved: boolean;
      readonly lines: [Part, HTMLElement][];
      held: ReturnType<Part["take"]>[];
    }
    let press: Press | null = null;
    let last = { t: 0, at: -1 };
    const release = (canceled: boolean): void => {
      const now = press;
      press = null;
      for (const [, line] of now?.lines ?? []) line.removeAttribute("data-split-held");
      for (const each of now?.held ?? []) {
        if (canceled) each.cancel();
        else each.drop();
      }
    };
    scope.listen(root, "pointerdown", (raw) => {
      const event = raw as PointerEvent;
      const handle = handleOf(event.target);
      if (!handle || event.button || press) return;
      event.preventDefault();
      handle.focus({ preventScroll: true });
      handle.setPointerCapture(event.pointerId);
      const reach = event.pointerType === "mouse" ? 7 : 18;
      press = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        moved: false,
        lines: together(handle, event.clientX, event.clientY, reach),
        held: [],
      };
      for (const [, line] of press.lines) line.setAttribute("data-split-held", "");
    });
    scope.listen(root, "pointermove", (raw) => {
      const event = raw as PointerEvent;
      if (!press) {
        const handle = handleOf(event.target);
        if (handle && event.pointerType === "mouse")
          handle.toggleAttribute("data-split-corner", together(handle, event.clientX, event.clientY, 7).length > 1);
        return;
      }
      if (event.pointerId !== press.id) return;
      const [dx, dy] = [event.clientX - press.x, event.clientY - press.y];
      if (!press.moved && Math.hypot(dx, dy) < SLOP) return;
      if (!press.moved) press.held = press.lines.map(([its, line]) => its.take(line));
      press.moved = true;
      press.lines.forEach(([its], k) => {
        press?.held[k]?.move(its.vertical() ? dy : dx);
      });
    });
    scope.listen(root, "pointerup", (raw) => {
      const event = raw as PointerEvent;
      if (event.pointerId !== press?.id) return;
      const { moved } = press;
      release(false);
      const at = handles().indexOf(handleOf(event.target) as HTMLElement);
      const twice = !moved && last.at === at && event.timeStamp - last.t < TWICE;
      last = moved || twice ? { t: 0, at: -1 } : { t: event.timeStamp, at };
      if (twice && at >= 0) back(at);
    });
    scope.listen(root, "pointercancel", (raw) => {
      if ((raw as PointerEvent).pointerId === press?.id) release(true);
    });

    // --- Keys. ---

    scope.listen(root, "keydown", (raw) => {
      const event = raw as KeyboardEvent;
      const handle = handleOf(event.target);
      if (!handle || event.altKey || event.ctrlKey || event.metaKey) return;
      if (press) {
        if (event.key === "Escape") {
          release(true);
          event.preventDefault();
        }
        return;
      }
      const at = handles().indexOf(handle);
      const down = vertical();
      const [less, more] = down ? ["ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"];
      const by = (event.shiftKey ? 5 : 1) * STEP * sign();
      if (event.key === "Enter") {
        const list = panes();
        const pane = [list[at], list[at + 1]].find((each) => each?.hasAttribute("data-split-closes"));
        if (pane) toggle(pane);
        else back(at);
      } else if (event.key === less || event.key === more)
        change((from, limits) => {
          const move = event.key === more ? by : -by;
          const next = solve(from, limits, at, move);
          // At its least size the next press closes it, and from there the first one opens it.
          if (!same(from, next)) return next;
          const [grows, shrinks] = move > 0 ? [at, at + 1] : [at + 1, at];
          const whom = limits[from.closed[grows] ? grows : shrinks];
          return solve(from, limits, at, Math.sign(move) * (whom?.min ?? 0));
        });
      else if (event.key === "Home" || event.key === "End")
        change((from, limits) => {
          const open = limits.map((each) => ({ ...each, closes: false }));
          return solve(from, open, at, (event.key === "Home" ? -1 : 1) * whole());
        });
      else return;
      event.preventDefault();
    });
    scope.listen(doc, "click", (event) => {
      const button = event.target instanceof Element ? event.target.closest("[data-split-toggle]") : null;
      const pane = button && doc.getElementById(button.getAttribute("data-split-toggle") ?? "");
      if (pane?.parentElement === root) toggle(pane);
    });

    // --- Start, and stay right. ---

    arrange();
    const saved = key ? load(key) : null;
    if (saved?.sizes.length === panes().length) part.set(saved.sizes, saved.closed);
    else {
      // Panes that all have a size in px: the last one takes what is left.
      const last = fluid(panes());
      if (last && !last.hasAttribute("data-split-closed")) {
        chosen.set(last, { grow: "1", now: "100%", basis: "0px" });
        write(last);
      }
      tell();
    }
    const watch = scope.track(
      new MutationObserver((changes) => {
        if (changes.some((each) => each.type === "childList" || each.attributeName === "hidden")) {
          arrange();
          look();
          if (!running && !held) tell();
        }
        // A framework that drew the page anew took the sizes off.
        if (!running && !held) for (const pane of panes()) write(pane);
      }),
    );
    const look = (): void => {
      watch.observe(root, { childList: true, subtree: false });
      for (const pane of panes()) watch.observe(pane, { attributes: true, attributeFilter: ["style", "hidden"] });
    };
    look();
    scope
      .track(
        new ResizeObserver(() => {
          if (!running && !held) fit();
        }),
      )
      .observe(root);
  },
});

function save(key: string, detail: SplitDetail): void {
  try {
    localStorage.setItem(`abgin-split:${key}`, JSON.stringify(detail));
  } catch {
    // No storage in this window.
  }
}
function load(key: string): SplitDetail | null {
  try {
    const value = JSON.parse(localStorage.getItem(`abgin-split:${key}`) ?? "null") as SplitDetail | null;
    return Array.isArray(value?.sizes) && Array.isArray(value.closed) ? value : null;
  } catch {
    return null;
  }
}
