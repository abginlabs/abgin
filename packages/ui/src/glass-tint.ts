// Glass tint: `data-glass-tint="auto"` on a part of the page tints all the glass in it with the color of that part, as
// glass takes on the color of the room it stands in (D-134). The color is the part's own background color, or else the
// color of its picture (the hue most of it has): its background image, or the first <img> or <video> in it. It is written as
// --ab-glass-tint-color, in oklch; the stylesheet mixes it with the page color. A theme color needs no script
// (`data-glass-tint="primary"`), and neither does a color of your own (`style="--ab-glass-tint-color: oklch(…)"`).
// A picture from another site that does not allow it to be read (CORS) gives no color: the glass keeps the page's tint.
//
//   <section data-glass-tint="auto" style="background-image: url(wall.jpg)">…</section>

import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

type Rgb = readonly [number, number, number];

const PROPERTY = "--ab-glass-tint-color";
/** The picture is read this small: its color needs no more. */
const SIDE = 16;

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

type Lab = readonly [number, number, number];

/** sRGB, each channel 0 to 1, in oklab. */
function labOf([r, g, b]: Rgb): Lab {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** An oklab color as an oklch() one. */
function written([L, a, b]: Lab): string {
  const c = Math.hypot(a, b);
  const h = c < 0.0002 ? 0 : ((((Math.atan2(b, a) * 180) / Math.PI) % 360) + 360) % 360;
  return `oklch(${(L * 100).toFixed(1)}% ${c.toFixed(3)} ${h.toFixed(1)})`;
}

/** sRGB, each channel 0 to 1, as an oklch() color. */
export function oklchOf(rgb: Rgb): string {
  return written(labOf(rgb));
}

/** Hues are counted in twelve slices of the circle. */
const SLICES = 12;
/** Below this mean chroma a picture counts as gray, and its mean color is its color. */
const GRAY = 0.02;

/**
 * The color of a picture, from its pixels (RGBA, 0 to 255): the hue that most of it has, as strongly as it has it, the
 * way a room looks green with green walls whatever else is in it. A mean of all the pixels would turn a blue sky over
 * orange flowers gray. A gray picture gives its mean color. Null when every pixel is clear.
 */
export function colorOf(data: ArrayLike<number>): string | null {
  const sum = [0, 0, 0, 0];
  const slices = Array.from({ length: SLICES }, () => [0, 0, 0, 0, 0]);
  for (let i = 0; i + 3 < data.length; i += 4) {
    const alpha = (data[i + 3] ?? 0) / 255;
    if (alpha === 0) continue;
    const [L, a, b] = labOf([(data[i] ?? 0) / 255, (data[i + 1] ?? 0) / 255, (data[i + 2] ?? 0) / 255]);
    const c = Math.hypot(a, b);
    sum[0] = (sum[0] ?? 0) + L * alpha;
    sum[1] = (sum[1] ?? 0) + a * alpha;
    sum[2] = (sum[2] ?? 0) + b * alpha;
    sum[3] = (sum[3] ?? 0) + alpha;
    const turn = (Math.atan2(b, a) / (2 * Math.PI) + 1) % 1;
    const slice = slices[Math.min(SLICES - 1, Math.floor(turn * SLICES))];
    if (!slice) continue;
    // A slice weighs what its pixels have of color.
    slice[0] = (slice[0] ?? 0) + c * alpha;
    slice[1] = (slice[1] ?? 0) + L * alpha;
    slice[2] = (slice[2] ?? 0) + a * alpha;
    slice[3] = (slice[3] ?? 0) + b * alpha;
    slice[4] = (slice[4] ?? 0) + alpha;
  }
  const total = sum[3] ?? 0;
  if (total === 0) return null;
  const top = slices.reduce((best, slice) => ((slice[0] ?? 0) > (best[0] ?? 0) ? slice : best));
  const chroma = slices.reduce((all, slice) => all + (slice[0] ?? 0), 0) / total;
  if (chroma < GRAY || !top[4]) return written([(sum[0] ?? 0) / total, (sum[1] ?? 0) / total, (sum[2] ?? 0) / total]);
  const weight = top[4];
  return written([(top[1] ?? 0) / weight, (top[2] ?? 0) / weight, (top[3] ?? 0) / weight]);
}

/** Draws a color or a picture small and reads its color. */
function read(doc: Document, draw: (context: CanvasRenderingContext2D) => void): string | null {
  const canvas = doc.createElement("canvas");
  canvas.width = SIDE;
  canvas.height = SIDE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  try {
    draw(context);
    return colorOf(context.getImageData(0, 0, SIDE, SIDE).data);
  } catch {
    // A picture from another site that may not be read.
    return null;
  }
}

/** The part's own background color, when it has one that can be seen. */
function ownColor(element: HTMLElement): string | null {
  const color = getComputedStyle(element).backgroundColor;
  return read(element.ownerDocument, (context) => {
    context.fillStyle = color;
    context.fillRect(0, 0, SIDE, SIDE);
  });
}

/** The address of the part's background picture, or of the first picture in it. */
function pictureOf(element: HTMLElement): HTMLImageElement | HTMLVideoElement | string | null {
  const url = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(element).backgroundImage)?.[1];
  if (url) return url;
  return element.querySelector<HTMLImageElement | HTMLVideoElement>("img, video");
}

async function picture(element: HTMLElement, signal: AbortSignal): Promise<string | null> {
  const doc = element.ownerDocument;
  const found = pictureOf(element);
  if (!found) return null;
  let source: HTMLImageElement | HTMLVideoElement;
  if (typeof found === "string") {
    source = new (doc.defaultView ?? window).Image();
    source.crossOrigin = "anonymous";
    source.src = found;
  } else source = found;
  if (source instanceof HTMLImageElement) {
    if (!source.complete)
      await new Promise((done) => {
        // A picture that fails ends the wait too, with no width.
        source.addEventListener("load", done, { once: true, signal });
        source.addEventListener("error", done, { once: true, signal });
      });
    if (!source.naturalWidth) return null;
  } else if (source.readyState < 2) return null;
  if (signal.aborted) return null;
  return read(doc, (context) => {
    context.drawImage(source, 0, 0, SIDE, SIDE);
  });
}

/** Mount it on each `[data-glass-tint="auto"]`, or let `@abgin/ui/auto` do it. */
export const glassTint: Behavior = /* @__PURE__ */ defineBehavior({
  name: "glass-tint",
  setup(element: HTMLElement, scope: Scope) {
    let run: AbortController | null = null;
    const update = (): void => {
      run?.abort();
      const current = new AbortController();
      run = current;
      const own = ownColor(element);
      const done = (color: string | null): void => {
        if (current.signal.aborted || scope.disposed) return;
        if (color) element.style.setProperty(PROPERTY, color);
        else element.style.removeProperty(PROPERTY);
      };
      if (own) done(own);
      else void picture(element, current.signal).then(done, () => undefined);
    };
    // Writing the tint changes the style attribute too: only a change of the color or the picture counts.
    let seen = "";
    const changed = (): void => {
      const style = getComputedStyle(element);
      const first = element.querySelector<HTMLImageElement | HTMLVideoElement>("img, video");
      const now = `${style.backgroundColor} ${style.backgroundImage} ${first?.currentSrc ?? first?.getAttribute("src") ?? ""}`;
      if (now === seen) return;
      seen = now;
      update();
    };
    changed();
    // A new picture: one that loads (load does not bubble, so it is caught on the way down), or a changed address.
    scope.listen(element, "load", update, true);
    scope.listen(element, "loadeddata", update, true);
    const observer = new MutationObserver(changed);
    observer.observe(element, { attributes: true, attributeFilter: ["style", "class", "src"], subtree: true });
    scope.track(observer);
    scope.onDispose(() => {
      run?.abort();
      element.style.removeProperty(PROPERTY);
    });
  },
});
