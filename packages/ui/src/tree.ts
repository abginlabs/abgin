// Tree view: `<ul class="tree">` of folders (`<details>` with a `.tree-item` summary) and files (`.tree-item` links or
// buttons). It works without a script, with every row its own Tab stop. This makes the tree one Tab stop with the keys of
// a file list: Up and Down go from row to row, Home and End to the first and the last, the arrow toward the end of the
// line opens a folder and then goes into it, the other one closes it and then goes up to its folder, and typing the first
// letters of a name goes there. The arrows follow the direction of the page.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";
import { rovingFocus } from "./focus.ts";

/** Set on each mounted tree. */
export const TREE_ATTRIBUTE = "data-abgin-tree";

/** How long typed letters add up to one name, in milliseconds. */
const TYPING = 500;

/**
 * The row that typing goes to: the next one after `from` whose name starts with `typed`, from the top again after the
 * last, or -1. The same letter typed again goes on to the next name with that letter; more letters stay on the row while
 * it still matches.
 */
export function typeAhead(names: readonly string[], from: number, typed: string): number {
  const text = typed.toLocaleLowerCase();
  if (!text || !names.length) return -1;
  const first = String.fromCodePoint(text.codePointAt(0) ?? 0);
  const repeated = text.replaceAll(first, "") === "";
  const search = repeated ? first : text;
  const start = repeated ? from + 1 : Math.max(0, from);
  for (let i = 0; i < names.length; i++) {
    const index = (((start + i) % names.length) + names.length) % names.length;
    if ((names[index] ?? "").trim().toLocaleLowerCase().startsWith(search)) return index;
  }
  return -1;
}

/**
 * Whether every folder of `tree` around the row is open. A folder's own row shows while it is closed. This reads the
 * `open` state, not the paint: a closing folder still shows its rows while it slides shut.
 */
function inOpenFolders(row: HTMLElement, tree: HTMLElement): boolean {
  for (
    let at = row.parentElement?.closest("details");
    at && tree.contains(at);
    at = at.parentElement?.closest("details")
  ) {
    if (!at.open && !(row.localName === "summary" && row.parentElement === at)) return false;
  }
  return true;
}

/** Mount it on each tree, or let `@abgin/ui/auto` do it. */
export const tree: Behavior = /* @__PURE__ */ defineBehavior({
  name: "tree",
  setup(element: HTMLElement, scope: Scope) {
    const prefix = readPrefix(element.ownerDocument.documentElement);
    if (!element.classList.contains(`${prefix}tree`)) return;
    const ITEM = `.${prefix}tree-item`;
    // A tree inside a row of this one is a tree of its own.
    const belongs = (row: Element): boolean => row.parentElement?.closest(`.${prefix}tree`) === element;
    const owns = (row: Element): boolean => belongs(row) && inOpenFolders(row as HTMLElement, element);
    const rows = (within: ParentNode = element): HTMLElement[] =>
      [...within.querySelectorAll<HTMLElement>(ITEM)].filter((row) => owns(row) && row.getClientRects().length > 0);
    const folderOf = (row: Element): HTMLDetailsElement | null =>
      row.localName === "summary" && row.parentElement instanceof HTMLDetailsElement ? row.parentElement : null;

    element.setAttribute(TREE_ATTRIBUTE, "");
    scope.onDispose(() => {
      element.removeAttribute(TREE_ATTRIBUTE);
    });
    const roving = rovingFocus(element, scope, {
      items: ITEM,
      orientation: "vertical",
      wrap: false,
      later: true,
      owns,
    });
    const go = (row: HTMLElement | null | undefined): void => {
      if (!row) return;
      roving.set(row);
      row.focus();
    };

    // The rows of a folder that opens leave the Tab order, and a folder that closes over the Tab stop hands it to its own
    // row. `toggle` does not bubble.
    scope.listen(
      element,
      "toggle",
      (event) => {
        const folder = event.target;
        if (!(folder instanceof HTMLDetailsElement)) return;
        const summary = folder.querySelector<HTMLElement>(`:scope > summary${ITEM}`);
        const current = roving.current;
        if (!folder.open && summary && current && current !== summary && folder.contains(current)) roving.set(summary);
        else roving.update();
      },
      { capture: true },
    );

    let typed = "";
    let typedAt = 0;
    scope.listen(element, "keydown", (event) => {
      const e = event as KeyboardEvent;
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const row = e.target instanceof Element ? e.target.closest<HTMLElement>(ITEM) : null;
      if (!row || !belongs(row)) return;
      const rtl = directionOf(element) === "rtl";
      const folder = folderOf(row);
      if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) {
        e.preventDefault();
        if (!folder || row.getAttribute("aria-disabled") === "true") return;
        if (!folder.open) folder.open = true;
        else go(rows(folder).find((other) => other !== row));
      } else if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) {
        e.preventDefault();
        if (folder?.open) {
          folder.open = false;
          return;
        }
        const around = (folder ?? row).parentElement?.closest("details");
        const up = around?.querySelector<HTMLElement>(`:scope > summary${ITEM}`);
        if (up && belongs(up)) go(up);
      } else if (e.key.length === 1 && e.key !== " ") {
        const now = e.timeStamp;
        typed = now - typedAt > TYPING ? e.key : typed + e.key;
        typedAt = now;
        const all = rows();
        const index = typeAhead(
          all.map((other) => other.textContent),
          all.indexOf(row),
          typed,
        );
        if (index >= 0) {
          e.preventDefault();
          go(all[index]);
        }
      }
    });
  },
});
