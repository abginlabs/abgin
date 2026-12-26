// Where the pictures of a taste go. It finds the panels, the bars, the main button and the hero, measures them, and draws
// what has to fit their size: grass along the top of a panel, a branch under a bar, a landscape at the foot of a hero.
// What needs no measuring is in places.css.

import type { Scope } from "@abgin/core/lifecycle";
import { createFrameScheduler } from "@abgin/core/scheduler";
import { covers } from "./air.ts";
import type { Cover, Look } from "./cover.ts";
import type { Picture, Taste } from "./index.ts";
import { namesOf } from "./names.ts";
import { cornerPower, edgeLine, hillAt, hillLine, path, seeded, type Point } from "./shape.ts";

/** Measures and draws again in the next frame: after changes that concern it, or without any, in any case. */
export type Redraw = (changes?: readonly MutationRecord[]) => void;

/** Puts the pictures of a taste on a page, for as long as the scope lives. `drawn` holds its drawings. */
export type Dress = (taste: Taste, scope: Scope, drawn: CSSStyleSheet) => Redraw;

const OFF = "data-taste";
const EDGE = "data-taste-edge";
const GARLAND = "data-taste-garland";
const SITTER = "data-taste-sitter";
const LEAD = "data-taste-lead";
const SCENE = "data-taste-scene";

/** Not in something that floats, and not where a color warns. */
const calmOnly = (part: string): string =>
  `${part}:not(${part}-error, ${part}-warning, .stack *, dialog *, [popover]:not(.shell-sidebar) *)`;
/** Not a card in a card, or one that carries a message. */
const CARD = `${calmOnly(".card")}:not(.card .card, .card-success, .card-info)`;

/** What has an edge, how large it is drawn there, and from what width on: small parts stay calm. */
const EDGES: readonly (readonly [parts: string, size: number, from: number])[] = [
  [CARD, 1, 120],
  [`${calmOnly(".stat")}:not(.stat-plain)`, 0.6, 120],
  [calmOnly(".tile"), 0.5, 64],
  [calmOnly(".countdown-value"), 0.42, 32],
  [".tabbar", 0.5, 64],
  [".footer", 0.8, 120],
];
const BARS = ".navbar, .appbar";
const HERO = ".hero:not(.hero-cover)";
const EMPTY = ".empty-state";
const MAIN = ".btn-primary:not(:disabled, [aria-disabled='true'], [aria-busy='true'])";

/** The four styles that can be baked into a page (docs/STYLES.md, "fixed"), by the names of their own values. */
const BAKED = { nm: "neumorphism", cl: "clay", jl: "jelly", sk: "skeuo" };

/** The size of a drawing around a panel, in sixteenths of a rem, as places.css has it. */
const ABOVE = 32;
const BESIDE = 14;
const HIGH = 96;

/** How often the grass differs from one panel to the next before it repeats. */
const KINDS = 4;

const dataUrl = (svg: string): string => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const number = (value: string): number => Number.parseFloat(value) || 0;
const clamp = (low: number, value: number, high: number): number => Math.max(low, Math.min(high, value));

/** Whether an element has words of its own, and not only in its children. */
const hasWords = (element: Element): boolean =>
  [...element.childNodes].some((node) => node.nodeType === 3 && node.nodeValue?.trim());

export const dress: Dress = (taste, scope, drawn) => {
  const doc = document;
  const root = doc.documentElement;
  const view = doc.defaultView as Window & typeof globalThis;
  const names = namesOf(root);
  const off = names(OFF);
  const styled = names("data-style");
  const card = names(CARD);
  /** Whatever this measures: a change in one of them, or a new one, asks for a new look. */
  const parts = names([...EDGES.map(([one]) => one), BARS, HERO, EMPTY].join(", "));
  const frames = createFrameScheduler();
  scope.onDispose(() => {
    frames.dispose();
  });
  /** The rule of each drawing on the page, by the value of its attribute. */
  const rules = new Map<string, CSSRule>();
  const kinds = new WeakMap<Element, number>();
  let count = 0;

  const free = (element: Element): boolean => !element.closest(`[${off}="off"]`);
  const all = (selector: string): HTMLElement[] =>
    [...doc.querySelectorAll<HTMLElement>(names(selector))].filter((el) => free(el) && el.offsetWidth > 0);
  const is = (element: Element, selector: string): boolean => element.matches(names(selector));
  const set = (element: Element, name: string, value: string): void => {
    if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  };
  const only = (name: string, wanted: ReadonlySet<Element>): void => {
    for (const element of doc.querySelectorAll(`[${name}]`)) if (!wanted.has(element)) element.removeAttribute(name);
  };
  const add = (css: string): CSSRule => {
    const at = drawn.insertRule(`@layer abgin.taste{${css}}`, drawn.cssRules.length);
    return drawn.cssRules[at] as CSSRule;
  };
  /** Adds a drawing once, however many parts wear it. */
  const rule = (attribute: string, key: string, css: () => string): void => {
    const id = `${attribute}="${key}"`;
    if (!rules.has(id)) rules.set(id, add(`[${id}]{${css()}}`));
  };
  const forget = (used: ReadonlySet<string>): void => {
    for (const [id, old] of rules) {
      if (used.has(id)) continue;
      const at = [...drawn.cssRules].indexOf(old);
      if (at >= 0) drawn.deleteRule(at);
      rules.delete(id);
    }
  };

  // ---- Pictures that are loaded when there is a place for them
  const asked = new Set<Picture>();
  const load = (picture: Picture | undefined, name: string): void => {
    if (!picture || asked.has(picture)) return;
    asked.add(picture);
    void picture().then(({ default: svg }) => {
      if (!scope.disposed) add(`:root{--ab-taste-${name}:${dataUrl(svg)}}`);
    });
  };

  // ---- Measuring: everything is read first and written after, so the page is laid out once

  /** Whether a part is something to look at itself: a ground, a line, a shadow, or a hero, which has its garden. */
  const looks = (part: Element): boolean => {
    const { borderBottomWidth, boxShadow } = view.getComputedStyle(part);
    return covers(part, view) || number(borderBottomWidth) > 0 || boxShadow !== "none" || is(part, ".hero");
  };
  /**
   * Where the lowest thing ends that people see in a part above a box: words, a picture or a panel. Empty room at the
   * foot of a part doesn't count. What ends higher than `limit` is too far away to matter, and `limit` is the answer.
   */
  const endOf = (part: Element, box: DOMRect, limit: number): number => {
    const own = part.getBoundingClientRect();
    const near = own.bottom > limit && own.bottom <= box.top + 1 && own.right > box.left && own.left < box.right;
    if (!near || !own.height) return limit;
    if (!part.childElementCount || part instanceof view.SVGElement || hasWords(part) || looks(part)) return own.bottom;
    return Math.max(limit, ...[...part.children].map((child) => endOf(child, box, limit)));
  };
  /** The free room above a part, in sixteenths of a rem and up to `most`: how far away what comes before it ends. */
  const roomAbove = (
    part: HTMLElement,
    box: DOMRect,
    boxes: readonly DOMRect[],
    unit: number,
    most: number,
  ): number => {
    const limit = box.top - most * unit;
    let end = limit;
    for (const { left, right, bottom } of boxes)
      if (right > box.left && left < box.right && bottom <= box.top + 1) end = Math.max(end, bottom);
    for (let at: Element | null = part, up = 0; at && up < 4; at = at.parentElement, up++) {
      // Whatever comes before it, and in a row that wraps what stands in the row above: the word under a number, too.
      for (let before = at.previousElementSibling, n = 0; before && n < 12; before = before.previousElementSibling, n++)
        end = Math.max(end, endOf(before, box, limit));
    }
    return (box.top - end) / unit;
  };
  /**
   * How far below its own top the first words, field or picture of a part begin, in sixteenths of a rem and a multiple
   * of four. What hangs over the edge ends before that.
   */
  const roomInside = (part: HTMLElement, box: DOMRect, unit: number): number => {
    // A radio button that covers its whole tile lies above the parts of it, not before them.
    const below = (one: Element): Element | undefined =>
      hasWords(one)
        ? undefined
        : [...one.children].find(
            (child) =>
              child.getBoundingClientRect().height && !/absolute|fixed/.test(view.getComputedStyle(child).position),
          );
    let first: Element = part;
    for (let next = below(first); next; next = below(next)) first = next;
    // On a picture it may lie as far as it likes.
    if (first.matches("img, picture, video")) return 24;
    return Math.floor(clamp(0, (first.getBoundingClientRect().top - box.top) / unit, 24) / 4) * 4;
  };
  /** The style of a page that has only one, baked in, and so says it nowhere. */
  const baked = (): string => {
    const values = view.getComputedStyle(root);
    return Object.entries(BAKED).find(([own]) => values.getPropertyValue(`--${own}-sx`))?.[1] ?? "standard";
  };
  const materialOf = (part: Element): string => part.closest(`[${styled}]`)?.getAttribute(styled) ?? baked();
  const drawing = (width: number, height: number, view: string, line: readonly Point[], look: Look): string =>
    dataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="${view}">${(taste.edge as Cover)(line, look)}</svg>`,
    );

  /**
   * The free room under a bar, in sixteenths of a rem, up to the first words or picture that follow it. It is counted
   * from where the content begins, so it is the same when the page has scrolled under the bar.
   */
  const roomBelow = (bar: HTMLElement, unit: number): number => {
    let at: Element = bar;
    let next: Element | null = null;
    for (let up = 0; up < 4 && !next; up++) {
      next = at.nextElementSibling;
      if (!next && at.parentElement) at = at.parentElement;
    }
    if (!next) return Number.POSITIVE_INFINITY;
    const box = bar.getBoundingClientRect();
    const [outer, start] = [at.getBoundingClientRect().bottom, next.getBoundingClientRect().top];
    const first = [...next.querySelectorAll("*"), next]
      .filter((one) => one.matches("img, svg, input, button, select, textarea, video") || hasWords(one))
      .slice(0, 24)
      .map((one) => one.getBoundingClientRect())
      .filter((one) => one.height > 0 && one.right > box.left && one.left < box.right);
    const fixed = view.getComputedStyle(bar).position === "fixed";
    const before = fixed ? -box.bottom : Math.max(0, outer - box.bottom) + Math.max(0, start - outer);
    return (Math.min(...first.map((one) => one.top)) - start + before) / unit;
  };

  const measure = (): void => {
    if (scope.disposed || root.getAttribute(off) === "off") return;
    const unit = number(view.getComputedStyle(root).fontSize) / 16;
    const used = new Set<string>();
    const writes: (() => void)[] = [];
    /** Marks a part with a drawing, and adds the drawing if no other part has it already. */
    const mark = (part: Element, name: string, key: string, css?: () => string): void => {
      used.add(`${name}="${key}"`);
      writes.push(() => {
        if (css) rule(name, key, css);
        set(part, name, key);
      });
    };

    // The edge of every panel.
    const panels = EDGES.flatMap(([parts, size, from]) =>
      (taste.edge || size === 1 ? all(parts) : []).map((part) => ({ part, size, from })),
    );
    const boxes = panels.map(({ part }) => part.getBoundingClientRect());
    const edged = new Set<Element>();
    let sitter: HTMLElement | undefined;
    let lead: HTMLElement | undefined;
    for (const [i, { part, size, from }] of panels.entries()) {
      const box = boxes[i] as DOMRect;
      const width = Math.round(part.offsetWidth / unit);
      if (width < from) continue;
      const style = view.getComputedStyle(part);
      const isFooter = is(part, ".footer");
      // Over the page that scrolls behind it, a tab bar always has room.
      const full = 26 * size;
      const room = part.closest(names(".tabbar-dock")) ? full : roomAbove(part, box, boxes, unit, size < 1 ? full : 84);
      // As tall as there is room for, and none where words, a picture or a panel follow at once.
      if (taste.edge && room >= full * 0.3) {
        // As the browser draws it: never more than half of the part, and a small corner still bends the grass a little.
        const most = Math.min(width, part.offsetHeight / unit) / 2;
        const least = isFooter ? 0 : 6 * size;
        const radius = Math.round(Math.min(most, Math.max(least, number(style.borderTopLeftRadius) / unit)));
        const power = cornerPower(style.getPropertyValue("corner-top-left-shape"));
        const tall = Math.round(clamp(0.4, room / full, 1) * 5) / 5;
        const material = materialOf(part);
        const kind = kinds.get(part) ?? count++ % KINDS;
        kinds.set(part, kind);
        const line = style.borderTopWidth;
        const deep = roomInside(part, box, unit) / size;
        const key = [width, radius, power * 10, number(line) * 10, tall * 10, size * 100, deep, material, kind].map(
          (one) => (typeof one === "number" ? Math.round(one) : one),
        );
        edged.add(part);
        mark(part, EDGE, key.join("-"), () => {
          const look = { material, tall, deep, random: seeded(1234 + kind * 7919) };
          const wide = width / size;
          // A footer is often as wide as the page, and nothing may stick out there.
          const beside = isFooter ? 0 : BESIDE;
          const art = drawing(
            wide + beside * 2,
            HIGH,
            `${String(-beside)} ${String(-ABOVE)} ${String(wide + beside * 2)} ${String(HIGH)}`,
            edgeLine(wide, radius / size, power),
            look,
          );
          return `--ab-private-taste-line:${line};--ab-private-taste-size:${String(size)};--ab-private-taste-edge:${art}`;
        });
      }
      // The one figure and the one dressed button, both on a card with a main button.
      if (size < 1 || (sitter && lead)) continue;
      const main = [...part.querySelectorAll<HTMLElement>(names(MAIN))].find(free);
      if (!main) continue;
      if (taste.sitter && !sitter && room >= 40 && width >= 192) {
        sitter = part;
        const high = Math.round(room);
        mark(part, SITTER, String(high), () => `--ab-private-taste-sitter-size:${String(high / 16)}rem`);
      }
      if (taste.lead && !lead) {
        lead = main;
        mark(main, LEAD, besideWords(main) ? "beside" : "corner");
      }
    }

    // A bar: as much of the garland as fits over the words below it, or none.
    const bars = taste.garland ? all(BARS) : [];
    for (const bar of bars) {
      const most = is(bar, ".appbar") ? 24 : 32;
      const room = Math.floor((roomBelow(bar, unit) - 2) / 2) * 2;
      const high = room < 12 ? 0 : Math.min(most, room);
      mark(bar, GARLAND, String(high), high ? () => `--ab-private-taste-garland:${String(high / 16)}rem` : undefined);
    }

    // The hero: the ground at its foot, and the landscape in the room its words leave.
    const hero = taste.scene && taste.edge ? all(HERO)[0] : undefined;
    const scene = hero && sceneOf(hero, unit);
    if (hero && scene) {
      const material = materialOf(hero);
      const key = [scene.width, scene.ground, scene.over, scene.size, scene.from, scene.stands, material];
      mark(hero, SCENE, key.join("-"), () => sceneCss(scene, material));
      load(taste.scene?.picture, "scene");
    }
    if (taste.empty && all(EMPTY).length) load(taste.empty, "empty");

    for (const write of writes) write();
    only(EDGE, edged);
    only(GARLAND, new Set(bars));
    only(SCENE, new Set(scene && [hero]));
    only(SITTER, new Set(sitter && [sitter]));
    only(LEAD, new Set(lead && [lead]));
    forget(used);
    watch([...panels.map(({ part }) => part), ...bars, ...(hero ? [hero] : [])]);
  };

  /** Whether a button has room for a picture before its words. */
  const besideWords = (button: HTMLElement): boolean => {
    const words = doc.createRange();
    words.selectNodeContents(button);
    const text = number(view.getComputedStyle(button).fontSize);
    return (button.getBoundingClientRect().width - words.getBoundingClientRect().width) / 2 > text * 2.8;
  };

  interface Scene {
    readonly width: number;
    /** How high the ground is, how far it runs out of the hero on both sides, and how much of its way it falls there. */
    readonly ground: number;
    readonly over: number;
    readonly end: number;
    /** How high the landscape is, where it starts, and how high it stands. */
    readonly size: number;
    readonly from: number;
    readonly stands: number;
  }
  /** The largest landscape that stands at the foot of a hero without touching its words, buttons or picture. */
  const sceneOf = (hero: HTMLElement, unit: number): Scene | null => {
    const box = hero.getBoundingClientRect();
    const things = thingsOf(hero);
    if (!things.length || !taste.scene) return null;
    const { ratio } = taste.scene;
    const width = Math.round(box.width / unit);
    const below = (box.bottom - Math.max(...things.map((thing) => thing.bottom))) / unit;
    if (below < 36) return null;
    const ground = Math.round(Math.min(below * 0.4, 40));
    const style = view.getComputedStyle(hero);
    const centered = style.textAlign === "center";
    // A hero as wide as the page has a hill that goes on beyond it. In any other the ground comes down in the corners.
    const full = box.left <= 1 && box.right >= root.clientWidth - 1;
    const over = full ? Math.round(width * 0.3) : 0;
    const end = full ? 0.5 : Math.min(0.5, 64 / width);
    // A page's gutter, so the landscape ends where the content does and not at the edge of the window.
    const gutter = Math.max(full ? 12 : 44, number(style.paddingInlineEnd) / unit);
    const most = Math.min(280, (box.height / unit) * 0.8, (width - 24) / ratio);
    for (let size = Math.floor(most); size >= 30; size -= 4) {
      const long = size * ratio;
      const beside = centered ? (width - long) / 2 : Math.min(gutter, width - long - 12);
      const from = Math.round(style.direction === "rtl" ? beside : width - long - beside);
      const middle = (from + long / 2 + over) / (width + over * 2);
      const stands = Math.round(ground * hillAt(middle, end)) - 5;
      const left = box.left + from * unit - 16 * unit;
      const right = box.left + (from + long) * unit + 16 * unit;
      const top = box.bottom - (stands + size + 12) * unit;
      if (things.every((thing) => thing.bottom <= top || thing.right <= left || thing.left >= right))
        return { width, ground, over, end, size, from, stands };
    }
    return null;
  };
  /** Everything of a hero that must stay in sight: the words themselves, line by line, the buttons and the picture. */
  const thingsOf = (hero: HTMLElement): DOMRect[] => {
    const range = doc.createRange();
    const boxes: DOMRect[] = [];
    const visit = (part: Element): void => {
      if (is(part, ".hero-content, .hero-actions")) [...part.children].forEach(visit);
      else if (is(part, ".hero-title, .hero-lead, p, h1, h2, h3")) {
        range.selectNodeContents(part);
        boxes.push(...range.getClientRects());
      } else boxes.push(part.getBoundingClientRect());
    };
    [...hero.children].forEach(visit);
    return boxes.filter((one) => one.width > 0 && one.height > 0);
  };
  const sceneCss = (scene: Scene, material: string): string => {
    const { width, ground, over, end, size, from, stands } = scene;
    const hill = hillLine(width + over * 2, ground, end).map(([x, y, upX, upY]): Point => [x - over, y, upX, upY]);
    const high = ground + ABOVE;
    const look = {
      material,
      tall: clamp(0.3, size / 260, 0.8),
      deep: 0,
      random: seeded(97),
      ground: `M${path(hill.map(([x, y]): [number, number] => [x, y]))}Z`,
    };
    const art = drawing(width, high, `0 ${String(-high)} ${String(width)} ${String(high)}`, hill, look);
    const rem = (units: number): string => `${String(units / 16)}rem`;
    return [
      `--ab-private-taste-ground:${art}`,
      `--ab-private-taste-ground-height:${rem(high)}`,
      `--ab-private-taste-scene-height:${rem(size + ground)}`,
      `--ab-private-taste-scene-size:${rem(size)}`,
      `--ab-private-taste-scene-at:${rem(from)} calc(100% - ${rem(stands)})`,
    ].join(";");
  };

  // ---- Following the page
  const redraw = (): void => {
    frames.schedule(measure);
  };
  /** A part that changes its size in a transition, like a tab bar that shrinks, is measured when it has settled. */
  const sizes = scope.track(
    new view.ResizeObserver((entries) => {
      const moving = entries.flatMap(({ target }) =>
        target
          .getAnimations()
          .filter((one) => one instanceof view.CSSTransition && /(?:width|height|-size)$/.test(one.transitionProperty)),
      );
      if (moving.length) void Promise.allSettled(moving.map(({ finished }) => finished)).then(redraw);
      else redraw();
    }),
  );
  let watched = new Set<Element>();
  const watch = (parts: readonly Element[]): void => {
    const next = new Set(parts);
    for (const part of watched) if (!next.has(part)) sizes.unobserve(part);
    for (const part of next) if (!watched.has(part)) sizes.observe(part);
    watched = next;
  };
  const concerns = (node: Node): boolean =>
    node instanceof view.Element &&
    (node.matches(parts) || node.querySelector(parts) !== null || node.closest(card) !== null);
  // A late font or stylesheet moves the words of a hero without changing the size of the hero.
  void doc.fonts.ready.then(redraw);

  const clear = (): void => {
    for (const name of [EDGE, GARLAND, SITTER, LEAD, SCENE]) only(name, new Set());
    forget(new Set());
    watch([]);
  };
  scope.onDispose(clear);
  return (changes) => {
    // Off is off in the same moment. Only what has to be drawn waits for a frame.
    if (root.getAttribute(off) === "off") clear();
    else if (
      !changes ||
      changes.some(
        ({ type, addedNodes, removedNodes }) =>
          type === "attributes" || [...addedNodes].some(concerns) || [...removedNodes].some(concerns),
      )
    )
      redraw();
  };
};
