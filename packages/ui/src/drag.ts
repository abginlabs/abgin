// What the scripts that drag things share (sortable, icon-grid): the copy in the hand, the scrolling at the edges, and
// the way to a new place.

import { motionScale } from "@abgin/core/motion";

/** Lets elements that have a new place glide there from where they were seen. */
export function flowFrom(seen: ReadonlyMap<HTMLElement, DOMRect>, root: HTMLElement): void {
  const scale = motionScale(root);
  if (!scale) return;
  const style = getComputedStyle(root);
  const easing = style.getPropertyValue("--ab-spring-snappy").trim() || "ease-out";
  const time = Number.parseFloat(style.getPropertyValue("--ab-spring-snappy-duration")) || 0.4;
  const moves: [HTMLElement, number, number][] = [];
  for (const [item, box] of seen) {
    if (!item.isConnected) continue;
    const now = item.getBoundingClientRect();
    const [x, y] = [box.left - now.left, box.top - now.top];
    if (Math.hypot(x, y) > 1) moves.push([item, x, y]);
  }
  for (const [item, x, y] of moves)
    item.animate([{ translate: `${x}px ${y}px` }, { translate: "0px 0px" }], {
      duration: (time < 10 ? time * 1000 : time) * scale,
      easing: CSS.supports("transition-timing-function", easing) ? easing : "ease-out",
    });
}

/** The strip at the edge of what scrolls where a drag scrolls it, in CSS px, and the most it scrolls in a second. */
const EDGE = 56;
const SCROLL = 1100;

/** What scrolls around an element, from the inside out, the page last. */
export function scrollersOf(list: HTMLElement): Element[] {
  const found: Element[] = [];
  for (let each: Element | null = list; each; each = each.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(each);
    if (/auto|scroll/.test(overflowX + overflowY)) found.push(each);
  }
  const page = list.ownerDocument.scrollingElement;
  if (page && !found.includes(page)) found.push(page);
  return found;
}

/** What a drag at this point scrolls, by how much in a second. */
export function edgeScroll(boxes: readonly Element[], atX: number, atY: number, dt: number): boolean {
  for (const box of boxes) {
    const view = box.ownerDocument.documentElement;
    const page = box === view || box === box.ownerDocument.scrollingElement;
    const r = page
      ? { left: 0, top: 0, right: view.clientWidth, bottom: view.clientHeight }
      : box.getBoundingClientRect();
    const pull = (at: number, from: number, to: number): number => {
      const edge = Math.min(EDGE, (to - from) / 4);
      const share = at < from + edge ? (at - from - edge) / edge : at > to - edge ? (at - to + edge) / edge : 0;
      return Math.max(-1, Math.min(1, share)) * Math.abs(share) ** 0.5;
    };
    const [x, y] = [pull(atX, r.left, r.right), pull(atY, r.top, r.bottom)];
    if (!x && !y) continue;
    const before = [box.scrollLeft, box.scrollTop];
    box.scrollBy({ left: x * SCROLL * dt, top: y * SCROLL * dt, behavior: "instant" });
    if (box.scrollLeft !== before[0] || box.scrollTop !== before[1]) return true;
  }
  return false;
}

/** A copy to look at: no names, no ids, and what people typed or drew in it. */
export function copyOf(item: HTMLElement, id: string): HTMLElement {
  const copy = item.cloneNode(true) as HTMLElement;
  const [from, to] = [item, copy].map((root) => [root, ...root.querySelectorAll<HTMLElement>("*")]) as [
    HTMLElement[],
    HTMLElement[],
  ];
  to.forEach((el, i) => {
    const real = from[i];
    for (const name of ["id", "name", "autofocus", id]) el.removeAttribute(name);
    if (el instanceof HTMLInputElement && real instanceof HTMLInputElement) {
      if (el.type !== "file") el.value = real.value;
      el.checked = real.checked;
    } else if (
      (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) &&
      el.constructor === real?.constructor
    )
      el.value = (real as typeof el).value;
    else if (el instanceof HTMLCanvasElement && real instanceof HTMLCanvasElement && real.width)
      el.getContext("2d")?.drawImage(real, 0, 0);
  });
  return copy;
}
