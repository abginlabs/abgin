// The air of a taste: one canvas that petals, snow or stars fall through, right in front of the page's ground and behind
// its panels and words. It fades in, falls, and is gone after five seconds: motion that starts by itself and goes on for
// longer needs a switch beside it (WCAG 2.2.2). While it rests there is no canvas and no frame.

/** What an effect knows about the place it falls through. */
export interface Stage {
  readonly width: number;
  readonly height: number;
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
}

/** How long an effect may go on by itself, and how it comes and goes, in milliseconds. */
const LASTS = 5000;
const COMES = 500;
const GOES = 900;

/** A color with no opacity, as a browser writes it: four numbers with a zero last, or `/ 0`. */
const CLEAR = /^[^,]+(?:,[^,]+){2}, 0\)$|\/ 0\)$/;

/** Whether an element paints a background of its own. */
function covers(element: Element, view: Window): boolean {
  const { backgroundColor, backgroundImage } = view.getComputedStyle(element);
  return backgroundImage !== "none" || !CLEAR.test(backgroundColor);
}

/** The element people see as the ground of the page: the body, or a wrapper with a background of its own. */
export function groundOf(doc: Document): HTMLElement {
  const view = doc.defaultView as Window;
  let ground = doc.body;
  let at: HTMLElement | undefined = doc.body;
  for (let depth = 0; at && depth < 6; depth++) {
    if (covers(at, view)) ground = at;
    at = [...at.children].find((child): child is HTMLElement => {
      const box = child.getBoundingClientRect();
      return (
        child instanceof HTMLElement &&
        box.width >= doc.documentElement.clientWidth * 0.95 &&
        Math.min(box.bottom, view.innerHeight) - Math.max(box.top, 0) >= view.innerHeight * 0.95
      );
    });
  }
  return ground;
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
  const ground = groundOf(doc);
  const canvas = doc.createElement("canvas");
  const pen = canvas.getContext("2d");
  if (!pen) return () => {};
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;z-index:-1;inline-size:100%;block-size:100%;pointer-events:none";
  // The ground becomes a layer of its own while it falls, so the canvas lies on it and under everything else.
  ground.setAttribute(mark, "");
  ground.append(canvas);

  let width = 0;
  let height = 0;
  const fit = (): void => {
    const density = Math.min(2, view.devicePixelRatio || 1);
    width = doc.documentElement.clientWidth;
    height = view.innerHeight;
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    pen.setTransform(density, 0, 0, density, 0, 0);
  };
  fit();
  view.addEventListener("resize", fit);

  const stage = (): Stage => ({ width, height, ledges: ledges() });
  const many = (): number => effect.many * Math.min(1, width / 1200 + 0.2);
  let bits = Array.from({ length: Math.round(many()) }, () => effect.born(stage(), true));
  const start = view.performance.now();
  let before = start;
  let frame = view.requestAnimationFrame(function step(now) {
    const seconds = Math.min(0.05, Math.max(0, now - before) / 1000);
    before = now;
    const passed = now - start;
    if (passed > LASTS) {
      stop();
      return;
    }
    const here = stage();
    pen.clearRect(0, 0, width, height);
    canvas.style.opacity = String(Math.max(0, Math.min(1, passed / COMES, (LASTS - passed) / GOES)));
    bits = bits.filter((bit) => effect.draw(bit, pen, here, seconds));
    if (passed < LASTS - GOES) while (bits.length < many()) bits.push(effect.born(here, false));
    frame = view.requestAnimationFrame(step);
  });
  let stopped = false;
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    view.cancelAnimationFrame(frame);
    view.removeEventListener("resize", fit);
    canvas.remove();
    ground.removeAttribute(mark);
    ended();
  };
  return stop;
}
