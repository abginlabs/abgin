// Screen: the screens of an app inside one page, as on iPhone. Each `<section class="screen" id="…">` is one screen, and a
// link to `#its-id` opens it. The stylesheet alone shows the screen the address names; this moves between them. A new
// screen slides in from the end side over the one before it, which drifts a little and darkens, and back slides it away
// again. A swipe from the start edge follows the finger back. A link inside a .screen-zoom card grows the card into its
// screen, and the way back shrinks it into the card. Links in a tab bar or a sidebar switch screens with a fade, and with
// reduced motion every change fades. Each history entry keeps the way back and the scroll position, so the back and
// forward buttons, a reload, and a shared link land on the right screen at the right place. Screens inside a `.screen-stack`
// move the same way within it and leave the address and the history alone: the stack itself remembers the way back.

import { readPrefix } from "@abgin/core/config";
import {
  animate,
  createSpring,
  motionScale,
  readSpring,
  velocityOf,
  type PointerSample,
  type Spring,
} from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf, inlineSign } from "./direction.ts";
import type { Root } from "./overlay.ts";

/** State words of a screen while it moves: `moving`, `frozen`, `front`, `behind`, and how: `slide`, `zoom`, `fade`. */
export const SCREEN_ATTRIBUTE = "data-abgin-screen";

/** Detail of the `abgin:screen` event, dispatched on a screen as it opens, before it moves in. */
export interface ScreenDetail {
  /** The link that opened it, or null for the back and forward buttons and a swipe. */
  readonly opener: HTMLElement | null;
  readonly direction: "forward" | "back" | "switch";
}

/** Detail of the `abgin:screen-end` event, dispatched on the screen that shows once a move rests. */
export interface ScreenEndDetail {
  readonly direction: ScreenDetail["direction"];
  /** False when a pull was let go too early, so the screen from before stays. */
  readonly arrived: boolean;
}

/** Where the screens keep their part of `history.state`. */
const KEY = "abginScreen";
const PROGRESS = "--ab-private-screen-progress";
const TOP = "--ab-private-screen-top";
const START = "--ab-private-screen-start";
const SIZE = "--ab-private-screen-size";
/** Width of the start edge where a swipe back can begin, in CSS pixels. */
const EDGE = 24;
/** A swipe starts once the finger went this far sideways, in CSS pixels. */
const SLOP = 10;
/** Release speed in CSS pixels per second that finishes a swipe back, however short. */
const FLICK = 400;
/** When the finger was there: the time of the event, not of the moment it is handled, so a slow frame between the last
 * move and the lift does not look like a finger that stopped. */
const timeOf = (event: Event): number => event.timeStamp || performance.now();
/** Part of a zoom in which the growing screen fades in over its card. */
const ZOOM_FADE = 0.25;

type Direction = ScreenDetail["direction"];
type Kind = "slide" | "zoom" | "fade";

/** What a history entry remembers: the screens from the first to this one, and how far the page was scrolled. */
interface Saved {
  readonly trail: readonly string[];
  readonly scroll: number;
}

interface Zoom {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
  readonly inset: readonly [number, number, number, number];
  readonly radius: number;
}

interface Move {
  readonly from: HTMLElement;
  readonly to: HTMLElement;
  readonly front: HTMLElement;
  readonly behind: HTMLElement;
  readonly kind: Kind;
  readonly direction: Direction;
  /** The progress at which `to` is the screen: 1 when it is in front. */
  readonly end: 0 | 1;
  /** Where the page was scrolled for `from`, to go back there if the move is called off. */
  readonly fromY: number;
  readonly spring: Spring;
  zoom: Zoom | null;
  /** The focus moves when the move arrives, not as it starts: a swipe may be called off. */
  readonly focus: boolean;
  /** What had the focus in `from`, which gets it back if the move is called off. */
  readonly had: HTMLElement | null;
  stop: (() => void) | null;
  /** Runs once the move rests: whether `to` is the screen now. */
  done: ((arrived: boolean) => void) | null;
}

interface Press {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly sign: 1 | -1;
  readonly width: number;
  readonly to: HTMLElement;
  /** The screen before is in the history (a swipe goes back), or only a .screen-back link names it (it replaces). */
  readonly inTrail: boolean;
  readonly samples: PointerSample[];
  move: Move | null;
}

/** The screens of the page, or of one box, and the way back through them. */
interface Stage {
  open(to: HTMLElement, opener: HTMLElement | null): void;
  back(): void;
  redrawn(element: HTMLElement): void;
  popstate(event: PopStateEvent): void;
  pagehide(): void;
  /** Whether a pull back may start here. */
  pointerdown(event: PointerEvent): boolean;
  pointermove(event: PointerEvent): void;
  release(event: PointerEvent): void;
  pulling(): boolean;
  dispose(): void;
}

const controllers = new WeakMap<Document, (to: HTMLElement, opener: HTMLElement | null) => void>();

/** Opens `screen` as a link to it would, from `opener` if given (a .screen-zoom card grows into it). */
export function openScreen(screen: HTMLElement, opener: HTMLElement | null = null): boolean {
  const open = controllers.get(screen.ownerDocument);
  if (!open) return false;
  open(screen, opener);
  return true;
}

const ownState = (state: unknown): Saved | null => {
  const value: unknown = state && typeof state === "object" ? (state as Record<string, unknown>)[KEY] : null;
  if (!value || typeof value !== "object") return null;
  const { trail, scroll } = value as { trail?: unknown; scroll?: unknown };
  if (!Array.isArray(trail)) return null;
  const ids = trail.filter((id): id is string => typeof id === "string");
  if (!ids.length || ids.length !== trail.length) return null;
  return { trail: ids, scroll: typeof scroll === "number" && scroll > 0 ? scroll : 0 };
};

/** Names for the screens of a box that have no id of their own. */
let names = 0;

/** Mount it on a document once; screens that are inserted later need nothing. */
export const screen: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "screen",
  setup(root, scope) {
    const doc = root.ownerDocument ?? root;
    const view = doc.defaultView;
    if (!view) return;
    const history = view.history;
    const prefix = readPrefix(doc.documentElement);
    const selector = `.${prefix}screen`;
    /** The box whose screens stay out of the address, or null for the screens of the page. */
    const boxOf = (element: Element): HTMLElement | null =>
      element.parentElement?.closest<HTMLElement>(`.${prefix}screen-stack`) ?? null;
    const byId = (id: string | undefined): HTMLElement | null => {
      const element = id ? doc.getElementById(id) : null;
      return element?.matches(selector) ? element : null;
    };
    /** The screen a link opens: one in this page, named by the link's fragment. A bare `#id` always means this page,
     * also where a `<base>` or a frame's `srcdoc` would send it elsewhere. */
    const screenOf = (link: Element): HTMLElement | null => {
      if (!(link instanceof HTMLAnchorElement) || !link.hash) return null;
      const here = view.location;
      const same = link.origin === here.origin && link.pathname === here.pathname && link.search === here.search;
      if (!same && !link.getAttribute("href")?.startsWith("#")) return null;
      return byId(decodeURIComponent(link.hash.slice(1)));
    };
    /** The address of a screen: this page's, with its id as the fragment. */
    const address = (id: string): string => `${view.location.href.split("#")[0] ?? ""}#${encodeURIComponent(id)}`;

    const stage = (box: HTMLElement | null): Stage | null => {
      /** The first screen around an element that belongs here, and not to a box inside or around. */
      const own = (element: Element | null | undefined): HTMLElement | null => {
        const found = element?.closest<HTMLElement>(selector) ?? null;
        return !found || boxOf(found) === box ? found : own(found.parentElement);
      };
      const screens = (): HTMLElement[] =>
        [...(box ?? root).querySelectorAll<HTMLElement>(selector)].filter((each) => boxOf(each) === box);
      const fromHash = (): HTMLElement | null =>
        own(doc.getElementById(decodeURIComponent(view.location.hash.slice(1))));
      /** The page scrolls for its screens; each screen of a box scrolls by itself. */
      const scrollOf = (element: HTMLElement): number => (box ? element.scrollTop : view.scrollY);

      const all = screens();
      if (!all.length) return null;
      let saved = box ? null : ownState(history.state);
      let shown: HTMLElement | null =
        byId(saved?.trail[saved.trail.length - 1]) ?? fromHash() ?? all.find((s) => !s.hidden) ?? all[0] ?? null;
      /** Screens this module made focusable, to give back when it unmounts. */
      const focusable = new Set<HTMLElement>();
      const adopt = (element: HTMLElement): void => {
        if (element.hasAttribute(SCREEN_ATTRIBUTE)) return;
        element.setAttribute(SCREEN_ATTRIBUTE, "");
        if (box) element.id ||= `ab-screen-${String(++names)}`;
        if (!element.hasAttribute("tabindex")) {
          element.tabIndex = -1;
          focusable.add(element);
        }
        element.hidden = element !== shown;
      };
      for (const element of all) adopt(element);

      const restoration = history.scrollRestoration;
      if (!box) history.scrollRestoration = "manual";
      const write = (next: Saved, url?: string, push = false): void => {
        if (box) {
          saved = next;
          return;
        }
        const state: unknown = history.state;
        const merged = { ...(state && typeof state === "object" && !Array.isArray(state) ? state : {}), [KEY]: next };
        if (push) history.pushState(merged, "", url);
        else history.replaceState(merged, "", url);
        saved = next;
      };
      if (shown) {
        const id = shown.id;
        write(saved ?? { trail: id ? [id] : [], scroll: view.scrollY });
        if (saved?.scroll) view.scrollTo({ top: saved.scroll, behavior: "instant" });
      }
      /** Scroll positions of the screens that were left, for a swipe back, which shows the one before without the history. */
      const scrolls = new Map<string, number>();
      /** The cards that screens grew from, and the links that opened them, by the id of the screen. */
      const cards = new Map<string, HTMLElement>();
      const openers = new Map<string, HTMLElement>();

      let move: Move | null = null;
      let press: Press | null = null;

      const mark = (element: HTMLElement, words: string): void => {
        element.setAttribute(SCREEN_ATTRIBUTE, words);
      };
      const clear = (element: HTMLElement): void => {
        element.setAttribute(SCREEN_ATTRIBUTE, "");
        for (const name of [PROGRESS, TOP, START, SIZE, "translate", "scale", "clip-path", "opacity"])
          element.style.removeProperty(name);
        if (element.getAttribute("style") === "") element.removeAttribute("style");
      };
      /** Holds a screen where `box` saw it, scrolled as it was, while the page scrolls for another one. */
      const freeze = (element: HTMLElement, box: DOMRect): void => {
        const rtl = directionOf(element) === "rtl";
        element.style.setProperty(TOP, `${String(Math.max(box.top, 0))}px`);
        element.style.setProperty(START, `${String(rtl ? doc.documentElement.clientWidth - box.right : box.left)}px`);
        element.style.setProperty(SIZE, `${String(box.width)}px`);
        mark(element, "frozen");
        element.scrollTo({ top: Math.max(-box.top, 0), behavior: "instant" });
      };

      /** Scales and clips the front screen so that it covers `card` at progress 0 and its own place at 1. */
      const measureZoom = (front: HTMLElement, card: HTMLElement): Zoom | null => {
        const c = card.getBoundingClientRect();
        const f = front.getBoundingClientRect();
        const visibleTop = Math.max(f.top, 0);
        const visible = Math.min(f.bottom, view.innerHeight) - visibleTop;
        if (!(c.width > 0 && c.height > 0 && f.width > 0 && visible > 0)) return null;
        const scale = Math.max(c.width / f.width, c.height / visible);
        const side = (f.width - c.width / scale) / 2;
        const top = visibleTop - f.top;
        const radius = Number.parseFloat(getComputedStyle(card).borderStartStartRadius) || 0;
        return {
          scale,
          x: c.left - f.left - scale * side,
          y: c.top - f.top - scale * top,
          inset: [top, side, f.height - top - c.height / scale, side],
          radius: radius / scale,
        };
      };
      const render = (m: Move, value: number): void => {
        const p = Math.min(1, Math.max(0, value));
        const text = String(Math.round(p * 1e4) / 1e4);
        m.front.style.setProperty(PROGRESS, text);
        m.behind.style.setProperty(PROGRESS, text);
        const z = m.zoom;
        if (!z) return;
        const k = 1 - p;
        const [top, right, bottom, left] = z.inset.map((n) => `${String(n * k)}px`);
        m.front.style.translate = `${String(z.x * k)}px ${String(z.y * k)}px`;
        m.front.style.scale = String(z.scale + (1 - z.scale) * p);
        m.front.style.clipPath = `inset(${top ?? "0"} ${right ?? "0"} ${bottom ?? "0"} ${left ?? "0"} round ${String(z.radius * k)}px)`;
        m.front.style.opacity = String(Math.min(1, p / ZOOM_FADE));
      };

      /** Ends the move on its target and hands the page back: one screen, in the page's flow, at its scroll. */
      const settle = (m: Move): void => {
        m.stop?.();
        m.stop = null;
        if (move === m) move = null;
        const arrived = m.spring.target === m.end;
        const [kept, gone] = arrived ? [m.to, m.from] : [m.from, m.to];
        gone.hidden = true;
        gone.inert = false;
        kept.inert = false;
        clear(gone);
        const frozen = kept.getAttribute(SCREEN_ATTRIBUTE)?.includes("frozen") ?? false;
        clear(kept);
        if (frozen) view.scrollTo({ top: m.fromY, behavior: "instant" });
        shown = kept;
        if (!arrived && press?.move === m) press = null;
        if (m.focus) {
          if (arrived) focus(m);
          else m.had?.focus({ preventScroll: true });
        }
        const done = m.done;
        m.done = null;
        done?.(arrived);
        kept.dispatchEvent(
          new CustomEvent<ScreenEndDetail>("abgin:screen-end", {
            bubbles: true,
            detail: { direction: m.direction, arrived },
          }),
        );
      };
      /** Runs the spring of a move to `target`, from the speed a finger gave it. */
      const run = (m: Move, target: number, velocity = 0): void => {
        const speed = m.kind === "fade" ? 1 : motionScale(m.to);
        m.spring.to(target, { velocity, parameters: readSpring(m.to, m.kind === "fade" ? "snappy" : "smooth") });
        if (speed === 0) m.spring.finish();
        render(m, m.spring.value);
        if (m.spring.settled) {
          settle(m);
          return;
        }
        m.stop ??= animate((dt) => {
          m.spring.step(dt / speed);
          render(m, m.spring.value);
          if (!m.spring.settled) return true;
          m.stop = null;
          settle(m);
          return false;
        });
      };
      const finish = (): void => {
        if (!move) return;
        move.spring.finish();
        render(move, move.spring.value);
        settle(move);
      };

      /** The new screen takes the focus, or, on the way back, the link that opened the screen being left. */
      const focus = (m: Move): void => {
        const opened = m.from.id ? openers.get(m.from.id) : undefined;
        const back = opened && m.to.contains(opened) && m.front === m.from;
        // A box as tall as its screens may have moved in the page: the link comes into view with its focus.
        (back ? opened : m.to).focus({ preventScroll: !(box && back) });
      };
      /** Shows `to` in place of the current screen, with both on the page, ready to move. */
      const begin = (
        to: HTMLElement,
        direction: Direction,
        opener: HTMLElement | null,
        toY: number | null,
        dragging = false,
      ): Move | null => {
        const from = shown;
        if (!from || from === to) return null;
        adopt(to);
        to.dispatchEvent(
          new CustomEvent<ScreenDetail>("abgin:screen", { bubbles: true, detail: { opener, direction } }),
        );
        const fromY = scrollOf(from);
        if (from.id) scrolls.set(from.id, fromY);
        const area = from.getBoundingClientRect();
        const forward = direction === "forward";
        const card = forward
          ? opener?.closest<HTMLElement>(`.${prefix}screen-zoom`)
          : direction === "back"
            ? cards.get(from.id)
            : undefined;
        if (forward && to.id) {
          if (card) cards.set(to.id, card);
          else cards.delete(to.id);
          if (opener) openers.set(to.id, opener);
        }
        const fade = direction === "switch" || (motionScale(to) === 0 && !dragging);
        const back = direction === "back" && !fade;
        const front = back ? from : to;
        const behind = back ? to : from;
        to.hidden = false;
        if (box) to.scrollTo({ top: toY ?? 0, behavior: "instant" });
        else {
          freeze(from, area);
          view.scrollTo({ top: toY ?? Math.min(fromY, area.top + fromY), behavior: "instant" });
        }
        const end = front === to ? 1 : 0;
        const m: Move = {
          from,
          to,
          front,
          behind,
          kind: "slide",
          direction,
          end,
          fromY,
          spring: createSpring({ value: 1 - end }),
          zoom: null,
          focus: dragging,
          had: from.contains(doc.activeElement) ? (doc.activeElement as HTMLElement) : null,
          stop: null,
          done: null,
        };
        // A card grows into its screen if it is on the page where the move starts or ends.
        const zoom =
          !fade && card?.isConnected && (forward ? from : to).contains(card) ? measureZoom(front, card) : null;
        const kind: Kind = fade ? "fade" : zoom ? "zoom" : "slide";
        const moving = { ...m, kind, zoom };
        const held = (element: HTMLElement): string => (element === from && !box ? "frozen " : "");
        mark(front, `${held(front)}moving front ${kind}`);
        mark(behind, `${held(behind)}moving behind ${kind}`);
        render(moving, moving.spring.value);
        if (!dragging) focus(moving);
        from.inert = true;
        move = moving;
        return moving;
      };

      const go = (to: HTMLElement, direction: Direction, opener: HTMLElement | null, toY: number | null): void => {
        const m = begin(to, direction, opener, toY);
        if (m) run(m, m.end);
      };
      /** What a link to `to` does: back to it if it is earlier on the way here, otherwise forward or a switch. */
      const open = (to: HTMLElement, opener: HTMLElement | null): void => {
        finish();
        press = null;
        adopt(to);
        if (!shown || to === shown || !to.id) return;
        const trail = saved?.trail ?? [];
        const earlier = to.id ? trail.lastIndexOf(to.id) : -1;
        if (earlier >= 0 && earlier < trail.length - 1) {
          if (box) {
            saved = { trail: trail.slice(0, earlier + 1), scroll: 0 };
            go(to, "back", null, scrolls.get(to.id) ?? 0);
          } else history.go(earlier - (trail.length - 1));
          return;
        }
        const url = address(to.id);
        write({ trail, scroll: scrollOf(shown) });
        if (opener?.classList.contains(`${prefix}screen-back`)) {
          // A shared link opened this screen, so the one before is not in the history: this one is replaced.
          write({ trail: [to.id], scroll: 0 }, url);
          go(to, "back", opener, 0);
          return;
        }
        const bar = opener?.closest(`.${prefix}tabbar, .${prefix}sidebar`);
        write({ trail: bar ? [to.id] : [...trail, to.id], scroll: 0 }, url, true);
        go(to, bar ? "switch" : "forward", opener, null);
      };
      const popstate = (e: PopStateEvent): void => {
        finish();
        press = null;
        const before = saved;
        const next = ownState(e.state);
        const to = byId(next?.trail[next.trail.length - 1]) ?? fromHash() ?? shown;
        if (!to) return;
        if (next) saved = next;
        else if (to !== shown) saved = { trail: to.id ? [to.id] : [], scroll: 0 };
        if (to === shown) return;
        // Back when the new way here is the start of the old one, forward when it goes on from it, a switch otherwise.
        const starts = (a: Saved | null, b: Saved | null): boolean =>
          !!a && !!b && a.trail.length < b.trail.length && a.trail.every((id, i) => b.trail[i] === id);
        const direction: Direction = starts(next, before) ? "back" : starts(before, next) ? "forward" : "switch";
        const m = begin(to, direction, null, next?.scroll ?? 0);
        if (!m) return;
        // The browser showed the change already (Safari's swipe back): no second animation.
        if (e.hasUAVisualTransition) m.spring.set(m.end);
        run(m, m.end);
      };
      // A reload comes back to the same place.
      const pagehide = (): void => {
        if (saved) write({ trail: saved.trail, scroll: view.scrollY });
      };

      // A swipe from the start edge goes back to the screen before, following the finger.
      // In a box a mouse pulls too: there is no back button of the browser for it.
      const pointerdown = (e: PointerEvent): boolean => {
        const from = shown;
        if (move || press || (e.pointerType === "mouse" && (!box || e.button)) || !e.isPrimary || !from) return false;
        if (!(e.target instanceof Node) || !from.contains(e.target)) return false;
        const area = from.getBoundingClientRect();
        const sign = inlineSign(directionOf(from));
        const edge = sign === 1 ? e.clientX - area.left : area.right - e.clientX;
        if (edge < 0 || edge > EDGE) return false;
        const trail = saved?.trail ?? [];
        let to = byId(trail[trail.length - 2]);
        const inTrail = to !== null;
        if (!to) {
          const link = from.querySelector(`a.${prefix}screen-back`);
          to = link ? screenOf(link) : null;
        }
        if (!to?.id || to === from) return false;
        press = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          sign,
          width: area.width,
          to,
          inTrail,
          samples: [],
          move: null,
        };
        return true;
      };
      const pointermove = (e: PointerEvent): void => {
        const p = press;
        if (!p || e.pointerId !== p.id) return;
        const dx = (e.clientX - p.x) * p.sign;
        const dy = e.clientY - p.y;
        if (!p.move) {
          if (Math.abs(dy) > SLOP && Math.abs(dy) > Math.abs(dx)) press = null;
          if (!press || dx < SLOP) return;
          p.move = begin(p.to, "back", null, p.to.id ? (scrolls.get(p.to.id) ?? 0) : 0, true);
          if (!p.move) {
            press = null;
            return;
          }
        }
        p.samples.push({ t: timeOf(e), x: e.clientX, y: e.clientY });
        if (p.samples.length > 8) p.samples.shift();
        const m = p.move;
        m.spring.set(m.end === 0 ? 1 - dx / p.width : dx / p.width);
        render(m, m.spring.value);
      };
      const release = (e: PointerEvent): void => {
        const p = press;
        if (!p || e.pointerId !== p.id) return;
        press = null;
        const m = p.move;
        if (!m) return;
        const [vx] = velocityOf(p.samples, timeOf(e));
        const v = vx * p.sign;
        const arrive = e.type === "pointerup" && (v > FLICK || (v > -FLICK && Math.abs(m.spring.value - m.end) < 0.5));
        m.done = (arrived) => {
          if (!arrived) return;
          if (p.inTrail && box) write({ trail: saved?.trail.slice(0, -1) ?? [], scroll: 0 });
          else if (p.inTrail) {
            // The screen shows already; the history catches up, and the popstate that follows finds it in place.
            history.back();
          } else write({ trail: [p.to.id], scroll: view.scrollY }, address(p.to.id));
        };
        run(m, arrive ? m.end : 1 - m.end, (m.end === 0 ? -v : v) / p.width);
      };
      return {
        open,
        /** A server drew this screen anew and took its mark and its place in the row away. */
        redrawn(element: HTMLElement) {
          finish();
          adopt(element);
        },
        popstate,
        pagehide,
        pointerdown,
        pointermove,
        release,
        /** What a back button does that names no screen. */
        back() {
          const before = byId(saved?.trail.at(-2));
          if (before) open(before, null);
        },
        pulling: () => press !== null,
        dispose() {
          finish();
          if (!box) history.scrollRestoration = restoration;
          for (const element of screens()) {
            element.removeAttribute(SCREEN_ATTRIBUTE);
            element.inert = false;
            // The stylesheet picks the screen again, by the address.
            element.hidden = false;
            if (focusable.has(element)) element.removeAttribute("tabindex");
          }
        },
      };
    };

    const stages = new Map<HTMLElement | null, Stage>();
    /** The page or a box, ready to move: one that comes later is found the first time someone uses it. */
    const stageOf = (box: HTMLElement | null): Stage | null => {
      const known = stages.get(box) ?? stage(box);
      if (known) stages.set(box, known);
      for (const each of stages.keys()) if (each && !each.isConnected) stages.delete(each);
      return known;
    };
    stageOf(null);
    // Livewire, Turbo and htmx draw a page anew in place, without what a script wrote: then every screen would show.
    scope
      .track(
        new MutationObserver((records) => {
          for (const { target } of records) {
            const element = target as HTMLElement;
            if (element.matches(selector) && !element.hasAttribute(SCREEN_ATTRIBUTE))
              stages.get(boxOf(element))?.redrawn(element);
          }
        }),
      )
      .observe(root, { subtree: true, attributeFilter: [SCREEN_ATTRIBUTE] });

    const open = (to: HTMLElement, opener: HTMLElement | null): void => {
      stageOf(boxOf(to))?.open(to, opener);
    };
    controllers.set(doc, open);
    scope.onDispose(() => {
      if (controllers.get(doc) === open) controllers.delete(doc);
      for (const each of stages.values()) each.dispose();
    });

    scope.listen(root, "click", (event) => {
      const e = event as MouseEvent;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest(`a[href], button.${prefix}screen-back`) : null;
      if (!link) return;
      if (!(link instanceof HTMLAnchorElement)) {
        stageOf(boxOf(link))?.back();
        return;
      }
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const to = screenOf(link);
      if (!to) return;
      e.preventDefault();
      open(to, link);
    });
    scope.listen(view, "popstate", (event) => {
      stages.get(null)?.popstate(event as PopStateEvent);
    });
    scope.listen(view, "pagehide", () => {
      stages.get(null)?.pagehide();
    });
    scope.listen(
      root,
      "pointerdown",
      (event) => {
        // The innermost box that has a way back takes the pull.
        let at = event.target instanceof Element ? boxOf(event.target) : null;
        while (!stageOf(at)?.pointerdown(event as PointerEvent) && at) at = boxOf(at);
      },
      { passive: true },
    );
    for (const type of ["pointermove", "pointerup", "pointercancel"] as const)
      scope.listen(
        doc,
        type,
        (event) => {
          for (const each of stages.values()) each[type === "pointermove" ? type : "release"](event as PointerEvent);
        },
        { passive: true },
      );
    // A mouse at the edge pulls the screen, not the words or the link under it.
    for (const type of ["selectstart", "dragstart"])
      scope.listen(root, type, (event) => {
        if ([...stages.values()].some((each) => each.pulling())) event.preventDefault();
      });
  },
});
