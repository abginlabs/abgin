// The engine of every taste. A taste says what: a template, pictures and an effect. This says where: it puts the taste's
// stylesheet on the page, finds the cards, the main button and the hero, and draws what has to fit their size.
//
// A page never calls this itself: `import "@abgin/taste/nowruz"` puts a taste on. The attributes on the root element are
// the only settings, as everywhere in Abgin, so `configure({ taste: "off" })` works before and after the import:
//   data-taste="off"            nothing of a taste shows
//   data-taste-template="off"   the app keeps its own theme, the pictures stay
//   data-taste-effect="off"     nothing falls
//   data-taste="off" on a part  no pictures in that part
// While the template is on, the root element has data-theme-over="<name>": a theme laid over the page's own, which stays
// where it is, in data-theme.

import { createScope, type Scope } from "@abgin/core/lifecycle";
import { createFrameScheduler } from "@abgin/core/scheduler";
import { blow, type Effect, type Stage } from "./air.ts";
import type { Cover, Look } from "./plant.ts";
import { cornerPower, edgeLine, hillAt, hillLine, path, seeded, type Point } from "./shape.ts";

export type { Effect, Stage } from "./air.ts";
export type { Color, Cover, Flower, Look } from "./plant.ts";
export type { Point } from "./shape.ts";

/** A picture that is loaded only when the page has a place for it. */
export type Picture = () => Promise<{ readonly default: string }>;

/** What a taste brings. `scripts/build.ts` makes one from each folder in `tastes`. */
export interface Taste {
  /** Its name in `data-taste`, in lower case. */
  readonly name: string;
  readonly label: string;
  /** A set dresses the whole app. An effect only fills the air. */
  readonly kind: "set" | "effect";
  /** Its stylesheet: the template, the small pictures and the places. */
  readonly css: string;
  /** Whether it has a template: a theme laid over the page's own. */
  readonly template?: boolean;
  /** What grows or lies along the top of a card, and on the ground of a hero. */
  readonly edge?: Cover;
  /** Whether it has a figure for the card that matters most, and a picture for its main button. */
  readonly sitter?: boolean;
  readonly lead?: boolean;
  /** The landscape of a hero, and how wide it is next to its height. */
  readonly scene?: { readonly picture: Picture; readonly ratio: number };
  readonly empty?: Picture;
  readonly effect?: Effect;
}

/** A taste on a page. */
export interface Worn {
  readonly taste: Taste;
  /** Lets the effect fall once more, if it is on. */
  play(): void;
  /** Takes everything off the page again. */
  remove(): void;
}

/** The attributes that say what of a taste shows. */
const OFF = "data-taste";
const TEMPLATE = "data-taste-template";
const EFFECT = "data-taste-effect";
const OVER = "data-theme-over";
const EDGE = "data-taste-edge";
const SITTER = "data-taste-sitter";
const LEAD = "data-taste-lead";
const SCENE = "data-taste-scene";
const AIR = "data-taste-air";
/** A change of one of these may change a size, a corner or a material. */
const WATCHED = [OFF, TEMPLATE, EFFECT, "dir", "data-style", "data-theme", "data-shape", "data-density"];

/** Which cards are dressed: not a card in a card, in something that floats, or one that carries a message. */
const CARD =
  ".card:not(.card .card, .card-error, .card-warning, .card-success, .card-info, .stack *, dialog *, [popover] *)";
const HERO = ".hero:not(.hero-cover)";
const EMPTY = ".empty-state";
const MAIN = ".btn-primary:not(:disabled, [aria-disabled='true'], [aria-busy='true'])";

/** The size of a drawing around a card, in sixteenths of a rem, as places.css has it. */
const ABOVE = 32;
const BESIDE = 14;
const HIGH = 96;

/** How often the grass differs from one card to the next before it repeats. */
const KINDS = 4;

const dataUrl = (svg: string): string => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const number = (value: string): number => Number.parseFloat(value) || 0;
const clamp = (low: number, value: number, high: number): number => Math.max(low, Math.min(high, value));

/** The taste this page wears now: one at a time, and a new one takes its place. */
let now: (Worn & { readonly scope: Scope }) | null = null;

/** Puts a taste on the page. In Node.js, where there is no page, it does nothing. */
export function wear(taste: Taste): Worn {
  if (typeof document === "undefined") return { taste, play() {}, remove() {} };
  if (now?.taste.name === taste.name) return now;
  now?.remove();
  const scope = createScope();
  const worn = {
    taste,
    scope,
    play() {},
    remove() {
      scope.dispose();
      if (now === worn) now = null;
    },
  };
  now = worn;
  dress(taste, scope, worn);
  return worn;
}

function dress(taste: Taste, scope: Scope, worn: { play(): void }): void {
  const doc = document;
  const root = doc.documentElement;
  const view = doc.defaultView as Window & typeof globalThis;
  const sheet = (): CSSStyleSheet => {
    const own = new view.CSSStyleSheet();
    doc.adoptedStyleSheets.push(own);
    scope.onDispose(() => {
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((other) => other !== own);
    });
    return own;
  };
  // A page may have the taste's stylesheet already, in its own CSS, so that nothing changes while scripts load.
  if (view.getComputedStyle(root).getPropertyValue("--ab-taste").trim() !== taste.name) sheet().replaceSync(taste.css);

  const frames = createFrameScheduler();
  scope.onDispose(() => {
    frames.dispose();
  });
  const drawn = sheet();
  /** The rule of each drawing on the page, by the value of its attribute. */
  const rules = new Map<string, CSSRule>();
  const kinds = new WeakMap<Element, number>();
  let count = 0;
  let cards: HTMLElement[] = [];
  let stop: (() => void) | null = null;

  const on = (): boolean => root.getAttribute(OFF) !== "off";
  const template = (): void => {
    if (taste.template && on() && root.getAttribute(TEMPLATE) !== "off") set(root, OVER, taste.name);
    else root.removeAttribute(OVER);
  };
  const free = (element: Element): boolean => !element.closest(`[${OFF}="off"]`);
  const all = (selector: string): HTMLElement[] =>
    on() ? [...doc.querySelectorAll<HTMLElement>(selector)].filter((el) => free(el) && el.offsetWidth > 0) : [];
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

  /** The free room above a card, in sixteenths of a rem: up to the next card, or whatever comes before it. */
  const roomAbove = (card: HTMLElement, box: DOMRect, boxes: readonly DOMRect[], unit: number): number => {
    let room = Number.POSITIVE_INFINITY;
    const near = (other: DOMRect): void => {
      if (other.height > 0 && other.right > box.left && other.left < box.right && other.bottom <= box.top + 1)
        room = Math.min(room, box.top - other.bottom);
    };
    boxes.forEach(near);
    for (let at: Element | null = card, up = 0; at && up < 4; at = at.parentElement, up++) {
      if (at.previousElementSibling) near(at.previousElementSibling.getBoundingClientRect());
    }
    return room / unit;
  };
  const materialOf = (part: Element): string => part.closest("[data-style]")?.getAttribute("data-style") ?? "standard";
  const drawing = (width: number, height: number, view: string, line: readonly Point[], look: Look): string =>
    dataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="${view}">${(taste.edge as Cover)(line, look)}</svg>`,
    );

  const measure = (): void => {
    if (scope.disposed) return;
    const unit = number(view.getComputedStyle(root).fontSize) / 16;
    const used = new Set<string>();
    const writes: (() => void)[] = [];

    // Cards: the edge, the one figure, and the one main button.
    cards = taste.edge || taste.sitter || taste.lead ? all(CARD) : [];
    const boxes = cards.map((card) => card.getBoundingClientRect());
    const edged = new Set<Element>();
    let sitter: { readonly card: HTMLElement; readonly size: string } | undefined;
    let lead: { readonly button: HTMLElement; readonly where: string } | undefined;
    for (const [i, card] of cards.entries()) {
      const box = boxes[i] as DOMRect;
      const width = Math.round(card.offsetWidth / unit);
      if (width < 120 || card.offsetHeight / unit < 48) continue;
      const style = view.getComputedStyle(card);
      const room = roomAbove(card, box, boxes, unit);
      if (taste.edge) {
        const radius = Math.round(Math.min(width / 2, Math.max(6, number(style.borderTopLeftRadius) / unit)));
        const power = cornerPower(style.getPropertyValue("corner-top-left-shape"));
        const tall = Math.round(clamp(0.4, room / 26, 1) * 5) / 5;
        const material = materialOf(card);
        const kind = kinds.get(card) ?? count++ % KINDS;
        kinds.set(card, kind);
        const key = [
          width,
          radius,
          Math.round(power * 10),
          number(style.borderTopWidth) * 10,
          tall * 10,
          material,
          kind,
        ].join("-");
        edged.add(card);
        used.add(`${EDGE}="${key}"`);
        writes.push(() => {
          rule(EDGE, key, () => {
            const look = { material, tall, random: seeded(1234 + kind * 7919) };
            const wide = width + BESIDE * 2;
            const art = drawing(
              wide,
              HIGH,
              `${String(-BESIDE)} ${String(-ABOVE)} ${String(wide)} ${String(HIGH)}`,
              edgeLine(width, radius, power),
              look,
            );
            return `--ab-private-taste-line:${style.borderTopWidth};--ab-private-taste-edge:${art}`;
          });
          set(card, EDGE, key);
        });
      }
      const main = sitter && lead ? null : [...card.querySelectorAll<HTMLElement>(MAIN)].find(free);
      if (!main) continue;
      if (taste.sitter && !sitter && room >= 40 && width >= 192) {
        const size = Math.round(Math.min(84, room));
        sitter = { card, size: String(size) };
        used.add(`${SITTER}="${String(size)}"`);
        writes.push(() => {
          rule(SITTER, String(size), () => `--ab-private-taste-sitter-size:${String(size / 16)}rem`);
        });
      }
      if (taste.lead) lead ??= { button: main, where: besideWords(main) ? "beside" : "corner" };
    }

    // The hero: the ground at its foot, and the landscape in the room its words leave.
    const scenes = new Set<Element>();
    const hero = taste.scene && taste.edge ? all(HERO)[0] : undefined;
    if (hero) {
      const scene = sceneOf(hero, unit);
      if (scene) {
        const material = materialOf(hero);
        const key = [scene.width, scene.ground, scene.over, scene.size, scene.from, scene.stands, material].join("-");
        scenes.add(hero);
        used.add(`${SCENE}="${key}"`);
        writes.push(() => {
          rule(SCENE, key, () => sceneCss(scene, material));
          set(hero, SCENE, key);
          load(taste.scene?.picture, "scene");
        });
      }
    }
    if (taste.empty && all(EMPTY).length) load(taste.empty, "empty");

    for (const write of writes) write();
    only(EDGE, edged);
    only(SCENE, scenes);
    only(SITTER, new Set(sitter && [sitter.card]));
    if (sitter) set(sitter.card, SITTER, sitter.size);
    only(LEAD, new Set(lead && [lead.button]));
    if (lead) set(lead.button, LEAD, lead.where);
    forget(used);
    watch([...cards, ...(hero ? [hero] : [])]);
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
      if (part.matches(".hero-content, .hero-actions")) [...part.children].forEach(visit);
      else if (part.matches(".hero-title, .hero-lead, p, h1, h2, h3")) {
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

  // ---- The air
  const still = view.matchMedia("(prefers-reduced-motion: reduce)");
  const calm = (): boolean =>
    still.matches || root.getAttribute("data-motion") === "reduced" || root.getAttribute(EFFECT) === "off" || !on();
  const ledges = (): Stage["ledges"] =>
    cards
      .map((card) => card.getBoundingClientRect())
      .filter((box) => box.top > 0 && box.top < view.innerHeight)
      .map((box) => [box.left + 12, box.right - 12, box.top] as const);
  worn.play = () => {
    if (scope.disposed || !taste.effect || calm() || doc.hidden) return;
    stop?.();
    stop = blow(taste.effect, doc, ledges, AIR, () => {
      stop = null;
    });
  };

  // ---- Following the page
  const redraw = (): void => {
    frames.schedule(measure);
  };
  const sizes = scope.track(new view.ResizeObserver(redraw));
  let watched = new Set<Element>();
  const watch = (parts: readonly Element[]): void => {
    const next = new Set(parts);
    for (const part of watched) if (!next.has(part)) sizes.unobserve(part);
    for (const part of next) if (!watched.has(part)) sizes.observe(part);
    watched = next;
  };
  const parts = [CARD, HERO, EMPTY].join(", ");
  const has = (node: Node): boolean =>
    node instanceof view.Element &&
    (node.matches(parts) || node.querySelector(parts) !== null || node.closest(CARD) !== null);
  scope
    .track(
      new view.MutationObserver((changes) => {
        let relevant = false;
        for (const { type, attributeName, target, addedNodes, removedNodes } of changes) {
          if (type === "attributes") {
            relevant = true;
            if (target !== root) continue;
            template();
            if ((attributeName === OFF || attributeName === EFFECT) && calm()) stop?.();
            else if (attributeName === OFF || attributeName === EFFECT) worn.play();
          } else relevant ||= [...addedNodes, ...removedNodes].some(has);
        }
        if (relevant) redraw();
      }),
    )
    .observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: WATCHED });

  template();
  const begin = (): void => {
    measure();
    if (firstPage(doc, view)) worn.play();
  };
  if (doc.readyState === "loading") scope.listen(doc, "DOMContentLoaded", begin, { once: true });
  else frames.schedule(begin);
  // A late font or stylesheet moves the words of a hero without changing the size of the hero.
  void doc.fonts.ready.then(redraw);

  scope.onDispose(() => {
    stop?.();
    for (const name of [EDGE, SITTER, LEAD, SCENE]) only(name, new Set());
    root.removeAttribute(OVER);
  });
}

/** Whether this page starts a visit. On the way from one page of a site to the next nothing falls again. */
function firstPage(doc: Document, view: Window): boolean {
  const [entry] = view.performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  if (entry?.type === "back_forward") return false;
  return entry?.type === "reload" || !doc.referrer || new URL(doc.referrer).origin !== view.location.origin;
}
