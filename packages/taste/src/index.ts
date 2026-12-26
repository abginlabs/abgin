// The engine of every taste. A taste says what: a template, pictures and an effect. This puts it on a page and takes it
// off again; dress.ts says where its pictures go, and air.ts lets its effect fall.
//
// A page never calls this itself: `import "@abgin/taste/nowruz"` puts a taste on. A page wears one set and one effect at
// a time, and an effect of its own (`@abgin/taste/snow`) falls in place of the one the set brings. The attributes on the
// root element are the only settings, as everywhere in Abgin, so `configure({ taste: "off" })` works before and after
// the import:
//   data-taste="off"            nothing of a taste shows
//   data-taste-template="off"   the app keeps its own theme, the pictures stay
//   data-taste-effect="off"     nothing falls
//   data-taste="off" on a part  no pictures in that part
// While the template is on, the root element has data-theme-over="<name>": a theme laid over the page's own, which stays
// where it is, in data-theme.
//
// The people who visit can turn it off too: a button or a checkbox with data-taste-switch does it, and their device
// remembers it.

import { createScope, type Scope } from "@abgin/core/lifecycle";
import { createFrameScheduler } from "@abgin/core/scheduler";
import { blow, toss, type Effect, type Stage } from "./air.ts";
import type { Dress, Redraw } from "./dress.ts";
import { namesOf, rename } from "./names.ts";
import type { Cover } from "./cover.ts";

export type { Effect, Stage } from "./air.ts";
export type { Dress, Redraw } from "./dress.ts";
export type { Color, Cover, Look } from "./cover.ts";
export type { Flower } from "./plant.ts";
export type { Point } from "./shape.ts";

/** A picture that is loaded only when the page has a place for it. */
export type Picture = () => Promise<{ readonly default: string }>;

/** What a taste brings. `scripts/build.ts` makes one from each folder in `tastes`. */
export interface Taste {
  /** Its name in `data-theme-over`, in lower case. */
  readonly name: string;
  readonly label: string;
  /** A set dresses the whole app. An effect only fills the air. */
  readonly kind: "set" | "effect";
  /** Its stylesheet: the template, the small pictures and the places. */
  readonly css?: string;
  /** What puts its pictures on the parts of the page. */
  readonly dress?: Dress;
  /** Whether it has a template: a theme laid over the page's own. */
  readonly template?: boolean;
  /** What grows or lies along the top of a panel, and on the ground of a hero. */
  readonly edge?: Cover;
  /** Whether it has a branch or a string of lights to hang under a bar. */
  readonly garland?: boolean;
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
  /** Lets the page's effect fall once more, if it is on. */
  play(): void;
  /** Takes everything off the page again. */
  remove(): void;
}

/** Detail of the `abgin:taste` event, sent on a switch after a visitor used it. */
export interface TasteDetail {
  /** Whether the pictures, the template and the effect show now. */
  readonly on: boolean;
}

/** Where a switch keeps a visitor's choice: `off`, or nothing. */
export const TASTE_STORAGE_KEY = "abgin-taste";

/** The attributes that say what of a taste shows. */
const OFF = "data-taste";
const TEMPLATE = "data-taste-template";
const EFFECT = "data-taste-effect";
const OVER = "data-theme-over";
const AIR = "data-taste-air";
const SWITCH = "data-taste-switch";
/** A change of one of these may change a size, a corner or a material. */
const WATCHED = [OFF, TEMPLATE, EFFECT, "dir", "data-style", "data-theme", "data-shape", "data-density"];
/** What a falling bit may come to rest on. */
const LEDGES = ".card, .stat, .tile, .tabbar";

interface Page {
  readonly sheet: (scope: Scope) => CSSStyleSheet;
  readonly play: () => void;
  /** Sets everything again after a taste came or went. */
  readonly sync: () => void;
  readonly begin: () => void;
  readonly close: () => void;
}

/** What this page wears now, and the one listener for all of it. */
const wearing = new Map<Taste["kind"], Worn & { readonly redraw?: Redraw }>();
let page: Page | null = null;

/** Puts a taste on the page. In Node.js, where there is no page, it does nothing. */
export function wear(taste: Taste): Worn {
  if (typeof document === "undefined") return { taste, play() {}, remove() {} };
  const { kind, name, css } = taste;
  const old = wearing.get(kind);
  if (old?.taste.name === name) return old;
  old?.remove();
  const here = (page ??= openPage(document));
  const scope = createScope();
  // A page may have the taste's stylesheet already, in its own CSS, so that nothing changes while scripts load.
  const root = document.documentElement;
  if (css && getComputedStyle(root).getPropertyValue("--ab-taste").trim() !== name) {
    const own = here.sheet(scope);
    own.replaceSync(css);
    rename(own.cssRules, namesOf(root));
  }
  const redraw = taste.dress?.(taste, scope, here.sheet(scope));
  const worn = {
    taste,
    play: here.play,
    ...(redraw && { redraw }),
    remove() {
      if (wearing.get(kind) !== worn) return;
      wearing.delete(kind);
      scope.dispose();
      here.sync();
      if (wearing.size) return;
      here.close();
      page = null;
    },
  };
  wearing.set(kind, worn);
  here.sync();
  here.begin();
  return worn;
}

/**
 * Puts a visitor's choice on the page. A taste does this by itself when its script runs; call it earlier, in the head,
 * on a page that has the taste's stylesheet in its own CSS, so nothing shows for a moment and goes.
 */
export function restoreTaste(root: HTMLElement = document.documentElement): void {
  try {
    if (globalThis.localStorage.getItem(TASTE_STORAGE_KEY) === "off") root.setAttribute(namesOf(root)(OFF), "off");
  } catch {
    // Blocked storage: nobody's choice is known.
  }
}

function remember(on: boolean): void {
  try {
    if (on) globalThis.localStorage.removeItem(TASTE_STORAGE_KEY);
    else globalThis.localStorage.setItem(TASTE_STORAGE_KEY, "off");
  } catch {
    // Not remembered (a private window, blocked storage); the switch still works.
  }
}

function openPage(doc: Document): Page {
  const root = doc.documentElement;
  const view = doc.defaultView as Window & typeof globalThis;
  const names = namesOf(root);
  const [off, template, noEffect, motion] = [OFF, TEMPLATE, EFFECT, "data-motion"].map(names) as [
    string,
    string,
    string,
    string,
  ];
  const scope = createScope();
  const frames = createFrameScheduler();
  scope.onDispose(() => {
    frames.dispose();
  });
  const sheet = (owner: Scope): CSSStyleSheet => {
    const own = new view.CSSStyleSheet();
    doc.adoptedStyleSheets.push(own);
    owner.onDispose(() => {
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((other) => other !== own);
    });
    return own;
  };
  // While something falls, the ground of the page is a layer of its own, and the canvas lies right on it.
  sheet(scope).replaceSync(`@layer abgin.taste{[${AIR}]{isolation:isolate}}`);
  restoreTaste(root);

  const on = (): boolean => root.getAttribute(off) !== "off";
  const free = (element: Element): boolean => !element.closest(`[${off}="off"]`);

  // ---- The air
  const still = view.matchMedia("(prefers-reduced-motion: reduce)");
  const calm = (): boolean =>
    still.matches || root.getAttribute(motion) === "reduced" || root.getAttribute(noEffect) === "off" || !on();
  const effect = (): Effect | undefined => wearing.get("effect")?.taste.effect ?? wearing.get("set")?.taste.effect;
  let falling: { readonly effect: Effect; readonly stop: () => void } | null = null;
  const bursts = new Set<() => void>();
  const stop = (): void => {
    falling?.stop();
    for (const end of bursts) end();
    bursts.clear();
  };
  const play = (): void => {
    const now = effect();
    if (scope.disposed || !now || calm() || doc.hidden) return;
    falling?.stop();
    const panels = [...doc.querySelectorAll(names(LEDGES))].filter(free);
    const ledges = (): Stage["ledges"] =>
      panels.flatMap((panel) => {
        const { left, right, top, width } = panel.getBoundingClientRect();
        return width > 48 && top > 0 && top < view.innerHeight ? [[left + 12, right - 12, top] as const] : [];
      });
    const own = {
      effect: now,
      stop: blow(now, doc, ledges, AIR, () => {
        if (falling === own) falling = null;
      }),
    };
    falling = own;
  };
  /** Something succeeded: a handful flies up from there. */
  const celebrate = (part: Element): void => {
    const now = effect();
    if (now && !calm() && !doc.hidden && free(part)) bursts.add(toss(now, part));
  };
  /** Waits until a message has come to its place on the screen. */
  const arrived = async (part: Element): Promise<Element> => {
    await new Promise((done) => view.requestAnimationFrame(done));
    const coming = part.getAnimations().filter((one) => Number(one.effect?.getComputedTiming().endTime) < 1000);
    await Promise.allSettled(coming.map(({ finished }) => finished));
    return part;
  };
  scope.listen(doc, "abgin:countdown-end", (event) => {
    // Only when it ends in front of people, not on every visit after the day.
    const to = (event as CustomEvent<{ readonly to?: Date }>).detail.to;
    if (to && Math.abs(Date.now() - to.getTime()) < 3000 && event.target instanceof view.Element)
      celebrate(event.target);
  });

  // ---- The visitor's switch
  const switches = (): NodeListOf<Element> => doc.querySelectorAll(`[${SWITCH}]`);
  const show = (): void => {
    for (const one of switches()) {
      if (one instanceof view.HTMLInputElement) one.checked = on();
      else one.setAttribute("aria-pressed", String(on()));
    }
  };
  scope.listen(doc, "click", (event) => {
    const one = event.target instanceof view.Element ? event.target.closest(`[${SWITCH}]`) : null;
    if (!one || event.defaultPrevented) return;
    const wanted = one instanceof view.HTMLInputElement ? one.checked : !on();
    if (wanted) root.removeAttribute(off);
    else root.setAttribute(off, "off");
    remember(wanted);
    show();
    one.dispatchEvent(new CustomEvent<TasteDetail>("abgin:taste", { bubbles: true, detail: { on: wanted } }));
  });

  // ---- Following the page
  const sync = (): void => {
    const name = [...wearing.values()].find(({ taste }) => taste.template)?.taste.name;
    if (name && on() && root.getAttribute(template) !== "off") {
      if (root.getAttribute(OVER) !== name) root.setAttribute(OVER, name);
    } else root.removeAttribute(OVER);
    if (calm() || (falling && falling.effect !== effect())) stop();
    show();
  };
  const seen = new WeakSet<Node>();
  scope
    .track(
      new view.MutationObserver((changes) => {
        let again = false;
        const messages: Element[] = [];
        for (const { type, attributeName, target, addedNodes } of changes) {
          if (type === "attributes") {
            if (target !== root) continue;
            sync();
            again ||= attributeName === off || attributeName === noEffect;
            continue;
          }
          for (const node of addedNodes) {
            if (!(node instanceof view.Element)) continue;
            if (node.matches(names(".toast-success")) && !seen.has(node)) messages.push(node);
            seen.add(node);
            if (node.matches(`[${SWITCH}]`) || node.querySelector(`[${SWITCH}]`)) show();
          }
        }
        for (const message of messages) void arrived(message).then(celebrate);
        if (again) play();
        for (const { redraw } of wearing.values()) redraw?.(changes);
      }),
    )
    .observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: WATCHED.map(names) });

  const start = (): void => {
    show();
    for (const { redraw } of wearing.values()) redraw?.();
    if (firstPage(doc, view)) play();
  };
  scope.onDispose(() => {
    stop();
    root.removeAttribute(OVER);
  });
  return {
    sheet,
    play,
    sync,
    begin() {
      if (doc.readyState === "loading") scope.listen(doc, "DOMContentLoaded", start, { once: true });
      else frames.schedule(start);
    },
    close() {
      scope.dispose();
    },
  };
}

/** Whether this page starts a visit. On the way from one page of a site to the next nothing falls again. */
function firstPage(doc: Document, view: Window): boolean {
  const [entry] = view.performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  if (entry?.type === "back_forward") return false;
  return entry?.type === "reload" || !doc.referrer || new URL(doc.referrer).origin !== view.location.origin;
}
