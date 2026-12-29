// Theme behind: `data-theme-behind` on a part of the page gives it dark or white words, by what lies behind it: a photo, a
// video or a colored section. It writes the light or the dark theme of the part's family as its data-theme, so its icons,
// lines and glass follow too. Only the piece of the photo under its words counts, and it is read again when the part or the
// photo changes or the page scrolls.
//
//   <header class="navbar navbar-fixed" data-theme-behind>…</header>
//   <div class="toolbar" data-theme-behind="wall">…</div>    the photo has id="wall"
//
// A picture from another site that does not allow it to be read (CORS) changes nothing, and neither does a theme with one
// mode. What the photo shows between its lightest and its darkest spot is up to you: a calm piece reads best.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { backgroundOf, pixelsOf, readyPicture, toLinear, type Picture } from "./picture.ts";
import { pairOf } from "./theme-pair.ts";

/** A picture is read once, this many pixels wide and high, and the part looks at so many points of it. */
const SIDE = 48;
const POINTS = [12, 6] as const;
/** The light at which dark and white words read equally well: the logarithm of a luminance with 0.05 on top. */
const MIDDLE = Math.log(0.24);
/** How far past the middle it goes before the words change back, so they don't flicker. */
const STAY = 0.12;
/** A video is read this often while it plays, in milliseconds. */
const VIDEO = 1000;

/** How light a picture is at each of its pixels, from the top left, and how much it covers there. */
export interface Light {
  readonly light: Float32Array;
  readonly alpha: Float32Array;
}
export function lightOf(pixels: ArrayLike<number>): Light {
  const count = Math.floor(pixels.length / 4);
  const [light, alpha] = [new Float32Array(count), new Float32Array(count)];
  const at = (i: number): number => toLinear((pixels[i] ?? 0) / 255);
  for (let i = 0; i < count; i++) {
    light[i] = Math.log(0.2126 * at(i * 4) + 0.7152 * at(i * 4 + 1) + 0.0722 * at(i * 4 + 2) + 0.05);
    alpha[i] = (pixels[i * 4 + 3] ?? 0) / 255;
  }
  return { light, alpha };
}

interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}
/** Where a whole picture lies when an element shows it with this `object-fit` or `background-size`, and position. */
export function drawnBox(box: Box, [w, h]: readonly [number, number], fit: string, position: string): Box {
  const [byWidth, byHeight] = [box.width / w, box.height / h];
  const scale =
    fit === "cover"
      ? Math.max(byWidth, byHeight)
      : fit === "contain"
        ? Math.min(byWidth, byHeight)
        : fit === "scale-down"
          ? Math.min(1, byWidth, byHeight)
          : 1;
  let [width, height] = fit === "fill" ? [box.width, box.height] : [w * scale, h * scale];
  if (/[\d]/.test(fit)) {
    // background-size in lengths or percentages; one that is auto follows the other.
    const [x = "auto", y = "auto"] = fit.split(",", 1)[0]?.trim().split(/\s+/) ?? [];
    const size = (value: string, of: number): number =>
      value.endsWith("%") ? (Number.parseFloat(value) / 100) * of : Number.parseFloat(value);
    width = x === "auto" ? (size(y, box.height) * w) / h : size(x, box.width);
    height = y === "auto" ? (width * h) / w : size(y, box.height);
  }
  const [px = "50%", py = "50%"] = position.split(",", 1)[0]?.trim().split(/\s+/) ?? [];
  const place = (value: string, room: number): number => {
    const n = Number.parseFloat(value);
    return Number.isNaN(n) ? room / 2 : value.endsWith("%") ? (n / 100) * room : n;
  };
  return {
    left: box.left + place(px, box.width - width),
    top: box.top + place(py, box.height - height),
    width,
    height,
  };
}

/** How light the piece of a picture under a part is, or null where it doesn't reach. `tiles`: it repeats. */
export function lightUnder({ light, alpha }: Light, picture: Box, part: Box, tiles = false): number | null {
  const side = Math.sqrt(light.length);
  let [sum, weight] = [0, 0];
  const [nx, ny] = POINTS;
  for (let i = 0; i < nx * ny; i++) {
    let x = (part.left + (part.width * ((i % nx) + 0.5)) / nx - picture.left) / picture.width;
    let y = (part.top + (part.height * (Math.floor(i / nx) + 0.5)) / ny - picture.top) / picture.height;
    if (tiles) [x, y] = [x - Math.floor(x), y - Math.floor(y)];
    if (!(x >= 0 && x < 1 && y >= 0 && y < 1)) continue;
    const at = Math.floor(y * side) * side + Math.floor(x * side);
    const share = alpha[at] ?? 0;
    sum += (light[at] ?? 0) * share;
    weight += share;
  }
  return weight ? sum / weight : null;
}

/** Whether white words read better, seen from what the part has now. */
export const wantsWhite = (light: number, now: boolean | null): boolean =>
  light < MIDDLE + (now === null ? 0 : now ? STAY : -STAY);

/** Pictures that were read, by their address. */
const known = new Map<string, Light>();

/** Mount it on each `[data-theme-behind]`, or let `@abgin/ui/auto` do it. */
export const themeBehind: Behavior = /* @__PURE__ */ defineBehavior({
  name: "theme-behind",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    if (!view) return;
    const prefix = readPrefix(doc.documentElement);
    const name = `data-${prefix}theme`;
    const original = element.getAttribute(name);
    let bright: boolean | null = null;
    let run: AbortController | null = null;
    let frame = 0;
    /** What was found last, and is watched for changes. */
    let watched: Element | null = null;
    let readAt = 0;

    const apply = (light: number | null): void => {
      if (light === null || scope.disposed) return;
      const next = wantsWhite(light, bright);
      const outer = original === null ? element.parentElement?.closest<HTMLElement>(`[${name}]`) : null;
      const pair = pairOf(outer ?? element, name, original);
      if (pair.includes("none")) return;
      bright = next;
      const theme = pair[next ? 1 : 0];
      if (element.getAttribute(name) !== theme) element.setAttribute(name, theme);
    };

    /** A color as light, or null when what is behind it shows through. */
    const solid = (color: string): number | null => {
      if (color === "transparent" || /^rgba\(.*, 0\)$/.test(color)) return null;
      const pixels = pixelsOf(doc, 1, (context) => {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
      });
      const read = pixels && lightOf(pixels);
      return read && (read.alpha[0] ?? 0) > 0.9 ? (read.light[0] ?? null) : null;
    };
    const isPicture = (el: Element): el is Picture =>
      el instanceof view.HTMLImageElement || el instanceof view.HTMLVideoElement;
    /** The photo or the color behind the part: the one it names, its own, or the first below its middle. */
    const behind = (part: DOMRect): Element | null => {
      const id = element.getAttribute(`data-${prefix}theme-behind`);
      if (id) return doc.getElementById(id);
      if (backgroundOf(element)) return element;
      const [x, y] = [part.left + part.width / 2, part.top + part.height / 2];
      const root = element.getRootNode() as Document | ShadowRoot;
      return (
        root
          .elementsFromPoint(x, y)
          .find(
            (el) =>
              !element.contains(el) &&
              (isPicture(el) || backgroundOf(el) || solid(view.getComputedStyle(el).backgroundColor) !== null),
          ) ?? null
      );
    };

    /** Where its words and its parts are: a heading may be wider than what it says. */
    const words = doc.createRange();
    const partBox = (): DOMRect => {
      words.selectNodeContents(element);
      const [all, box] = [element.getBoundingClientRect(), words.getBoundingClientRect()];
      return box.width && box.height && box.width < all.width ? box : all;
    };

    const update = (): void => {
      run?.abort();
      const { signal } = (run = new AbortController());
      const part = partBox();
      if (!part.width || !part.height) return;
      const found = behind(part);
      watch(found);
      if (!found) return;
      const style = view.getComputedStyle(found);
      const url = isPicture(found) ? null : backgroundOf(found);
      if (!url && !isPicture(found)) {
        apply(solid(style.backgroundColor));
        return;
      }
      const video = found instanceof view.HTMLVideoElement;
      const address = url ?? (found as Picture).currentSrc;
      const place = (light: Light | null, size: readonly [number, number]): void => {
        if (!light) return;
        const fixed = url !== null && style.backgroundAttachment === "fixed";
        const box = fixed
          ? { left: 0, top: 0, width: view.innerWidth, height: view.innerHeight }
          : found.getBoundingClientRect();
        const whole = url
          ? drawnBox(box, size, style.backgroundSize, style.backgroundPosition)
          : drawnBox(box, size, style.objectFit, style.objectPosition);
        apply(lightUnder(light, whole, partBox(), url !== null));
      };
      const read = async (): Promise<void> => {
        const source = await readyPicture(url ?? (found as Picture), doc, signal);
        if (!source) return;
        const size: [number, number] =
          source instanceof view.HTMLVideoElement
            ? [source.videoWidth, source.videoHeight]
            : [source.naturalWidth, source.naturalHeight];
        let light = video ? null : (known.get(address) ?? null);
        if (!light) {
          const draw = (from: Picture): Light | null => {
            const pixels = pixelsOf(doc, SIDE, (context) => {
              context.drawImage(from, 0, 0, SIDE, SIDE);
            });
            return pixels && lightOf(pixels);
          };
          light = draw(source);
          // One from another site that was asked for without CORS: once more, with it.
          if (!light && !video && !url) {
            const again = await readyPicture(address, doc, signal);
            light = again && draw(again);
          }
          if (light && !video) known.set(address, light);
        }
        if (!signal.aborted) place(light, size);
      };
      readAt = performance.now();
      void read();
    };
    const later = (): void => {
      frame ||= view.requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };

    const attributes = { attributes: true, attributeFilter: ["style", "class", "src", "srcset"] };
    const changes = scope.track(new view.MutationObserver(later));
    const sizes = scope.track(new view.ResizeObserver(later));
    const watch = (found: Element | null): void => {
      if (watched === found) return;
      watched = found;
      changes.disconnect();
      sizes.disconnect();
      for (const each of new Set([element, found])) {
        if (!each) continue;
        changes.observe(each, attributes);
        sizes.observe(each);
      }
      // Another picture takes its place.
      if (found?.parentElement) changes.observe(found.parentElement, { childList: true });
    };
    watch(element);
    later();

    // The page scrolls, a part comes to rest, a picture has loaded (these events don't bubble, so on the way down).
    for (const type of ["scroll", "load", "loadeddata", "transitionend", "animationend"])
      scope.listen(doc, type, later, { capture: true, passive: true });
    scope.listen(view, "resize", later, { passive: true });
    scope.listen(
      doc,
      "timeupdate",
      (event) => {
        if (event.target === watched && performance.now() - readAt > VIDEO) later();
      },
      true,
    );
    // The page has another theme: the part takes the one of that family.
    scope
      .track(
        new view.MutationObserver((records) => {
          if (records.some((record) => record.target !== element)) later();
        }),
      )
      .observe(doc.documentElement, { subtree: true, attributes: true, attributeFilter: [name] });

    scope.onDispose(() => {
      run?.abort();
      if (frame) view.cancelAnimationFrame(frame);
      if (original === null) element.removeAttribute(name);
      else element.setAttribute(name, original);
    });
  },
});
