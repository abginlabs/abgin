// The air of a taste: one canvas that petals, snow or stars fall through, right in front of the page's ground and behind
// its panels and words. It fades in, falls, and is gone after five seconds: motion that starts by itself and goes on for
// longer needs a switch beside it (WCAG 2.2.2). While it rests there is no canvas and no frame.
//
// The same bits fly up for a moment where something succeeded: over a success message, over a countdown at zero.

import { namesOf } from "./names.ts";

/** What an effect knows about the place it falls through. */
export interface Stage {
  readonly width: number;
  readonly height: number;
  /** Whether the page is dark, so snow and stars know which of their colors shows. */
  readonly dark: boolean;
  /** The tops of the panels on the screen, where something may come to rest. */
  readonly ledges: readonly (readonly [start: number, end: number, top: number])[];
}

/** One kind of thing that falls. */
export interface Effect<Bit = unknown> {
  /** How many there are on a screen 1,200 pixels wide; a narrower one has fewer. */
  readonly many: number;
  /** A new one above the screen, or anywhere on its way down when the effect starts. */
  born(stage: Stage, anywhere: boolean): Bit;
  /** Moves one by `seconds` and draws it; false when it is gone. */
  draw(bit: Bit, pen: CanvasRenderingContext2D, stage: Stage, seconds: number): boolean;
  /** One that flies up from a place. An effect without this has nothing to celebrate with. */
  thrown?(x: number, y: number, stage: Stage): Bit;
}

/** How long an effect may go on by itself, and how it comes and goes, in milliseconds. */
const LASTS = 5000;
const COMES = 500;
const GOES = 900;
/** The same for a burst, how many fly up, and how much room they get around their place, in pixels. */
const BURST = 1700;
const THROWN = 22;
const ASIDE = 90;
const ABOVE = 260;

/** A color with no opacity, as a browser writes it: four numbers with a zero last, or `/ 0`. */
const CLEAR = /^[^,]+(?:,[^,]+){2}, 0\)$|\/ 0\)$/;

/** Whether an element paints a background of its own. */
export function covers(element: Element, view: Window): boolean {
  const { backgroundColor, backgroundImage } = view.getComputedStyle(element);
  return backgroundImage !== "none" || !CLEAR.test(backgroundColor);
}

/** What holds the page of an app beside its navigation: it may be the ground while it fills only half of the screen. */
const HOLDS = "main, .shell-main, .screen";

/** The element people see as the ground of the page: the body, or what lies over it with a background of its own. */
export function groundOf(doc: Document): HTMLElement {
  const view = doc.defaultView as Window;
  const holds = namesOf(doc.documentElement)(HOLDS);
  const wide = doc.documentElement.clientWidth;
  const high = view.innerHeight;
  let ground = doc.body;
  let at: HTMLElement | undefined = doc.body;
  for (let depth = 0; at && depth < 8; depth++) {
    if (covers(at, view)) ground = at;
    at = [...at.children].find((child): child is HTMLElement => {
      const box = child.getBoundingClientRect();
      const across = box.width / wide;
      const down = (Math.min(box.bottom, high) - Math.max(box.top, 0)) / high;
      return (
        child instanceof HTMLElement &&
        ((across >= 0.95 && down >= 0.95) || (across * down >= 0.5 && child.matches(holds)))
      );
    });
  }
  return ground;
}

const DARK = "--ab-private-dark";
const isDark = (element: Element, view: Window): boolean =>
  Number.parseFloat(view.getComputedStyle(element).getPropertyValue(DARK)) > 0;

const sheetOf = (doc: Document): [HTMLCanvasElement, CanvasRenderingContext2D] | null => {
  const canvas = doc.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const pen = canvas.getContext("2d");
  return pen && [canvas, pen];
};

/** Gives a canvas its size, as sharp as the screen, but never sharper than twice. */
const fit = (canvas: HTMLCanvasElement, pen: CanvasRenderingContext2D, width: number, height: number): void => {
  const density = Math.min(2, canvas.ownerDocument.defaultView?.devicePixelRatio ?? 1);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  pen.setTransform(density, 0, 0, density, 0, 0);
};

/** Runs `step` in every frame until `lasts` milliseconds are over. Returns what stops it early; `ended` runs once. */
function film(
  view: Window,
  lasts: number,
  step: (passed: number, seconds: number) => void,
  ended: () => void,
): () => void {
  const start = view.performance.now();
  let before = start;
  let stopped = false;
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    view.cancelAnimationFrame(frame);
    ended();
  };
  let frame = view.requestAnimationFrame(function next(now) {
    if (now - start > lasts) {
      stop();
      return;
    }
    step(Math.max(0, now - start), Math.min(0.05, Math.max(0, now - before) / 1000));
    before = now;
    frame = view.requestAnimationFrame(next);
  });
  return stop;
}

/** Lets an effect fall once. Returns what stops it early. */
export function blow(
  effect: Effect,
  doc: Document,
  ledges: () => Stage["ledges"],
  mark: string,
  ended: () => void,
): () => void {
  const view = doc.defaultView as Window;
  const sheet = sheetOf(doc);
  if (!sheet) return () => {};
  const [canvas, pen] = sheet;
  const ground = groundOf(doc);
  const dark = isDark(ground, view);
  canvas.style.cssText = "position:fixed;inset:0;z-index:-1;inline-size:100%;block-size:100%;pointer-events:none";
  // The ground becomes a layer of its own while it falls, so the canvas lies on it and under everything else.
  ground.setAttribute(mark, "");
  ground.append(canvas);

  let width = 0;
  let height = 0;
  const resize = (): void => {
    width = doc.documentElement.clientWidth;
    height = view.innerHeight;
    fit(canvas, pen, width, height);
  };
  resize();
  view.addEventListener("resize", resize);

  const stage = (): Stage => ({ width, height, dark, ledges: ledges() });
  const many = (): number => effect.many * Math.min(1, width / 1200 + 0.2);
  let bits = Array.from({ length: Math.round(many()) }, () => effect.born(stage(), true));
  return film(
    view,
    LASTS,
    (passed, seconds) => {
      const here = stage();
      pen.clearRect(0, 0, width, height);
      canvas.style.opacity = String(Math.max(0, Math.min(1, passed / COMES, (LASTS - passed) / GOES)));
      // It ends where its ground ends, so it never falls over the navigation beside it.
      const { left, top, width: across, height: down } = ground.getBoundingClientRect();
      pen.save();
      if (ground !== doc.body) {
        pen.beginPath();
        pen.rect(left, top, across, down);
        pen.clip();
      }
      bits = bits.filter((bit) => effect.draw(bit, pen, here, seconds));
      pen.restore();
      if (passed < LASTS - GOES) while (bits.length < many()) bits.push(effect.born(here, false));
    },
    () => {
      view.removeEventListener("resize", resize);
      canvas.remove();
      ground.removeAttribute(mark);
      ended();
    },
  );
}

/**
 * Throws a handful of an effect's bits up from the top of a part. They fly over everything, a message in the top layer
 * included, and come down as they fade, so none covers the words of the part.
 */
export function toss(effect: Effect, part: Element): () => void {
  const doc = part.ownerDocument;
  const view = doc.defaultView as Window;
  const box = part.getBoundingClientRect();
  const sheet = effect.thrown && box.width ? sheetOf(doc) : null;
  if (!sheet) return () => {};
  const [canvas, pen] = sheet;
  const width = box.width + ASIDE * 2;
  const stage: Stage = { width, height: ABOVE, dark: isDark(part, view), ledges: [] };
  canvas.style.cssText = `position:fixed;inset:${String(box.top - ABOVE + 8)}px auto auto ${String(box.left - ASIDE)}px;z-index:2147483647;inline-size:${String(width)}px;block-size:${String(ABOVE)}px;max-inline-size:none;max-block-size:none;margin:0;border:0;padding:0;overflow:hidden;background:none;pointer-events:none`;
  canvas.popover = "manual";
  doc.body.append(canvas);
  if (typeof canvas.showPopover === "function") canvas.showPopover();
  fit(canvas, pen, width, ABOVE);
  let bits = Array.from({ length: THROWN }, () =>
    effect.thrown?.(ASIDE + (0.08 + 0.84 * Math.random()) * box.width, ABOVE, stage),
  );
  return film(
    view,
    BURST,
    (passed, seconds) => {
      pen.clearRect(0, 0, width, ABOVE);
      canvas.style.opacity = String(Math.min(1, (BURST - passed) / 700));
      bits = bits.filter((bit) => effect.draw(bit, pen, stage, seconds));
    },
    () => {
      canvas.remove();
    },
  );
}

/** A number between two others, for the size and the speed of a bit. */
export const between = (low: number, high: number): number => low + (high - low) * Math.random();
/** One of a list. */
export const oneOf = (list: readonly string[]): string => list[Math.floor(Math.random() * list.length)] ?? "white";
