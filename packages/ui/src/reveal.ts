// Bringing a row of a list into view by scrolling the list alone. `scrollIntoView` also scrolls every scrolling box
// around the list, the page included, so a palette or a suggestion list shown in the page's flow would move the page
// each time the mark moves. This scrolls only `list`, and only as far as needed: the row ends up just inside it, with
// the list's scroll padding kept.

/**
 * Scrolls `list` so that `row`, which is inside it, shows whole. Nothing moves when it shows already. The list may be
 * scaled while it moves, as a palette is while it opens: what is measured on screen is taken back to the list's own
 * pixels, the ones it scrolls by, so the row lands where it should.
 */
export function revealIn(list: HTMLElement, row: HTMLElement): void {
  const style = list.ownerDocument.defaultView?.getComputedStyle(list);
  const padStart = Number.parseFloat(style?.scrollPaddingBlockStart ?? "") || 0;
  const padEnd = Number.parseFloat(style?.scrollPaddingBlockEnd ?? "") || 0;
  const box = list.getBoundingClientRect();
  const ratio = list.offsetHeight ? box.height / list.offsetHeight : 1;
  const scale = Math.abs(ratio - 1) < 0.005 ? 1 : ratio;
  const at = row.getBoundingClientRect();
  // Where the row is in the list's content, and the part of the content that shows.
  const rowTop = (at.top - box.top) / scale - list.clientTop + list.scrollTop;
  const rowBottom = rowTop + at.height / scale;
  const top = list.scrollTop + padStart;
  const bottom = list.scrollTop + list.clientHeight - padEnd;
  if (rowTop < top) list.scrollTop -= top - rowTop;
  else if (rowBottom > bottom) list.scrollTop += Math.min(rowBottom - bottom, rowTop - top);
}
