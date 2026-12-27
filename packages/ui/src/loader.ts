// Page loader: opens the cover on a page when the page is really there. It waits for four things, one after the other:
// the browser's own load event, the fonts, something to see (an app that a script builds is empty at first) with the
// pictures on the screen, and whatever the app asks for with `loaderWait()`. It never waits longer than `--ab-loader-most`.
// Nothing here belongs to a framework: a page of any kind only needs the HTML and this module.
//
//   <div class="loader" role="status"><img src="logo.svg" alt="Loading" /></div>
//
//   loaderWait(fetch("/api/orders"));

import type { Scope } from "@abgin/core/lifecycle";
import { motionScale } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** What the page waits for, each with the loader that asked for it, and what is told when one of them is done. */
const waits = new Map<Promise<unknown>, Element | undefined>();
const watchers = new Set<() => void>();
const done = new WeakSet<Promise<unknown>>();
/** The page's own say, for an app that has no module: `<div class="loader" data-loader-wait>` and this event. */
const READY = "abgin:ready";

/** What `abgin:loader` tells: the cover starts to open, or it covers everything again. */
export interface LoaderDetail {
  readonly open: boolean;
}

/**
 * Keeps the loader of the page closed until `work` is over, whether it went well or not. With `element` it is that
 * `loader-inside`.
 */
export function loaderWait(work: Promise<unknown>, element?: Element): void {
  waits.set(work, element);
  const over = (): void => {
    done.add(work);
    for (const tell of watchers) tell();
  };
  work.then(over, over);
}

/** A page that needed less than this, in ms, was not waited for: the cover only fades. */
const QUICK = 300;
/** How long the cover stays once everything is there, in ms: the percent glides to 100 meanwhile. */
const SHOWN = 300;
/** Where `data-loader-once` remembers that the cover was seen. */
const SEEN = "abgin-loader";

/** Whether this tab has shown the cover already; remembers it for the next page. */
function seen(): boolean {
  try {
    const before = sessionStorage.getItem(SEEN) !== null;
    sessionStorage.setItem(SEEN, "");
    return before;
  } catch {
    // Storage is off: every page is the first one.
    return false;
  }
}

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => {
    // A page in the background draws no frames: the timer goes on there.
    const timer = setTimeout(resolve, 100);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        clearTimeout(timer);
        resolve();
      }),
    );
  });

const seconds = (value: string): number => (Number.parseFloat(value) || 0) * (/[\d.]ms/.test(value) ? 0.001 : 1);

/** The place in a picture with the most color around it, as shares of its sides: the way through a logo leads there. */
async function thickest(source: string): Promise<[number, number]> {
  const size = 40;
  try {
    const picture = new Image(size, size);
    picture.src = source;
    await picture.decode();
    const pen = new OffscreenCanvas(size, size).getContext("2d");
    if (!pen) return [0.5, 0.5];
    pen.drawImage(picture, 0, 0, size, size);
    const { data } = pen.getImageData(0, 0, size, size);
    // How far each point is from the nearest empty one, counted from three neighbors that are known already.
    const room = new Float32Array((size + 1) * (size + 1));
    let best = 0;
    let at: [number, number] = [0.5, 0.5];
    for (let y = 1; y <= size; y++)
      for (let x = 1; x <= size; x++) {
        if ((data[((y - 1) * size + x - 1) * 4 + 3] ?? 0) < 128) continue;
        const i = y * (size + 1) + x;
        const square = 1 + Math.min(room[i - 1] ?? 0, room[i - size - 1] ?? 0, room[i - size - 2] ?? 0);
        room[i] = square;
        if (square > best) {
          best = square;
          at = [(x - square / 2) / size, (y - square / 2) / size];
        }
      }
    return at;
  } catch {
    // A picture of another website can't be read: its middle is the best guess.
    return [0.5, 0.5];
  }
}

interface Cover {
  close(): Promise<void>;
  open(): Promise<void>;
}
const covers = new WeakMap<Element, Cover>();

/** Mount it on the `loader`, or let `@abgin/ui/auto` do it. */
export const loader: Behavior = /* @__PURE__ */ defineBehavior({
  name: "loader",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const root = doc.documentElement;
    const style = getComputedStyle(element);
    const inside = element.classList.contains("loader-inside") ? element.parentElement : null;
    const area = inside ?? doc.body;
    /** The promises of this loader alone. */
    const mine = (): Promise<unknown>[] =>
      [...waits].filter(([, owner]) => owner === (inside ? element : undefined)).map(([work]) => work);
    const least = Number(element.dataset["loaderLeast"] ?? 0);

    // Every picture that has to come. One that waits for people to scroll to it is not part of the start.
    const pictures = (): HTMLImageElement[] =>
      [...(inside ?? doc).querySelectorAll("img")].filter(
        (image) => !element.contains(image) && image.loading !== "lazy",
      );
    let best = 0;
    let loaded = doc.readyState === "complete";
    let fonts = false;
    let finished = false;
    // The first time the document, the load event and the fonts count too; later only what the app asks for.
    let first = true;
    /** How much has come, of all that is known by now. It never goes back. */
    const count = (): void => {
      const images = pictures();
      const parts = [
        ...images.map((image) => image.complete),
        ...mine().map((work) => done.has(work)),
        ...(first ? [doc.readyState !== "loading", loaded, fonts] : [false]),
      ];
      best = finished ? 1 : Math.max(best, parts.filter(Boolean).length / parts.length);
      element.style.setProperty("--ab-loader-value", String(best));
      for (const bar of element.querySelectorAll("progress")) bar.value = best * bar.max;
    };

    /** Something of the page is on the screen, and its pictures are there. */
    const drawn = (): boolean =>
      [...area.children].some(
        (part) =>
          part !== element &&
          !/^(SCRIPT|STYLE|TEMPLATE|LINK|NOSCRIPT)$/.test(part.tagName) &&
          part.getBoundingClientRect().height > 0,
      ) && pictures().every((image) => image.complete);
    const watch = async (test: () => boolean): Promise<void> => {
      while (!finished && !scope.signal.aborted && !test()) await nextFrame();
    };

    const pieces = (): void => {
      const stairs = element.className.includes("-stairs");
      if (!stairs && !element.className.includes("-tiles")) return;
      const { clientWidth: width, clientHeight: height } = element;
      const columns = stairs ? (width < 640 ? 4 : 7) : Math.max(4, Math.round(width / 170));
      const rows = stairs ? 1 : Math.max(3, Math.round((height / width) * columns));
      element.style.setProperty("--ab-private-loader-columns", String(columns));
      element.style.setProperty("--ab-private-loader-rows", String(rows));
      for (let i = 0; i < rows * columns; i++) {
        const [row, column] = [Math.floor(i / columns), i % columns];
        const piece = doc.createElement("span");
        piece.dataset["piece"] = "";
        piece.style.setProperty("--ab-private-loader-row", String(row));
        piece.style.setProperty("--ab-private-loader-column", String(column));
        piece.style.setProperty("--ab-private-loader-order", String((row + column) / Math.max(1, rows + columns - 2)));
        element.append(piece);
      }
    };
    const set = (name: string, value: string): void => {
      element.style.setProperty(`--ab-private-loader-${name}`, value);
    };
    /** Every line of a logo that draws itself is 1 long, however long it is. */
    const lines = (): void => {
      for (const line of element.querySelectorAll(".loader-draw :is(path, circle, line, polyline, rect, ellipse)"))
        line.setAttribute("pathLength", "1");
    };
    /** Where the logo is, and its shape, for the hole that opens there. */
    const aim = async (): Promise<void> => {
      const logo = element.querySelector<HTMLImageElement | SVGElement>("img, svg");
      const from = element.getBoundingClientRect();
      const box = (logo ?? element).getBoundingClientRect();
      let [left, top] = [0.5, 0.5];
      if (logo && element.className.includes("-through")) {
        let source = logo instanceof HTMLImageElement ? logo.currentSrc : "";
        if (!source) {
          const copy = logo.cloneNode(true) as Element;
          copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
          source = `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`;
        }
        if (!style.getPropertyValue("--ab-loader-logo"))
          element.style.setProperty("--ab-loader-logo", `url("${source}")`);
        [left, top] = await thickest(source);
        set("left", String(left));
        set("top", String(top));
        set("w", `${String(box.width)}px`);
      }
      const [x, y] = [box.x - from.x + box.width * left, box.y - from.y + box.height * top];
      set("x", `${String(x)}px`);
      set("y", `${String(y)}px`);
      // The way to the corner that is farthest away.
      set("far", `${String(Math.hypot(Math.max(x, from.width - x), Math.max(y, from.height - y)))}px`);
    };
    const tell = (open: boolean): void => {
      element.dispatchEvent(new CustomEvent<LoaderDetail>("abgin:loader", { bubbles: true, detail: { open } }));
    };
    const settle = async (state: string, end: string | null): Promise<void> => {
      if (state) element.dataset["loader"] = state;
      await Promise.allSettled(
        element
          .getAnimations({ subtree: true })
          .filter(
            (move) =>
              (move as Partial<CSSAnimation>).animationName?.startsWith("ab-loader") &&
              Number.isFinite(move.effect?.getComputedTiming().endTime),
          )
          .map((move) => move.finished),
      );
      if (end === null) delete element.dataset["loader"];
      else element.dataset["loader"] = end;
      for (const piece of element.querySelectorAll("[data-piece]")) piece.remove();
    };

    const open = async (quick: boolean): Promise<void> => {
      finished = true;
      count();
      const moves = motionScale(root) > 0 && !quick;
      if (moves) {
        await aim();
        pieces();
      }
      tell(true);
      await settle(moves ? "opening" : "fading", "open");
    };
    const close = async (): Promise<void> => {
      best = 0;
      finished = false;
      first = false;
      lines();
      element.style.setProperty("--ab-loader-value", "0");
      // It has its size again, but nobody sees it before it moves.
      element.style.visibility = "hidden";
      delete element.dataset["loader"];
      await aim();
      pieces();
      const moved = settle(motionScale(root) ? "closing" : "", null);
      element.style.visibility = "";
      await moved;
      tell(false);
    };
    const run = async (): Promise<void> => {
      const began = performance.now();
      let quick = false;
      const most = seconds(style.getPropertyValue("--ab-loader-most")) * 1000;
      const limit = new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, most);
        scope.onDispose(() => {
          clearTimeout(timer);
        });
      });
      const everything = async (): Promise<void> => {
        await watch(() => loaded);
        await doc.fonts.ready;
        fonts = true;
        count();
        await watch(
          () => !element.hasAttribute("data-loader-wait") && mine().every((work) => done.has(work)) && drawn(),
        );
        // The last number is seen before the cover goes: it needs a moment to get there.
        finished = true;
        count();
        const took = performance.now() - began;
        quick = !least && took < QUICK;
        await new Promise((resolve) => setTimeout(resolve, quick ? 0 : Math.max(least - took, SHOWN)));
      };
      await Promise.race([everything(), limit]);
      if (!scope.signal.aborted) await open(quick);
      for (const work of mine()) waits.delete(work);
    };

    watchers.add(count);
    scope.onDispose(() => watchers.delete(count));
    doc.addEventListener("load", count, { capture: true, signal: scope.signal });
    doc.addEventListener("error", count, { capture: true, signal: scope.signal });
    scope.listen(doc, READY, () => {
      element.removeAttribute("data-loader-wait");
    });
    if (doc.defaultView)
      scope.listen(doc.defaultView, "load", () => {
        loaded = true;
        count();
      });
    // Back and Forward bring the page as it was left.
    doc.defaultView?.addEventListener("pageshow", (event) => event.persisted && (element.dataset["loader"] = "open"), {
      signal: scope.signal,
    });
    // The keyboard waits too: what is under the cover can't be seen.
    doc.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Tab" && !inside && !element.dataset["loader"]) event.preventDefault();
      },
      { signal: scope.signal },
    );
    lines();
    // The time is over, and the styles have opened it already.
    const late = getComputedStyle(element).visibility === "hidden";
    element.dataset["abginLoader"] = "";
    covers.set(element, { close, open: run });
    count();
    if (late || (element.hasAttribute("data-loader-once") && seen())) element.dataset["loader"] = "open";
    else void run();
    scope.onDispose(() => {
      covers.delete(element);
      delete element.dataset["abginLoader"];
      element.dataset["loader"] = "open";
    });
  },
});

/** Covers the page again, for a change of page inside an app; resolves when it is covered. */
export const loaderClose = (element: HTMLElement): Promise<void> => covers.get(element)?.close() ?? Promise.resolve();
/** Waits for everything again, then opens the cover; resolves when the page is free. */
export const loaderOpen = (element: HTMLElement): Promise<void> => covers.get(element)?.open() ?? Promise.resolve();
