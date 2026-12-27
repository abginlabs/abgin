// Tour: lights up one part of the page after another and explains it. The steps are HTML, one element each, so any
// framework can write them; this adds the light and the buttons, and moves them. The light is one hole in a shade. It is
// measured from its part in every frame, so it stays on a part that scrolls, grows or moves; what a spring moves is only
// the distance that is left.

import type { Scope } from "@abgin/core/lifecycle";
import { advance, motionScale, springFromResponse, type SpringParameters } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";
import { tabbable } from "./focus.ts";
import { computePosition, parsePlacement } from "./position.ts";

/** What `abgin:tour` tells: a step is shown, or the tour is over. `done` when people saw the last step. */
export interface TourDetail {
  readonly step: number;
  readonly total: number;
  readonly open: boolean;
  readonly done: boolean;
}
/** A step for `startTour`, for those who would rather write a list than HTML. */
export interface TourStep {
  /** The part of the page, as a selector. Without it the card stands in the middle. */
  readonly for?: string;
  readonly title: string;
  readonly text?: string;
  /** `block-end center` and the like, as for a popover. */
  readonly placement?: string;
  /** Goes on when this happens on the part, such as `click`. */
  readonly next?: string;
}

type Four = [number, number, number, number];
/** The four edges, left, top, right, bottom, or the four corners from the top left. */
const SIDES = [0, 1, 2, 3] as const;
type Side = (typeof SIDES)[number];
const four = <T = number>(fill: (i: Side) => T): [T, T, T, T] => [fill(0), fill(1), fill(2), fill(3)];
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const between = (t: number, from: number, to: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
const soft = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const outBack = (t: number): number => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

const GLIDE = springFromResponse(0.55, 0.86);
const FRONT = springFromResponse(0.34, 0.8);
const TAIL = springFromResponse(0.85, 0.82);
/** How long the flights take that follow a clock, in seconds. */
const FLIGHTS: Readonly<Record<string, number>> = { iris: 0.75, comet: 0.95, fade: 0.5 };
/** The air between the light and the card, and between the card and the window. */
const GAP = 14;
const EDGE = 12;
const PLACE = "abgin-tour";

/** Whether it stays where it is while the page scrolls. */
const pinned = (part: Element | null): boolean =>
  !!part && (getComputedStyle(part).position === "fixed" || pinned(part.parentElement));

interface Guide {
  start(step?: number): void;
  end(): void;
}
const guides = new WeakMap<Element, Guide>();

const store = (kind: "sessionStorage" | "localStorage", key: string, value?: string | null): string | null => {
  try {
    if (value === null) window[kind].removeItem(key);
    else if (value !== undefined) window[kind].setItem(key, value);
    return window[kind].getItem(key);
  } catch {
    // Storage is off: nothing is remembered.
    return null;
  }
};

/** Mount it on the `tour`, or let `@abgin/ui/auto` do it. */
export const tour: Behavior = /* @__PURE__ */ defineBehavior({
  name: "tour",
  setup(card: HTMLElement, scope: Scope) {
    const doc = card.ownerDocument;
    const root = doc.documentElement;
    const view = doc.defaultView;
    if (!view) return;
    const steps = (): HTMLElement[] => [
      ...card.querySelectorAll<HTMLElement>(":scope > :not(.tour-foot, .tour-close)"),
    ];
    const say = (name: string, fallback: string): string => card.getAttribute(name) ?? fallback;
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] => {
      const part = doc.createElement(tag);
      part.className = cls;
      return part;
    };

    const light = make("div", "tour-light");
    const shade = make("div", "tour-shade");
    const ring = make("div", "tour-ring");
    light.popover = "manual";
    light.setAttribute("aria-hidden", "true");
    const comet = Array.from({ length: 16 }, () => doc.createElement("i"));
    light.append(shade, ring, ...comet);

    const foot = make("div", "tour-foot");
    const count = make("span", "tour-count");
    const button = (go: string, label: string, cls: string): HTMLButtonElement => {
      const made = make("button", `btn btn-sm ${cls}`);
      made.type = "button";
      made.dataset["tourGo"] = go;
      made.textContent = label;
      return made;
    };
    const back = button("back", say("data-label-back", "Back"), "btn-ghost");
    const next = button("next", "", "btn-primary");
    const close = button("end", "", "btn-ghost btn-circle tour-close");
    close.setAttribute("aria-label", say("data-label-end", "End the tour"));
    const dots = make("span", "tour-count");
    dots.setAttribute("aria-hidden", "true");
    foot.append(dots, count, back, next);

    let at = -1;
    let run: Scope | null = null;
    let step: Scope | null = null;
    let part: HTMLElement | null = null;
    let from: HTMLElement | null = null;

    // What is on the screen now, what is left to go, and how fast it goes.
    let shown = four(() => 0);
    let round = four(() => 0);
    let left = four(() => 0);
    let speed = four(() => 0);
    let springs = four<SpringParameters>(() => GLIDE);
    let corner = four(() => 0);
    let flight: { kind: string; time: number; edges: Four; round: Four } | null = null;
    let place: [number, number] = [0, 0];
    let way: [number, number, number, number] = [0, 0, 0, 0];
    let last = 0;
    let landed = false;
    let drawn = "";
    let dock: "" | "top" | "bottom" = "";

    const travel = (): string =>
      motionScale(root)
        ? getComputedStyle(card).getPropertyValue("--ab-private-tour-travel").trim() || "glide"
        : "fade";

    /** The edges of the part with some air, and its corners. */
    const goal = (): { edges: Four; round: Four } => {
      const [w, h] = [root.clientWidth, view.innerHeight];
      if (!part?.isConnected) return { edges: [w / 2, h / 2, w / 2, h / 2], round: four(() => 0) };
      const air = Number(steps()[at]?.dataset["tourAir"] ?? 8);
      const box = part.getBoundingClientRect();
      const style = getComputedStyle(part);
      const size = Math.min(box.width, box.height) / 2;
      // Beside a card at the edge the light ends before the card.
      const taken = dock ? card.offsetHeight + EDGE + GAP : 6;
      const radius = (name: string): number => {
        const value = style.getPropertyValue(`border-${name}-radius`);
        const px = (Number.parseFloat(value) || 0) * (value.includes("%") ? box.width / 100 : 1);
        return Math.min(px, size) + air;
      };
      return {
        edges: [
          Math.max(6, box.left - air),
          Math.max(dock === "top" ? taken : 6, box.top - air),
          Math.min(w - 6, box.right + air),
          Math.min(h - (dock === "bottom" ? taken : 6), box.bottom + air),
        ],
        round: [radius("top-left"), radius("top-right"), radius("bottom-right"), radius("bottom-left")],
      };
    };

    const draw = (): void => {
      const [l, t, r0, b0] = shown;
      const [r, b] = [Math.max(l, r0), Math.max(t, b0)];
      const most = Math.min(r - l, b - t) / 2;
      const [a, c, d, e] = round.map((value) => Math.max(0, Math.min(value, most))) as Four;
      const arc = (size: number, x: number, y: number): string => `A${size} ${size} 0 0 1 ${x} ${y}`;
      const hole =
        `path(evenodd,"M0 0H${view.innerWidth}V${view.innerHeight}H0Z` +
        (most > 0
          ? `M${l + a} ${t}H${r - c}${arc(c, r, t + c)}V${b - d}${arc(d, r - d, b)}H${l + e}${arc(e, l, b - e)}V${t + a}${arc(a, l + a, t)}Z`
          : "") +
        `")`;
      if (hole === drawn) return;
      drawn = hole;
      shade.style.clipPath = hole;
      ring.style.cssText = `translate:${l}px ${t}px;width:${r - l}px;height:${b - t}px;border-radius:${a}px ${c}px ${d}px ${e}px`;
    };

    const seat = (edges: Four): [number, number] => {
      const [w, h] = [root.clientWidth, view.innerHeight];
      const [cw, ch] = [card.offsetWidth, card.offsetHeight];
      if (!part) return [(w - cw) / 2, (h - ch) / 2];
      if (dock) return [(w - cw) / 2, dock === "top" ? EDGE : h - ch - EDGE];
      const [l, t, r, b] = edges;
      const spot = computePosition({
        anchor: { left: l, top: t, width: r - l, height: b - t },
        floating: { width: cw, height: ch },
        viewport: { left: 0, top: 0, width: w, height: h },
        placement: parsePlacement(steps()[at]?.dataset["placement"] ?? null, { side: "block-end", align: "center" }),
        direction: directionOf(card),
        offset: GAP,
        padding: EDGE,
      });
      return [spot.x, spot.y];
    };

    const frame = (now: number): void => {
      if (!run) return;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      const to = goal();
      let still = true;
      if (flight) {
        flight.time += dt / (FLIGHTS[flight.kind] ?? 1);
        fly(flight, to);
        still = false;
        if (flight.time >= 1) {
          flight = null;
          left = four(() => 0);
          corner = four(() => 0);
          speed = four(() => 0);
        }
      } else {
        for (const i of SIDES) {
          const [x, v] = advance(left[i], speed[i], springs[i], dt);
          left[i] = x;
          speed[i] = v;
          corner[i] *= Math.exp(-dt * 9);
          if (Math.abs(x) > 0.4 || Math.abs(v) > 4) still = false;
        }
        shown = four((i) => to.edges[i] + left[i]);
        round = four((i) => to.round[i] + corner[i]);
      }
      draw();
      const [x, y] = seat(to.edges);
      const [cx, vx] = advance(way[0], way[2], GLIDE, dt);
      const [cy, vy] = advance(way[1], way[3], GLIDE, dt);
      way = [cx, cy, vx, vy];
      place = [x + cx, y + cy];
      card.style.translate = `${place[0]}px ${place[1]}px`;
      if (still && !landed && part) {
        landed = true;
        light.dataset["landed"] = "";
      }
      view.requestAnimationFrame(frame);
    };

    /** The flights that follow a clock: `time` goes from 0 to 1. */
    const fly = (
      now: { kind: string; time: number; edges: Four; round: Four },
      to: { edges: Four; round: Four },
    ): void => {
      const t = Math.min(1, now.time);
      const middle = ([l, a, r, b]: Four): [number, number] => [(l + r) / 2, (a + b) / 2];
      const [ax, ay] = middle(now.edges);
      const [bx, by] = middle(to.edges);
      const grown = (edges: Four, rounds: Four, x: number, y: number, part: number, dot: number): void => {
        const [hw, hh] = [(edges[2] - edges[0]) / 2, (edges[3] - edges[1]) / 2];
        const [w, h] = [Math.max(0, mix(dot, hw, part)), Math.max(0, mix(dot, hh, part))];
        shown = [x - w, y - h, x + w, y + h];
        round = four((i) => mix(Math.min(w, h), rounds[i], Math.min(1, Math.max(0, part)) ** 2));
      };
      if (now.kind === "fade") {
        const there = t > 0.45;
        light.toggleAttribute("data-dim", t < 0.5);
        if (there) [shown, round] = [to.edges, to.round];
      } else if (now.kind === "iris") {
        if (t < 0.42) grown(now.edges, now.round, ax, ay, 1 - soft(between(t, 0, 0.42)), 0);
        else grown(to.edges, to.round, bx, by, outBack(between(t, 0.46, 1)), 0);
      } else {
        // The comet: the light shrinks to a dot, flies in a curve, and opens where it lands.
        const lift = Math.min(160, Math.hypot(bx - ax, by - ay) * 0.35);
        const spot = (time: number): [number, number] => {
          const f = soft(between(time, 0.2, 0.68));
          return [mix(ax, bx, f), mix(ay, by, f) - Math.sin(Math.PI * f) * lift];
        };
        const [x, y] = spot(t);
        light.toggleAttribute("data-flies", t > 0.2 && t < 0.64);
        if (t < 0.24) grown(now.edges, now.round, ax, ay, 1 - soft(between(t, 0, 0.24)), 9);
        else if (t < 0.66) grown(to.edges, to.round, x, y, 0, 9);
        else grown(to.edges, to.round, x, y, outBack(between(t, 0.66, 1)), 9);
        comet.forEach((dot, i) => {
          const [dx, dy] = spot(t - i * 0.009);
          const on = Math.min(between(t, 0.16, 0.26), 1 - between(t, 0.64, 0.74));
          dot.style.cssText = `translate:calc(${dx}px - 50%) calc(${dy}px - 50%);scale:${1 - i * 0.055};opacity:${on * (1 - i / 16)}`;
        });
      }
    };

    const tell = (open: boolean, done = false): void => {
      card.dispatchEvent(
        new CustomEvent<TourDetail>("abgin:tour", {
          bubbles: true,
          detail: { step: at + 1, total: steps().length, open, done },
        }),
      );
    };

    /** The part of a step, as soon as it is on the page; nothing after two seconds. */
    const find = async (section: HTMLElement, own: Scope): Promise<HTMLElement | null> => {
      const selector = section.dataset["tourFor"];
      if (!selector) return null;
      const until = performance.now() + Number(section.dataset["tourWait"] ?? 2000);
      while (!own.disposed) {
        const found = doc.querySelector<HTMLElement>(selector);
        if (found?.getClientRects().length) return found;
        if (performance.now() > until) return null;
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      return null;
    };

    const go = async (index: number, dir = 1): Promise<void> => {
      const all = steps();
      const section = all[index];
      if (!run) return;
      if (!section) {
        // Before the first there is nothing: the step that was shown stays.
        if (index < 0) void go(at);
        else end(true);
        return;
      }
      step?.dispose();
      const own = (step = run.child());
      // A step on another page: people come there, and the tour goes on.
      const page = section.dataset["tourPage"];
      if (page && new URL(page, doc.baseURI).pathname !== view.location.pathname) {
        store("sessionStorage", PLACE, `${card.id} ${index}`);
        view.location.assign(page);
        return;
      }
      const found = await find(section, own);
      if (own.disposed) return;
      if (!found && section.dataset["tourFor"]) {
        void go(index + dir, dir);
        return;
      }
      const first = at < 0;
      at = index;
      part = found;
      show(section, all, own, first, dir);
    };

    const show = (section: HTMLElement, all: HTMLElement[], own: Scope, first: boolean, dir: number): void => {
      const before = place;
      const kind = travel();
      landed = false;
      light.toggleAttribute("data-dim", false);
      light.toggleAttribute("data-flies", false);
      delete light.dataset["landed"];
      light.toggleAttribute("data-none", !part);
      // The words and the buttons.
      const change = (): void => {
        const height = card.offsetHeight;
        all.forEach((other) => (other.hidden = other !== section));
        const title = section.querySelector("h1,h2,h3,h4,h5,h6");
        if (title) {
          title.id ||= `${card.id || "tour"}-title-${at}`;
          card.setAttribute("aria-labelledby", title.id);
        }
        card.style.setProperty("--ab-private-tour-way", String(dir));
        card.style.setProperty("--ab-private-tour-done", String((at + 1) / all.length));
        card.dataset["step"] = String(at + 1);
        count.textContent = say("data-label-count", "{step} of {total}")
          .replace("{step}", String(at + 1))
          .replace("{total}", String(all.length));
        // The dots are for the eyes; the words stay for a screen reader.
        if (dots.childElementCount !== all.length) dots.replaceChildren(...all.map(() => doc.createElement("i")));
        [...dots.children].forEach((dot, i) => dot.toggleAttribute("data-on", i === at));
        back.hidden = at === 0;
        next.textContent = at === all.length - 1 ? say("data-label-done", "Done") : say("data-label-next", "Next");
        next.className = `btn btn-sm ${section.dataset["tourNext"] ? "btn-ghost" : "btn-primary"}`;
        if (!first && kind !== "fade" && height !== card.offsetHeight)
          card.animate(
            [height, card.offsetHeight].map((size) => ({ blockSize: `${size}px`, overflow: "clip" })),
            { duration: 260, easing: "ease-out" },
          );
      };
      /** Where the card has room, and the part in what is left of the window. */
      const settle = (): void => {
        dock = "";
        if (part) {
          const [w, h] = [root.clientWidth, view.innerHeight];
          const [cw, ch] = [card.offsetWidth + GAP + EDGE, card.offsetHeight + GAP + EDGE];
          const box = part.getBoundingClientRect();
          if (w < 640 || (box.height + ch > h && box.width + cw > w)) {
            // At the bottom, or at the top when the part can't come up far enough: the end of a page, a bar of an app.
            const up = box.bottom - (h - ch);
            const more = pinned(part) ? 0 : root.scrollHeight - view.scrollY - h;
            dock = box.height + ch < h && up > more ? "top" : "bottom";
          }
          const [top, bottom] = [dock === "top" ? ch : 0, dock === "bottom" ? ch : 0];
          const room = dock ? 20 : 90;
          if (box.top < top + room || box.bottom > h - bottom - room || box.left < 0 || box.right > w) {
            const before = root.style.scrollPadding;
            root.style.scrollPadding = `${top + 20}px 0 ${bottom + 20}px`;
            part.scrollIntoView({
              block: box.height + top + bottom + 40 > h ? "start" : "center",
              inline: "nearest",
              behavior: motionScale(root) ? "smooth" : "instant",
            });
            root.style.scrollPadding = before;
          }
        }
        card.toggleAttribute("data-docked", !!dock);
      };
      const doing = section.dataset["tourNext"];
      const free = !!part && (!!doing || section.hasAttribute("data-tour-free"));
      light.toggleAttribute("data-free", free);
      // While people may use the part, a screen reader has to reach it too.
      card.setAttribute("aria-modal", String(!free));
      if (doing && part) own.listen(part, doing, () => void go(at + 1), { once: true });

      if (first) {
        change();
        light.dataset["off"] = "";
        light.showPopover();
        card.showPopover();
        settle();
        const to = goal();
        light.getBoundingClientRect();
        delete light.dataset["off"];
        // The light closes in from the whole window.
        const [w, h] = [root.clientWidth, view.innerHeight];
        shown = motionScale(root) && part ? [0, 0, w, h] : [...to.edges];
        round = four(() => 0);
        springs = four<SpringParameters>(() => GLIDE);
        left = four((i) => shown[i] - to.edges[i]);
        corner = four((i) => round[i] - to.round[i]);
        way = [0, 0, 0, 0];
        last = 0;
        view.requestAnimationFrame(frame);
      } else if (kind === "glide" || kind === "liquid") {
        change();
        settle();
        const to = goal();
        const seated = seat(to.edges);
        left = four((i) => shown[i] - to.edges[i]);
        corner = four((i) => round[i] - to.round[i]);
        flight = null;
        // A drop: the edge in front runs ahead, and the one behind is pulled after it.
        if (kind === "liquid")
          springs = four<SpringParameters>((i) => ((i < 2 ? left[i] > 0 : left[i] < 0) ? FRONT : TAIL));
        else springs = four<SpringParameters>(() => GLIDE);
        way = [before[0] - seated[0], before[1] - seated[1], 0, 0];
      } else {
        settle();
        flight = { kind, time: 0, edges: [...shown], round: [...round] };
        card.dataset["away"] = "";
        way = [0, 0, 0, 0];
        const away = setTimeout(
          () => {
            change();
            delete card.dataset["away"];
          },
          (FLIGHTS[kind] ?? 0.5) * (kind === "fade" ? 450 : 620),
        );
        own.onDispose(() => {
          clearTimeout(away);
          delete card.dataset["away"];
        });
      }
      next.focus({ preventScroll: true });
      // The focus stays on the button, so the words of the next steps are read as they change.
      if (first)
        setTimeout(() => {
          card.setAttribute("aria-live", "polite");
        }, 500);
      tell(true);
    };

    const start = (index = 0, opener = doc.activeElement): void => {
      if (run) return;
      from = opener as HTMLElement | null;
      run = scope.child();
      at = -1;
      // The light looks as the card says.
      const look = getComputedStyle(card);
      for (const name of ["--ab-tour-color", "--ab-tour-shade"])
        light.style.setProperty(name, look.getPropertyValue(name));
      shade.style.backdropFilter = look.getPropertyValue("--ab-tour-filter");
      card.after(light);
      if (!card.querySelector(":scope > .tour-foot")) card.append(foot, close);
      card.setAttribute("role", "dialog");
      run.listen(card, "click", (event) => {
        const wish = (event.target as Element).closest<HTMLElement>("[data-tour-go]")?.dataset["tourGo"];
        if (wish === "next") void go(at + 1);
        else if (wish === "back") void go(at - 1, -1);
        else if (wish === "end") end();
        else if (wish) void go(Number(wish) - 1);
      });
      run.listen(
        doc,
        "keydown",
        (e) => {
          const event = e as KeyboardEvent;
          const forward = directionOf(card) === "rtl" ? "ArrowLeft" : "ArrowRight";
          const typing = (event.target as Element).matches("input, textarea, select, [contenteditable]");
          if (event.key === "Escape") end();
          else if (event.key === "Tab") {
            const stops = [...tabbable(card)];
            if (part && light.hasAttribute("data-free")) stops.push(...(part.tabIndex >= 0 ? [part] : tabbable(part)));
            const now = stops.indexOf(doc.activeElement as HTMLElement);
            stops[(now + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
          } else if (!typing && (event.key === "ArrowRight" || event.key === "ArrowLeft"))
            if (event.key === forward) {
              if (at < steps().length - 1) void go(at + 1);
            } else if (at > 0) void go(at - 1, -1);
            else return;
          else return;
          event.preventDefault();
          event.stopPropagation();
        },
        { capture: true },
      );
      void go(index);
    };

    const end = (done = false): void => {
      if (!run) return;
      tell(false, done);
      if (card.id) store("localStorage", `${PLACE}-${card.id}`, "seen");
      step?.dispose();
      run.dispose();
      run = null;
      part = null;
      flight = null;
      light.dataset["off"] = "";
      if (card.matches(":popover-open")) card.hidePopover();
      setTimeout(() => {
        if (run) return;
        if (light.isConnected && light.matches(":popover-open")) light.hidePopover();
        light.remove();
        delete card.dataset["step"];
        card.removeAttribute("aria-live");
      }, 260);
      from?.focus({ preventScroll: true });
    };

    guides.set(card, { start, end });
    scope.listen(doc, "click", (event) => {
      const wish = (event.target as Element).closest<HTMLElement>("[data-tour-start]");
      if (wish && wish.dataset["tourStart"] === card.id) start(0, wish);
    });
    const kept = store("sessionStorage", PLACE)?.split(" ");
    if (kept && kept[0] === card.id) {
      store("sessionStorage", PLACE, null);
      start(Number(kept[1]));
    } else if (card.hasAttribute("data-tour-auto") && !store("localStorage", `${PLACE}-${card.id}`)) start();
    scope.onDispose(() => {
      end();
      light.remove();
      foot.remove();
      close.remove();
      guides.delete(card);
    });
  },
});

/** Starts a tour of the page, at a step if you name one (from 1). */
export function tourStart(card: HTMLElement, step = 1): void {
  tour.mount(card);
  guides.get(card)?.start(step - 1);
}
/** Ends it. */
export function tourEnd(card: HTMLElement): void {
  guides.get(card)?.end();
}
/** A tour from a list, without HTML. `look` is for the classes, such as `tour-liquid tour-blur`. Gives back its element. */
export function startTour(list: readonly TourStep[], look = ""): HTMLElement {
  const card = document.createElement("div");
  card.className = `tour ${look}`.trim();
  card.popover = "manual";
  for (const { for: part, title, text, placement, next } of list) {
    const section = document.createElement("div");
    const head = document.createElement("h3");
    head.textContent = title;
    section.append(head);
    if (text) {
      const words = document.createElement("p");
      words.textContent = text;
      section.append(words);
    }
    if (part) section.dataset["tourFor"] = part;
    if (placement) section.dataset["placement"] = placement;
    if (next) section.dataset["tourNext"] = next;
    card.append(section);
  }
  document.body.append(card);
  card.addEventListener("abgin:tour", (event) => {
    // It was made for this one time.
    if (!(event as CustomEvent<TourDetail>).detail.open)
      setTimeout(() => {
        tour.unmount(card);
        card.remove();
      }, 500);
  });
  tourStart(card);
  return card;
}
