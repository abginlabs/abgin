// Placement of floating content beside an anchor (D-94). CSS anchor positioning does it where the browser has it, with the
// rules of the component stylesheets; nothing here runs then, except naming an anchor the browser does not know, and measuring
// where the content ended up, so that it grows out of its anchor (`transform-origin`), also when it was flipped. Elsewhere a
// small script does the same, with the same `data-placement`, while the content is open; also for content in a part
// of the page with another direction, where the browser gets that wrong. Logical sides are resolved whenever it places, so a direction change is
// followed.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import type { OverlaySession } from "./overlay.ts";
import { directionOf, oppositeSide, physicalSide, type Direction, type LogicalSide } from "./direction.ts";

export type Align = "start" | "center" | "end";
export interface Placement {
  readonly side: LogicalSide;
  readonly align: Align;
}

const SIDES: readonly string[] = ["block-start", "block-end", "inline-start", "inline-end"];
const ALIGNS: readonly string[] = ["start", "center", "end"];

/** Reads `data-placement` (`block-end start`); parts that are missing or unknown come from `fallback`. */
export function parsePlacement(text: string | null, fallback: Placement): Placement {
  const words = (text ?? "").trim().split(/\s+/);
  return {
    side: (words.find((w) => SIDES.includes(w)) ?? fallback.side) as LogicalSide,
    align: (words.find((w) => ALIGNS.includes(w)) ?? fallback.align) as Align,
  };
}

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface PositionInput {
  readonly anchor: Box;
  readonly floating: { readonly width: number; readonly height: number };
  readonly viewport: Box;
  readonly placement: Placement;
  readonly direction: Direction;
  /** Gap between the anchor and the content. */
  readonly offset?: number;
  /** Distance kept to the edges of the viewport. */
  readonly padding?: number;
}

export interface Position {
  readonly x: number;
  readonly y: number;
  readonly side: LogicalSide;
  readonly align: Align;
  /** Room on the chosen side, for content that is larger. */
  readonly maxHeight: number;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max));

/** Where the content goes: on the wanted side if it fits, else where there is more room; always inside the viewport. */
export function computePosition(input: PositionInput): Position {
  const { anchor, floating, viewport, direction, offset = 0, padding = 0 } = input;
  const { side: wanted, align } = input.placement;
  const right = viewport.left + viewport.width - padding;
  const bottom = viewport.top + viewport.height - padding;
  const left = viewport.left + padding;
  const top = viewport.top + padding;
  const room = (side: LogicalSide): number => {
    switch (physicalSide(side, direction)) {
      case "top":
        return anchor.top - offset - top;
      case "bottom":
        return bottom - (anchor.top + anchor.height + offset);
      case "left":
        return anchor.left - offset - left;
      case "right":
        return right - (anchor.left + anchor.width + offset);
    }
  };
  const block = wanted === "block-start" || wanted === "block-end";
  const size = block ? floating.height : floating.width;
  const opposite = oppositeSide(wanted);
  const side = room(wanted) >= size || room(wanted) >= room(opposite) ? wanted : opposite;

  const height = block ? Math.min(floating.height, Math.max(0, room(side))) : floating.height;
  // The cross axis: inline for block sides (start is where the inline axis starts), block for inline sides.
  const cross = (a: Align): number => {
    const physical = block && direction === "rtl" ? (a === "start" ? "end" : a === "end" ? "start" : a) : a;
    const from = block ? anchor.left : anchor.top;
    const extent = block ? anchor.width : anchor.height;
    const own = block ? floating.width : height;
    if (physical === "start") return from;
    return physical === "end" ? from + extent - own : from + extent / 2 - own / 2;
  };
  const fits = (a: Align): boolean => {
    const at = cross(a);
    return block ? at >= left && at + floating.width <= right : at >= top && at + height <= bottom;
  };
  const other: Align = align === "start" ? "end" : align === "end" ? "start" : "center";
  const chosen = !fits(align) && fits(other) ? other : align;

  let x: number;
  let y: number;
  switch (physicalSide(side, direction)) {
    case "top":
      x = cross(chosen);
      y = anchor.top - offset - height;
      break;
    case "bottom":
      x = cross(chosen);
      y = anchor.top + anchor.height + offset;
      break;
    case "left":
      x = anchor.left - offset - floating.width;
      y = cross(chosen);
      break;
    case "right":
      x = anchor.left + anchor.width + offset;
      y = cross(chosen);
      break;
  }
  return {
    x: clamp(x, left, Math.max(left, right - floating.width)),
    y: clamp(y, top, Math.max(top, bottom - height)),
    side,
    align: chosen,
    maxHeight: Math.max(0, block ? room(side) : bottom - top),
  };
}

/** Where content grows out of its anchor: the point of its box that is nearest to the middle of the anchor, as a `transform-origin`. */
export function originOf(anchor: Box, floating: Box): string {
  const x = clamp(anchor.left + anchor.width / 2 - floating.left, 0, floating.width);
  const y = clamp(anchor.top + anchor.height / 2 - floating.top, 0, floating.height);
  return `${String(Math.round(x))}px ${String(Math.round(y))}px`;
}

/** The box of content without its own scale: a panel is scaled while it opens and closes (panel.css). */
function unscaledBox(element: HTMLElement): Box {
  const r = element.getBoundingClientRect();
  const width = element.offsetWidth;
  const height = element.offsetHeight;
  const [ox = 0, oy = 0] = getComputedStyle(element).transformOrigin.split(" ").map(parseFloat);
  const sx = width ? r.width / width : 1;
  const sy = height ? r.height / height : 1;
  return { left: r.left - ox * (1 - sx), top: r.top - oy * (1 - sy), width, height };
}

/** Whether the browser positions popovers with the rules of the component stylesheets. */
export function supportsAnchors(): boolean {
  return typeof CSS !== "undefined" && CSS.supports("position-area", "self-block-end span-self-inline-end");
}

const mixed = new WeakMap<Document, boolean>();

/** Whether the browser anchors content in a part of the page with another direction, measured once (not so Firefox 159). */
function anchorsMixed(doc: Document): boolean {
  let works = mixed.get(doc);
  if (works !== undefined) return works;
  const rtl = directionOf(doc.documentElement) === "ltr";
  const host = doc.createElement("div");
  const anchor = doc.createElement("div");
  const panel = doc.createElement("div");
  const common = "position: fixed; visibility: hidden; margin: 0; border: 0; padding: 0; block-size: 10px;";
  anchor.style.cssText = `${common} inset: 0 auto auto 100px; inline-size: 60px; anchor-name: --ab-anchor-probe`;
  panel.style.cssText =
    `${common} inset: auto; inline-size: 20px; position-anchor: --ab-anchor-probe; ` +
    "position-area: self-block-end span-self-inline-end";
  host.dir = rtl ? "rtl" : "ltr";
  host.append(anchor, panel);
  doc.body.append(host);
  const a = anchor.getBoundingClientRect();
  const p = panel.getBoundingClientRect();
  host.remove();
  works = Math.abs(rtl ? a.right - p.right : a.left - p.left) < 1;
  mixed.set(doc, works);
  return works;
}

/**
 * Whether the browser places content beside its anchor on the inline axis, learnt once a document from the first such
 * content, a frame after it was placed: Firefox 159 moves it to the top of the viewport once it weighs its fallbacks.
 */
const beside = new WeakMap<Document, boolean>();

export interface AnchorOptions {
  readonly fallback: Placement;
  /** Gap in CSS px, for the script (default: the block or inline margin the stylesheet gives the panel, 6). */
  readonly offset?: number;
  /** The browser knows the anchor: the content was opened by it (`popovertarget`, `showPopover({ source })`). */
  readonly implicit?: boolean;
}

let names = 0;
/** Properties that are set while the script positions, or an anchor was named. */
const SET = [
  "position",
  "margin",
  "inset",
  "left",
  "top",
  "max-block-size",
  "position-area",
  "position-try-fallbacks",
  "position-anchor",
];
/** Content that has some of them, and what gives its anchor back the name it had. */
const styled = new WeakMap<HTMLElement, () => void>();
/** Content whose `transform-origin` the script set. An origin of the author's own is left alone. */
const grown = new WeakSet<HTMLElement>();
function clear(floating: HTMLElement): void {
  if (grown.delete(floating)) floating.style.removeProperty("transform-origin");
  const release = styled.get(floating);
  if (!release) return;
  styled.delete(floating);
  release();
  for (const property of SET) floating.style.removeProperty(property);
}

/** Keeps `floating` beside `anchor` until the scope is disposed. */
export function anchorTo(floating: HTMLElement, anchor: HTMLElement, scope: Scope, options: AnchorOptions): void {
  const doc = floating.ownerDocument;
  // It grows out of its anchor where it ended up, also after the browser flipped it to the other side.
  const grow = (): void => {
    if (!floating.isConnected || !anchor.isConnected) return;
    if (!grown.has(floating) && floating.style.getPropertyValue("transform-origin")) return;
    floating.style.setProperty("transform-origin", originOf(anchor.getBoundingClientRect(), unscaledBox(floating)));
    grown.add(floating);
  };
  scope.onDispose(() => {
    // It shrinks back toward its anchor, and stays where it is while it fades out.
    if (floating.matches(":popover-open")) grow();
    whenClosed(floating, () => {
      clear(floating);
    });
  });
  const inline = parsePlacement(
    floating.getAttribute(`data-${readPrefix(doc.documentElement)}placement`),
    options.fallback,
  ).side.startsWith("inline");
  if (!supportsAnchors() || (inline && beside.get(doc) === false)) {
    byScript(floating, anchor, scope, options);
    grow();
    return;
  }
  let own: Scope | null = null;
  let same: boolean | null = null;
  const choose = (): void => {
    const now =
      anchorsMixed(doc) || directionOf(floating.parentElement ?? floating) === directionOf(doc.documentElement);
    if (now === same) return;
    same = now;
    own?.dispose();
    own = scope.child();
    (same && !(inline && beside.get(doc) === false) ? byBrowser : byScript)(floating, anchor, own, options);
    grow();
  };
  choose();
  scope
    .track(new MutationObserver(choose))
    .observe(doc.documentElement, { subtree: true, attributes: true, attributeFilter: ["dir"] });
  const view = doc.defaultView;
  if (!inline || beside.has(doc) || !view) return;
  // The first content beside its anchor in this document: is it there a frame later?
  view.requestAnimationFrame(() => {
    if (scope.disposed || !floating.isConnected || !same) return;
    const a = anchor.getBoundingClientRect();
    const p = floating.getBoundingClientRect();
    const works = p.bottom > a.top && p.top < a.bottom;
    beside.set(doc, works);
    if (works) return;
    own?.dispose();
    own = scope.child();
    byScript(floating, anchor, own, options);
    grow();
  });
}

function byBrowser(floating: HTMLElement, anchor: HTMLElement, _: Scope, { implicit }: AnchorOptions): void {
  clear(floating);
  if (implicit) return;
  const name = `--ab-anchor-${String(++names)}`;
  const before = anchor.style.getPropertyValue("anchor-name");
  const computed = getComputedStyle(anchor).getPropertyValue("anchor-name");
  anchor.style.setProperty("anchor-name", computed && computed !== "none" ? `${computed}, ${name}` : name);
  floating.style.setProperty("position-anchor", name);
  // Not when the scope ends: without the name it would jump to the corner of the window while it fades out.
  styled.set(floating, () => {
    anchor.style.setProperty("anchor-name", before);
  });
}

function byScript(
  floating: HTMLElement,
  anchor: HTMLElement,
  scope: Scope,
  { fallback, offset = 6 }: AnchorOptions,
): void {
  const doc = floating.ownerDocument;
  const view = doc.defaultView;
  if (!view) return;
  const { style } = floating;
  const attribute = `data-${readPrefix(doc.documentElement)}placement`;
  clear(floating);
  styled.set(floating, () => {});
  style.setProperty("position-area", "none");
  style.setProperty("position-try-fallbacks", "none");
  const update = (): void => {
    if (scope.disposed || !floating.isConnected || !anchor.isConnected) return;
    const a = anchor.getBoundingClientRect();
    const { scrollTop } = floating;
    style.setProperty("max-block-size", "none");
    // The size without transforms: a panel that is scaled while it opens takes its final place.
    const box = { width: floating.offsetWidth, height: floating.offsetHeight };
    const p = computePosition({
      anchor: a,
      floating: box,
      viewport: { left: 0, top: 0, width: doc.documentElement.clientWidth, height: view.innerHeight },
      placement: parsePlacement(floating.getAttribute(attribute), fallback),
      direction: directionOf(floating),
      offset,
      padding: 8,
    });
    style.position = "fixed";
    style.margin = "0";
    style.inset = "auto";
    style.left = `${String(p.x)}px`;
    style.top = `${String(p.y)}px`;
    style.setProperty("max-block-size", `${String(p.maxHeight)}px`);
    // Without its limit it had nothing to scroll.
    if (scrollTop) floating.scrollTop = scrollTop;
  };
  let frame = 0;
  const schedule = (): void => {
    frame ||= view.requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  };
  scope.listen(view, "resize", schedule, { passive: true });
  scope.listen(
    doc,
    "scroll",
    (event) => {
      // What scrolls inside moves nothing.
      if (!floating.contains(event.target as Node)) schedule();
    },
    { passive: true, capture: true },
  );
  const sizes = scope.track(new view.ResizeObserver(schedule));
  sizes.observe(floating);
  sizes.observe(anchor);
  // Layout changes of the page, and direction changes, while the content is open.
  const changes = scope.track(
    new view.MutationObserver((records) => {
      if (records.some((r) => r.target !== floating && r.target !== anchor)) schedule();
    }),
  );
  changes.observe(doc.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["dir", "class", "style", "hidden"],
  });
  scope.onDispose(() => {
    view.cancelAnimationFrame(frame);
  });
  update();
}

/** Keeps an open popover beside its opener, also when the opener is replaced. */
export function followOpener(session: OverlaySession, fallback: Placement): void {
  const { overlay, opener, scope } = session;
  let own = scope.child();
  // The browser knows the anchor of a popover that its button opened.
  if (opener) anchorTo(overlay, opener, own, { fallback, implicit: true });
  session.onOpener((replacement) => {
    own.dispose();
    own = scope.child();
    anchorTo(overlay, replacement, own, { fallback });
  });
}

/** Runs `then` when a closing popover is no longer shown; not at all if it was opened again. */
function whenClosed(element: HTMLElement, then: () => void): void {
  const settle = (): void => {
    if (!element.isConnected || !element.matches(":popover-open")) then();
  };
  // It is told before it closes.
  setTimeout(() => {
    const running = element.isConnected ? element.getAnimations().map((a) => a.finished) : [];
    if (running.length) void Promise.allSettled(running).then(settle);
    else settle();
  });
}
