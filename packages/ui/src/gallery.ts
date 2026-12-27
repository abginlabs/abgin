// Gallery (docs/components/gallery.md): a press on a small picture opens the large one, and people swipe, zoom and pull it
// away. The small pictures are plain links to the large ones, so the page works without this script. Nothing is prepared:
// the links are read when one is pressed, whoever drew them.
//
// The browser itself moves the row of pictures under a finger (scroll snap). The script only takes what the browser has no
// gesture for: a pull down or up, a pinch, a picture that is zoomed, and a drag with the mouse.

import type { Scope } from "@abgin/core/lifecycle";
import { createScope } from "@abgin/core/lifecycle";
import {
  animate,
  createSpring,
  motionScale,
  readSpring,
  rubberBand,
  velocityOf,
  type PointerSample,
} from "@abgin/core/motion";
import { createAnnouncer } from "./announce.ts";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { dialogs } from "./dialog.ts";
import { directionOf, inlineSign } from "./direction.ts";

export interface GalleryItem {
  /** The address of the large picture. */
  readonly src: string;
  readonly srcset?: string;
  /** The small picture, which stands in for the large one until it is there. */
  readonly small?: string;
  readonly alt?: string;
  readonly caption?: string;
  /** Width by height of the large one, if known. */
  readonly ratio?: number;
  /** Where it stands on the page. */
  readonly element?: HTMLElement;
}
export interface GalleryDetail {
  /** Counted from 0. */
  readonly index: number;
  readonly count: number;
  readonly item: GalleryItem;
}
export interface GalleryOptions {
  readonly index?: number;
  /** The classes of a gallery that say how it opens and what is around the picture, such as `gallery-iris`. */
  readonly look?: string;
  /** The words for a screen reader, by the names of the attributes. */
  readonly words?: (name: string) => string | null;
  /** The event `abgin:gallery` is sent here. */
  readonly target?: HTMLElement;
}

export const GALLERY_EVENT = "abgin:gallery";

const WORDS = {
  "data-label": "Pictures",
  "data-label-count": "{index} of {count}",
  "data-label-close": "Close",
  "data-label-previous": "Previous picture",
  "data-label-next": "Next picture",
  "data-label-in": "Zoom in",
  "data-label-out": "Zoom out",
  "data-label-error": "This picture did not load",
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const finite = (value: number): number | undefined => (Number.isFinite(value) && value > 0 ? value : undefined);
/** `1600x900` as a ratio. */
const ratioOf = (size: string | undefined): number | undefined => {
  const [w, h] = (size ?? "").split(/[x×/]/).map(Number);
  return finite((w ?? 0) / (h ?? 0));
};

function linksOf(gallery: HTMLElement): HTMLElement[] {
  return [...gallery.querySelectorAll<HTMLElement>("a[href], [data-gallery-src]")].filter(
    (link) =>
      link.closest(".gallery") === gallery &&
      !link.closest("[data-gallery-ignore]") &&
      (link.dataset["gallerySrc"] !== undefined || link.querySelector("img") !== null),
  );
}
const sourceOf = (link: HTMLElement): string => link.dataset["gallerySrc"] ?? (link as HTMLAnchorElement).href;

function itemOf(link: HTMLElement): GalleryItem {
  const { galleryAlt, galleryCaption, gallerySrcset, gallerySize } = link.dataset;
  const img = link.querySelector("img");
  const ratio = ratioOf(gallerySize);
  const caption = galleryCaption ?? link.closest("figure")?.querySelector("figcaption")?.textContent.trim();
  return {
    src: sourceOf(link),
    alt: galleryAlt ?? img?.alt ?? "",
    element: link,
    ...(img ? { small: img.currentSrc || img.src } : {}),
    ...(caption ? { caption } : {}),
    ...(gallerySrcset ? { srcset: gallerySrcset } : {}),
    ...(ratio ? { ratio } : {}),
  };
}

/** The part of the page that looks like the place the photo was in: a page may have a dark part, or one from right to left. */
function regionOf(from: HTMLElement | undefined, doc: Document): HTMLElement {
  const sign = (el: Element): string => {
    const style = getComputedStyle(el);
    const token = (name: string): string => style.getPropertyValue(name);
    return [
      style.direction,
      token("--ab-color-base-100"),
      token("--ab-surface-overlay-shadow"),
      token("--ab-surface-control-shadow"),
    ].join();
  };
  let region = from;
  const own = from?.isConnected ? sign(from) : "";
  while (region?.parentElement && sign(region.parentElement) === own) region = region.parentElement;
  return !own || !region || region === doc.documentElement ? doc.body : region;
}

let close: ((instant?: boolean) => void) | null = null;

/** Closes the gallery that is open. */
export function closeGallery(): void {
  close?.();
}

/** Opens these pictures large, on their own or from a gallery on the page. */
export function openGallery(from: HTMLElement | readonly GalleryItem[], options: GalleryOptions = {}): void {
  close?.(true);
  const element = from instanceof HTMLElement ? from : null;
  const items = from instanceof HTMLElement ? linksOf(from).map(itemOf) : from;
  if (!items.length) return;
  const doc = element?.ownerDocument ?? document;
  close = view(doc, items, {
    target: element ?? doc.body,
    words: (name) => element?.getAttribute(name) ?? null,
    look: element?.className ?? "",
    ...options,
  });
}

function view(doc: Document, items: readonly GalleryItem[], options: GalleryOptions): (instant?: boolean) => void {
  const scope = createScope();
  const count = items.length;
  const say = (name: keyof typeof WORDS, values: Record<string, number> = {}): string =>
    (options.words?.(name) ?? WORDS[name]).replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, into?: HTMLElement) => {
    const part = doc.createElement(tag);
    part.className = cls;
    into?.append(part);
    return part;
  };
  const button = (cls: string, name: keyof typeof WORDS, into: HTMLElement, go: () => void): HTMLButtonElement => {
    const made = make("button", `btn btn-circle ${cls}`, into);
    made.type = "button";
    made.setAttribute("aria-label", say(name));
    scope.listen(made, "click", go);
    return made;
  };

  // The parts.
  const look = (options.look ?? "").split(/\s+/).filter((name) => /^gallery-(?!grid|rows|columns)/.test(name));
  const box = make("dialog", ["gallery-view", ...look].join(" "));
  box.setAttribute("aria-label", say("data-label"));
  // In the dark the buttons are those of a dark theme.
  if (look.includes("gallery-dark")) box.dataset["theme"] = "dark";
  // The view itself takes the focus, so no button shows a ring after a press with the mouse.
  box.tabIndex = -1;
  box.autofocus = true;
  const room = make("div", "gallery-room", box);
  // The colors of the picture, unless the look says something else.
  const glows = look.some((name) => /-(page|dark|blur)$/.test(name))
    ? null
    : ([make("canvas", "", room), make("canvas", "", room)] as const);
  const track = make("div", "gallery-track", box);
  track.tabIndex = -1;
  const bar = make("div", "gallery-bar", box);
  const counter = make("span", "badge gallery-count", bar);
  counter.setAttribute("aria-hidden", "true");
  const zoomOut = button("gallery-out", "data-label-out", bar, () => {
    zoomTo(1);
  });
  const zoomIn = button("gallery-in", "data-label-in", bar, () => {
    zoomTo(Math.min(most(), scale.target * 1.8));
  });
  button("gallery-close", "data-label-close", bar, () => {
    leave();
  });
  const foot = make("div", "gallery-foot", box);
  const caption = make("p", "gallery-caption", foot);
  const strip = make("div", "gallery-strip", foot);
  strip.setAttribute("aria-hidden", "true");
  const previous = button("gallery-previous", "data-label-previous", box, () => {
    go(index - 1);
  });
  const next = button("gallery-next", "data-label-next", box, () => {
    go(index + 1);
  });
  if (count < 2) box.dataset["single"] = "";

  const slides = items.map((item, at) => {
    const slide = make("div", "gallery-slide", track);
    slide.setAttribute("role", "group");
    slide.setAttribute("aria-label", say("data-label-count", { index: at + 1, count }));
    const photo = make("div", "gallery-photo", slide);
    return { item, slide, photo, thumb: null as HTMLElement | null, large: null as HTMLImageElement | null };
  });
  type Slide = (typeof slides)[number];
  const at = (n: number): Slide => slides[clamp(n, 0, count - 1)] as Slide;

  let opening = "grow";
  let index = clamp(options.index ?? 0, 0, count - 1);
  let still = true;
  let busy: Animation[] = [];
  let gone = false;
  let sign: 1 | -1 = 1;

  const x = createSpring({ restDelta: 0.1 });
  const y = createSpring({ restDelta: 0.1 });
  const scale = createSpring({ value: 1, restDelta: 0.001 });
  const place = createSpring({ restDelta: 0.3 });

  // --- The pictures: the small one at once, the large one for the picture itself and its neighbors. ---

  const setRatio = (slide: Slide, ratio: number | undefined): void => {
    if (ratio) slide.photo.style.setProperty("--ab-private-gallery-ratio", ratio.toFixed(4));
  };
  const load = (n: number): void => {
    const slide = slides[n];
    if (!slide || slide.large) return;
    const { item, photo } = slide;
    const small = item.small ? make("img", "", photo) : null;
    if (small && item.small) {
      small.alt = "";
      small.src = item.small;
      small.draggable = false;
      const known = item.ratio ?? finite(small.naturalWidth / small.naturalHeight);
      if (known) setRatio(slide, known);
      else
        scope.listen(small, "load", () => {
          if (!large.naturalWidth) setRatio(slide, small.naturalWidth / small.naturalHeight);
        });
    }
    const large = (slide.large = make("img", "", photo));
    large.alt = item.alt ?? "";
    large.draggable = false;
    large.decoding = "async";
    if (item.srcset) {
      large.sizes = "100vw";
      large.srcset = item.srcset;
    }
    large.src = item.src;
    const done = (): void => {
      if (!large.naturalWidth) return;
      // A small picture that was cut to a square has another shape. It changes when nothing flies.
      const fit = (): void => {
        setRatio(slide, large.naturalWidth / large.naturalHeight);
      };
      if (still) fit();
      else later.push(fit);
      photo.dataset["loaded"] = "";
      paint(slide);
    };
    if (large.complete && large.naturalWidth) done();
    else {
      scope.listen(large, "load", done);
      scope.listen(large, "error", () => {
        photo.dataset["error"] = say("data-label-error");
      });
    }
  };
  const later: (() => void)[] = [];
  /** One without a small picture shows the large one in the strip, once that is there. */
  const paint = ({ item, photo, large, thumb }: Slide): void => {
    const src = item.small ?? (photo.dataset["loaded"] === "" ? large?.currentSrc : "");
    if (thumb && src) thumb.style.backgroundImage = `url("${src.replace(/["\n]/g, encodeURIComponent)}")`;
  };

  // --- Where everything is. ---

  const step = (): number => track.clientWidth + (Number.parseFloat(getComputedStyle(track).columnGap) || 0);
  const scrollFor = (n: number): number => n * step() * sign;
  const spot = () => {
    const { photo, slide } = at(index);
    const [w, h] = [photo.offsetWidth, photo.offsetHeight];
    return {
      w,
      h,
      cx: photo.offsetLeft + w / 2,
      cy: photo.offsetTop + h / 2,
      W: slide.clientWidth,
      H: slide.clientHeight,
    };
  };
  /** How far a picture of this size may move: until its edge is at the edge of the view. */
  const reach = (s: number) => {
    const { w, h, cx, cy, W, H } = spot();
    const side = (size: number, center: number, whole: number): [number, number] => {
      const half = (size * s) / 2;
      if (half * 2 <= whole) return s > 1 ? [whole / 2 - center, whole / 2 - center] : [0, 0];
      return [whole - center - half, half - center];
    };
    return { x: side(w, cx, W), y: side(h, cy, H) };
  };
  const most = (): number => {
    const { large, photo } = at(index);
    return clamp((large?.naturalWidth ?? 0) / Math.max(1, photo.offsetWidth), 2.5, 6);
  };

  const draw = (): void => {
    const { photo } = at(index);
    const s = scale.value;
    photo.style.transform =
      s === 1 && !x.value && !y.value
        ? ""
        : `translate(${x.value.toFixed(2)}px, ${y.value.toFixed(2)}px) scale(${s.toFixed(4)})`;
    const pull = s > 1 ? 0 : Math.min(1, Math.max(Math.abs(y.value) / (track.clientHeight * 0.5), (1 - s) * 1.4));
    room.style.opacity = pull ? String(1 - pull) : "";
    for (const part of [bar, foot, previous, next]) part.style.opacity = pull ? String(Math.max(0, 1 - pull * 4)) : "";
  };
  const running = (dt: number): boolean => {
    const moved = [x, y, scale].map((spring) => spring.step(dt)).includes(true);
    if (moved) draw();
    return ![x, y, scale].every((spring) => spring.settled);
  };
  const settle = (tx: number, ty: number, ts: number, vx = 0, vy = 0): void => {
    const parameters = readSpring(box, "snappy");
    if (motionScale(box)) {
      x.to(tx, { velocity: vx, parameters });
      y.to(ty, { velocity: vy, parameters });
      scale.to(ts, { velocity: 0, parameters });
      animate(running);
    } else {
      x.set(tx);
      y.set(ty);
      scale.set(ts);
      draw();
    }
    zoomed(ts > 1);
  };
  const zoomed = (on: boolean): void => {
    at(index).slide.toggleAttribute("data-zoomed", on);
    box.toggleAttribute("data-zoomed", on);
    zoomOut.disabled = !on;
    zoomIn.disabled = on && scale.target >= most() - 0.01;
  };
  /** Zooms, and keeps the point `px, py` of the view where it is. */
  const zoomTo = (to: number, px?: number, py?: number): void => {
    const { cx, cy, W, H } = spot();
    if (to <= 1.01) {
      settle(0, 0, 1);
      return;
    }
    const [dx, dy] = [(px ?? W / 2) - cx, (py ?? H / 2) - cy];
    const grow = to / scale.value;
    const r = reach(to);
    settle(clamp(dx - (dx - x.value) * grow, ...r.x), clamp(dy - (dy - y.value) * grow, ...r.y), to);
  };

  // --- From picture to picture. ---

  const rolling = (dt: number): boolean => {
    const moved = place.step(dt);
    if (moved) track.scrollLeft = place.value;
    if (place.settled) track.style.scrollSnapType = "";
    return !place.settled;
  };
  const glide = (n: number, velocity = 0): void => {
    const to = scrollFor(n);
    if (!motionScale(box)) {
      track.style.scrollSnapType = "";
      track.scrollLeft = to;
      return;
    }
    if (place.settled) place.set(track.scrollLeft);
    track.style.scrollSnapType = "none";
    place.to(to, { velocity, parameters: readSpring(box, "snappy") });
    animate(rolling);
  };
  const go = (n: number): void => {
    const to = clamp(n, 0, count - 1);
    if (to === index && place.settled) return;
    if (scale.target > 1) settle(0, 0, 1);
    // A far one comes from next door.
    if (Math.abs(to - index) > 1) {
      place.set(scrollFor(to - Math.sign(to - index)));
      track.style.scrollSnapType = "none";
      track.scrollLeft = place.value;
    }
    glide(to);
  };

  const mark = (): void => {
    // The small picture on the page makes room for the large one that came from it.
    for (const { item } of slides)
      item.element?.toggleAttribute("data-gallery-away", !gone && opening === "grow" && item === at(index).item);
  };
  let tell: ((words: string) => void) | null = null;
  const show = (): void => {
    const { item, slide } = at(index);
    counter.textContent = say("data-label-count", { index: index + 1, count });
    caption.textContent = item.caption ?? "";
    slides.forEach((each) => {
      each.slide.inert = each.slide !== slide;
    });
    previous.disabled = index === 0;
    next.disabled = index === count - 1;
    for (const n of [index, index + 1, index - 1]) load(n);
    glow();
    // Only the small ones that can be seen are there, so a thousand pictures cost no more than fifty.
    if (count > 1)
      slides.forEach((each, n) => {
        const near = Math.abs(n - index) < 25;
        if (near && !each.thumb) {
          each.thumb = make("i", "", strip);
          each.thumb.style.setProperty("--i", String(n));
          paint(each);
        } else if (!near) {
          each.thumb?.remove();
          each.thumb = null;
        }
      });
    mark();
    zoomed(false);
    options.target?.dispatchEvent(
      new CustomEvent<GalleryDetail>(GALLERY_EVENT, { bubbles: true, detail: { index, count, item } }),
    );
  };
  /** The colors of the picture behind it. A few dots of it, drawn large, are its blur, and cost nothing while it moves. */
  const glow = (): void => {
    if (!glows) return;
    const { photo } = at(index);
    const img = photo.querySelector("img");
    if (!img?.naturalWidth) {
      img?.addEventListener("load", glow, { once: true });
      return;
    }
    const [off, on] = glows[0].hasAttribute("data-on") ? glows : [glows[1], glows[0]];
    const pen = on.getContext("2d");
    if (!pen) return;
    on.width = 96;
    on.height = 60;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(img, 0, 0, 24, 15);
    pen.drawImage(on, 0, 0, 24, 15, 0, 0, 6, 4);
    pen.drawImage(on, 0, 0, 6, 4, 0, 0, 24, 16);
    pen.drawImage(on, 1, 1, 22, 14, 0, 0, 96, 60);
    on.toggleAttribute("data-on", true);
    off.toggleAttribute("data-on", false);
  };
  const reveal = (): void => {
    at(index).item.element?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  };
  const sync = (): void => {
    const position = (track.scrollLeft * sign) / step();
    strip.style.setProperty("--p", position.toFixed(3));
    if (mode === "pan" || mode === "swipe") return;
    const now = clamp(Math.round(position), 0, count - 1);
    if (now !== index) {
      at(index).slide.removeAttribute("data-zoomed");
      index = now;
      x.set(0);
      y.set(0);
      scale.set(1);
      show();
      // The page behind goes along while nobody sees it, so the picture has a place to go back to.
      if (opening === "grow") reveal();
      tell?.(
        `${say("data-label-count", { index: index + 1, count })}. ${at(index).item.alt || at(index).item.caption || ""}`,
      );
    }
    // A picture that was zoomed gets its size back once it is out of sight.
    for (const n of [index - 1, index + 1])
      if (slides[n]?.photo.style.transform && Math.abs(position - n) > 0.98) at(n).photo.style.transform = "";
  };

  // --- Opening and closing. ---

  const timing = (name: string): KeyframeAnimationOptions => {
    const style = getComputedStyle(box);
    const time = style.getPropertyValue(`--ab-spring-${name}-duration`).trim();
    const n = Number.parseFloat(time) * (time.endsWith("ms") ? 1 : 1000);
    return {
      duration: n || 400,
      easing: style.getPropertyValue(`--ab-spring-${name}`).trim() || "ease-out",
      fill: "both",
    };
  };
  const play = (part: Element, frames: Keyframe[], time: KeyframeAnimationOptions): Animation => {
    let animation: Animation;
    try {
      animation = part.animate(frames, time);
    } catch {
      // A browser that doesn't know the curve of the spring.
      animation = part.animate(frames, { ...time, easing: "ease-out" });
    }
    busy.push(animation);
    return animation;
  };
  /** The large picture as it lies over the small one: its place, its size, and what the small one cuts off. */
  const home = (): Keyframe | null => {
    const link = at(index).item.element;
    const img = link?.querySelector("img") ?? link;
    if (!link || !img?.isConnected) return null;
    const r = img.getBoundingClientRect();
    if (r.width < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return null;
    const { w, h, cx, cy } = spot();
    if (!w || !h) return null;
    const k = Math.max(r.width / w, r.height / h);
    const [ix, iy] = [(w - r.width / k) / 2, (h - r.height / k) / 2];
    const around = [img, link].map((el) => Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
    return {
      transform: `translate(${String(r.left + r.width / 2 - cx)}px, ${String(r.top + r.height / 2 - cy)}px) scale(${String(k)})`,
      clipPath: `inset(${String(iy)}px ${String(ix)}px round ${String(Math.max(...around) / k)}px)`,
    };
  };
  const whole = (): string => `inset(0px 0px round ${getComputedStyle(at(index).photo).borderTopLeftRadius})`;
  /** The view as it is before it opens and after it closed, for the openings that are not `grow`. */
  const shut = (): [Element, Keyframe, Keyframe][] => {
    const { photo, item } = at(index);
    const r = item.element?.getBoundingClientRect();
    const [px, py] = r?.width ? [r.left + r.width / 2, r.top + r.height / 2] : [innerWidth / 2, innerHeight / 2];
    const far = Math.hypot(Math.max(px, innerWidth - px), Math.max(py, innerHeight - py));
    const point = `at ${String(px)}px ${String(py)}px`;
    if (!motionScale(box)) return [[box, { opacity: 0 }, { opacity: 1 }]];
    switch (opening) {
      case "iris":
        return [
          [box, { clipPath: `circle(0px ${point})` }, { clipPath: `circle(${String(far)}px ${point})` }],
          [photo, { transform: "scale(1.25)" }, { transform: "scale(1)" }],
        ];
      case "curtain":
        return [
          [box, { clipPath: "inset(0 50%)" }, { clipPath: "inset(0 0%)" }],
          [photo, { transform: "scale(1.18)" }, { transform: "scale(1)" }],
        ];
      case "sharp":
        return [
          [box, { opacity: 0 }, { opacity: 1 }],
          [photo, { filter: "blur(36px)", transform: "scale(1.12)" }, { filter: "blur(0px)", transform: "scale(1)" }],
        ];
      default:
        return [
          [box, { opacity: 0 }, { opacity: 1 }],
          [photo, { transform: "scale(0.94)" }, { transform: "scale(1)" }],
        ];
    }
  };
  const extras = [bar, foot, previous, next];
  const rest = (): void => {
    for (const each of busy) each.cancel();
    busy = [];
    still = true;
    for (const each of later.splice(0)) each();
  };
  const enter = (): void => {
    still = false;
    const start = opening === "grow" && motionScale(box) ? home() : null;
    const time = timing("smooth");
    if (start) {
      play(at(index).photo, [start, { transform: "none", clipPath: whole() }], time);
      play(room, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out", fill: "both" });
      for (const each of extras)
        play(each, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 140, fill: "both" });
    } else for (const [part, from, to] of shut()) play(part, [from, to], time);
    void Promise.allSettled(busy.map((each) => each.finished)).then(() => {
      if (!gone) rest();
    });
  };
  const finish = (): void => {
    gone = true;
    mark();
    if (box.open) box.close();
    box.remove();
    scope.dispose();
    if (close === leave) close = null;
    const link = at(index).item.element;
    if (link?.isConnected) link.focus({ preventScroll: true });
  };
  const leave = (instant = false): void => {
    if (gone) return;
    gone = true;
    const { photo, slide } = at(index);
    const reduced = !motionScale(box);
    if (instant || !box.open) {
      finish();
      return;
    }
    place.finish();
    // From where it is now, also in the middle of its opening.
    const now = getComputedStyle(photo);
    const from: Keyframe = { transform: now.transform, clipPath: now.clipPath === "none" ? whole() : now.clipPath };
    const [faded, shown] = [getComputedStyle(room).opacity, getComputedStyle(bar).opacity];
    for (const spring of [x, y, scale]) spring.finish();
    slide.removeAttribute("data-zoomed");
    const old = busy;
    busy = [];
    if (opening === "grow" && !reduced) reveal();
    const end = opening === "grow" && !reduced ? home() : null;
    const time = timing("snappy");
    const soon = { duration: 180, easing: "ease-out", fill: "both" } as const;
    if (end) {
      play(photo, [from, end], time);
      play(room, [{ opacity: faded }, { opacity: 0 }], { ...soon, duration: 260 });
    } else if (faded !== "1" || opening === "grow" || reduced) {
      play(
        photo,
        [
          { ...from, opacity: 1 },
          { ...from, opacity: 0 },
        ],
        soon,
      );
      play(room, [{ opacity: faded }, { opacity: 0 }], soon);
    } else
      for (const [part, to, start] of shut())
        play(part, [part === photo ? { ...start, transform: from["transform"] ?? "none" } : start, to], {
          ...time,
          easing: "cubic-bezier(.4, 0, .2, 1)",
          duration: 320,
        });
    for (const each of extras) play(each, [{ opacity: shown }, { opacity: 0 }], { ...soon, duration: 120 });
    for (const each of old) each.cancel();
    void Promise.allSettled(busy.map((each) => each.finished)).then(finish);
  };

  // --- Fingers and the mouse. ---

  let mode: "" | "native" | "pan" | "swipe" | "pull" | "pinch" = "";
  const fingers = new Map<number, { x: number; y: number }>();
  let samples: PointerSample[] = [];
  let down = { x: 0, y: 0, t: 0 };
  let base = { x: 0, y: 0, s: 1, scroll: 0, apart: 1 };
  let tapped = { t: 0, x: 0, y: 0 };
  let single: ReturnType<typeof setTimeout> | undefined;

  const middle = (): { x: number; y: number; apart: number } => {
    const [a, b = a] = [...fingers.values()];
    if (!a || !b) return { x: 0, y: 0, apart: 1 };
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  const hold = (): void => {
    for (const spring of [x, y, scale]) spring.set(spring.value);
    const m = middle();
    down = { x: m.x, y: m.y, t: performance.now() };
    base = { x: x.value, y: y.value, s: scale.value, scroll: track.scrollLeft, apart: m.apart };
    samples = [];
  };
  const capture = (id: number): void => {
    try {
      track.setPointerCapture(id);
    } catch {
      // The finger is already gone.
    }
  };
  /** Moves a picture, and the row with it once the picture has no more to show on that side. */
  const drag = (dx: number, dy: number): void => {
    const r = reach(base.s);
    const want = base.x + dx;
    const nx = clamp(want, ...r.x);
    const over = want - nx;
    track.style.scrollSnapType = "none";
    track.scrollLeft = base.scroll - over;
    // Nothing is behind the first and the last one: the picture itself gives in a little.
    const stuck = over - (base.scroll - track.scrollLeft);
    x.set(nx + (Math.abs(stuck) > 1 ? rubberBand(stuck, track.clientWidth, 0.4) : 0));
    const wy = base.y + dy;
    const ny = clamp(wy, ...r.y);
    y.set(base.s > 1 ? ny + rubberBand(wy - ny, track.clientHeight, 0.4) : 0);
    draw();
  };
  scope.listen(track, "pointerdown", (raw) => {
    const event = raw as PointerEvent;
    if (event.button || gone) return;
    if (!still) rest();
    if (event.pointerType === "mouse") event.preventDefault();
    if (!fingers.size) mode = "";
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size === 2) {
      mode = "pinch";
      clearTimeout(single);
      for (const id of fingers.keys()) capture(id);
    }
    if (fingers.size < 3) hold();
  });
  scope.listen(track, "pointermove", (raw) => {
    const event = raw as PointerEvent;
    const finger = fingers.get(event.pointerId);
    if (!finger || gone) return;
    finger.x = event.clientX;
    finger.y = event.clientY;
    const m = middle();
    const [dx, dy] = [m.x - down.x, m.y - down.y];
    if (!mode) {
      if (Math.hypot(dx, dy) < (event.pointerType === "mouse" ? 4 : 8)) return;
      mode =
        base.s > 1.01
          ? "pan"
          : Math.abs(dy) > Math.abs(dx)
            ? "pull"
            : // The browser swipes. Outwards from the first or the last one it would leave the page, so that is ours.
              event.pointerType === "touch" && !(dx * sign > 0 ? index === 0 : index === count - 1)
              ? "native"
              : "swipe";
      if (mode === "native") return;
      capture(event.pointerId);
      place.set(track.scrollLeft);
      box.dataset["dragging"] = "";
    }
    if (mode === "native") return;
    samples = [...samples.slice(-12), { t: event.timeStamp, x: m.x, y: m.y }];
    if (mode === "pan" || mode === "swipe") {
      drag(dx, dy);
      return;
    }
    const { cx, cy, H } = spot();
    let s = 1 - Math.min(1, Math.abs(dy) / H) * 0.45;
    if (mode === "pinch") {
      s = (base.s * m.apart) / base.apart;
      const top = most();
      if (s > top) s = top + rubberBand(s - top, top, 0.3);
      if (s < 1) s = 1 - rubberBand(1 - s, 1, 0.8);
    }
    // The point under the finger stays under the finger.
    const grow = s / base.s;
    x.set(m.x - cx - (down.x - cx - base.x) * grow);
    y.set(m.y - cy - (down.y - cy - base.y) * grow);
    scale.set(s);
    draw();
  });
  const release = (event: PointerEvent, canceled: boolean): void => {
    if (!fingers.delete(event.pointerId) || gone) return;
    const [vx, vy] = canceled ? [0, 0] : velocityOf(samples, event.timeStamp);
    if (mode === "pinch") {
      if (fingers.size > 1) return;
      const s = scale.value;
      if (s < 0.72) {
        fingers.clear();
        leave();
        return;
      }
      // The finger that is left goes on, and moves the picture.
      const to = s < 1.05 ? 1 : Math.min(s, most());
      if (to === 1) {
        mode = "native";
        settle(0, 0, 1);
      } else if (fingers.size) {
        zoomed(true);
        hold();
        mode = "pan";
      } else {
        const r = reach(to);
        settle(clamp(x.value, ...r.x), clamp(y.value, ...r.y), to);
      }
      return;
    }
    if (fingers.size) return;
    delete box.dataset["dragging"];
    const last = mode;
    mode = "";
    if (last === "pull") {
      const far = Math.abs(y.value - base.y) > track.clientHeight * 0.14;
      if (!canceled && (far || (Math.abs(vy) > 600 && Math.sign(vy) === Math.sign(event.clientY - down.y)))) leave();
      else settle(0, 0, 1, vx, vy);
    } else if (last === "pan" || last === "swipe") {
      const over = base.scroll - track.scrollLeft;
      const r = reach(scale.value);
      const turn =
        Math.abs(over) > track.clientWidth * 0.3 ||
        (Math.abs(over) > 2 && Math.abs(vx) > 350 && Math.sign(vx) === Math.sign(over));
      const to = clamp(index - (turn ? Math.sign(over) * sign : 0), 0, count - 1);
      const free = Math.abs(over) > 2 ? 0 : 1;
      if (to === index)
        settle(
          clamp(x.value + vx * 0.22 * free, ...r.x),
          clamp(y.value + vy * 0.22, ...r.y),
          scale.value,
          vx * free,
          vy,
        );
      place.set(track.scrollLeft);
      glide(to, over ? -vx : 0);
    } else if (!last && !canceled) tap(event);
  };
  scope.listen(track, "pointerup", (event) => {
    release(event as PointerEvent, false);
  });
  scope.listen(track, "pointercancel", (event) => {
    release(event as PointerEvent, true);
  });
  // Two fingers and a pull are ours: the browser must not zoom or scroll the page under them.
  track.addEventListener(
    "touchmove",
    (event) => {
      if (event.cancelable && (event.touches.length > 1 || (mode && mode !== "native"))) event.preventDefault();
    },
    { passive: false },
  );

  const toggle = (px: number, py: number): void => {
    zoomTo(scale.target > 1.01 ? 1 : Math.min(most(), 2.5), px, py);
  };
  const tap = (event: PointerEvent): void => {
    const onPhoto = (event.target as Element).closest(".gallery-photo") !== null;
    if (event.pointerType === "mouse") {
      if (onPhoto) toggle(event.clientX, event.clientY);
      else leave();
      return;
    }
    clearTimeout(single);
    const twice =
      event.timeStamp - tapped.t < 320 && Math.hypot(event.clientX - tapped.x, event.clientY - tapped.y) < 40;
    tapped = { t: twice ? 0 : event.timeStamp, x: event.clientX, y: event.clientY };
    if (twice) toggle(event.clientX, event.clientY);
    // One tap takes everything but the picture away, and brings it back.
    else single = setTimeout(() => box.toggleAttribute("data-bare"), 280);
  };
  track.addEventListener(
    "wheel",
    (event) => {
      if (gone) return;
      const s = scale.value;
      const wheel = event.deltaMode > 0 || (!event.deltaX && Math.abs(event.deltaY) >= 60);
      if (event.ctrlKey || wheel) {
        // A pinch on a trackpad, or a wheel that clicks.
        event.preventDefault();
        const by = event.ctrlKey ? Math.exp(-event.deltaY * 0.01) : event.deltaY < 0 ? 1.35 : 1 / 1.35;
        const to = clamp((wheel && !event.ctrlKey ? scale.target : s) * by, 1, most());
        if (event.ctrlKey && motionScale(box)) {
          const { cx, cy } = spot();
          const r = reach(to);
          const [dx, dy] = [event.clientX - cx, event.clientY - cy];
          x.set(to <= 1 ? 0 : clamp(dx - ((dx - x.value) * to) / s, ...r.x));
          y.set(to <= 1 ? 0 : clamp(dy - ((dy - y.value) * to) / s, ...r.y));
          scale.set(to);
          zoomed(to > 1);
          draw();
        } else zoomTo(to, event.clientX, event.clientY);
      } else if (s > 1.01) {
        event.preventDefault();
        const r = reach(s);
        x.set(clamp(x.value - event.deltaX, ...r.x));
        y.set(clamp(y.value - event.deltaY, ...r.y));
        draw();
      }
    },
    { passive: false },
  );
  scope.listen(track, "scroll", sync);

  // The strip: a tap goes there, a finger on it runs through all of them.
  let run: { x: number; from: number; moved: boolean } | null = null;
  const pace = (): number =>
    (strip.firstElementChild as HTMLElement).offsetWidth +
    (Number.parseFloat(getComputedStyle(strip).getPropertyValue("--ab-private-gallery-between")) || 4);
  scope.listen(strip, "pointerdown", (raw) => {
    const event = raw as PointerEvent;
    if (event.button || count < 2) return;
    event.preventDefault();
    strip.setPointerCapture(event.pointerId);
    run = { x: event.clientX, from: index, moved: false };
  });
  scope.listen(strip, "pointermove", (raw) => {
    if (!run) return;
    const dx = (raw as PointerEvent).clientX - run.x;
    if (!run.moved && Math.abs(dx) < 5) return;
    run.moved = true;
    const to = clamp(Math.round(run.from - (dx * sign) / pace()), 0, count - 1);
    if (to === index) return;
    place.set(scrollFor(to));
    track.style.scrollSnapType = "";
    track.scrollLeft = place.value;
  });
  scope.listen(strip, "pointerup", (raw) => {
    const event = raw as PointerEvent;
    if (run && !run.moved) {
      const r = strip.getBoundingClientRect();
      go(index + Math.round(((event.clientX - r.left - r.width / 2) * sign) / pace()));
    }
    run = null;
  });

  scope.listen(box, "keydown", (raw) => {
    const event = raw as KeyboardEvent;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
    const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
    if (dx || dy) {
      const s = scale.target;
      const r = reach(s);
      const nx = clamp(x.target - dx * 120, ...r.x);
      // In a zoomed picture the arrows look around, and go on at its edge.
      if (s > 1.01 && (dy || Math.abs(nx - x.target) > 1)) settle(nx, clamp(y.target - dy * 120, ...r.y), s);
      else if (dx) go(Math.round(((place.settled ? scrollFor(index) : place.target) * sign) / step()) + dx * sign);
      else return;
    } else if (event.key === "Home") go(0);
    else if (event.key === "End") go(count - 1);
    else if (event.key === "+" || event.key === "=") zoomTo(Math.min(most(), scale.target * 1.5));
    else if (event.key === "-") zoomTo(scale.target / 1.5);
    else if (event.key === "0") zoomTo(1);
    else return;
    event.preventDefault();
  });
  // Escape, and the back gesture of a phone.
  scope.listen(box, "cancel", (event) => {
    event.preventDefault();
    leave();
  });
  scope.listen(box, "close", () => {
    if (!gone || box.isConnected) finish();
  });
  if (doc.defaultView)
    scope.listen(doc.defaultView, "resize", () => {
      if (gone) return;
      place.set(scrollFor(index));
      track.scrollLeft = place.value;
      settle(0, 0, 1);
      sync();
    });
  scope.onDispose(() => {
    clearTimeout(single);
  });

  // --- Go. ---

  const start = items[index]?.element;
  regionOf(start, doc).append(box);
  load(index);
  dialogs(doc, scope, ".gallery-view");
  box.showModal();
  sign = inlineSign(directionOf(box));
  const filter = getComputedStyle(box).getPropertyValue("--ab-gallery-filter").trim();
  if (filter) {
    room.style.setProperty("backdrop-filter", filter);
    room.style.setProperty("-webkit-backdrop-filter", filter);
  }
  opening = getComputedStyle(box).getPropertyValue("--ab-private-gallery-opening").trim() || opening;
  const announcer = createAnnouncer(scope, box);
  tell = (words) => {
    announcer.announce(words);
  };
  place.set(scrollFor(index));
  track.scrollLeft = place.value;
  show();
  sync();
  enter();
  return leave;
}

/** Mount it on the `gallery`, or let `@abgin/ui/auto` do it. */
export const gallery: Behavior = /* @__PURE__ */ defineBehavior({
  name: "gallery",
  setup(element: HTMLElement, scope: Scope) {
    const linkAt = (event: Event): HTMLElement | null => {
      const link = (event.target as Element).closest<HTMLElement>("a[href], [data-gallery-src]");
      return link && linksOf(element).includes(link) ? link : null;
    };
    // The large picture starts to load with the press, or a moment before it: under the mouse, or with the focus.
    const early = (event: Event): void => {
      const link = linkAt(event);
      if (!link || link.dataset["gallerySrcset"]) return;
      new Image().src = sourceOf(link);
    };
    scope.listen(element, "pointerdown", early);
    let hover: ReturnType<typeof setTimeout> | undefined;
    scope.listen(element, "pointerover", (event) => {
      clearTimeout(hover);
      if ((event as PointerEvent).pointerType === "mouse")
        hover = setTimeout(() => {
          early(event);
        }, 80);
    });
    scope.listen(element, "pointerleave", () => {
      clearTimeout(hover);
    });
    scope.onDispose(() => {
      clearTimeout(hover);
    });
    scope.listen(element, "click", (raw) => {
      const event = raw as MouseEvent;
      // A new tab, a new window and a download stay the browser's.
      if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      const link = linkAt(event);
      if (!link) return;
      event.preventDefault();
      openGallery(element, { index: linksOf(element).indexOf(link) });
    });
  },
});
