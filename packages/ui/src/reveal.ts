// Bringing a row of a list into view by scrolling the list alone. `scrollIntoView` also scrolls every scrolling box
// around the list, the page included, so a palette or a suggestion list shown in the page's flow would move the page
// each time the mark moves. This scrolls only `list`, and only as far as needed: the row ends up just inside it, with
// the list's scroll padding kept.

/** Scrolls `list` so that `row`, which is inside it, shows whole. Nothing moves when it shows already. */
export function revealIn(list: HTMLElement, row: HTMLElement): void {
  const style = list.ownerDocument.defaultView?.getComputedStyle(list);
  const padStart = Number.parseFloat(style?.scrollPaddingBlockStart ?? "") || 0;
  const padEnd = Number.parseFloat(style?.scrollPaddingBlockEnd ?? "") || 0;
  const box = list.getBoundingClientRect();
  const top = box.top + list.clientTop + padStart;
  const bottom = box.top + list.clientTop + list.clientHeight - padEnd;
  const at = row.getBoundingClientRect();
  if (at.top < top) list.scrollTop -= top - at.top;
  else if (at.bottom > bottom) list.scrollTop += Math.min(at.bottom - bottom, at.top - top);
}
