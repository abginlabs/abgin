// Abgin Move, history: undo and redo for what people do to the objects of an area and the areas inside it.
//
//   const history = moveHistory(desk, scope);
//   history.add({ label: "Delete", undo: () => putBack(el), redo: () => el.remove() });
//
// It keeps a step by itself after each move, resize, change of layer or lock, arrangement (align, space, tidy up) and
// move from one area into another, from the layouts before and after (./layout.ts). What only the page knows, such as
// deleting, copying or putting objects into a closed folder, the page adds as steps of its own, after it did them.
// Ctrl or Cmd with Z undoes, with Shift+Z or Y redoes, while the focus is in the area and not in a field. After each
// change the area sends abgin:history, so the page can enable its buttons.

import type { Scope } from "@abgin/core/lifecycle";
import { createAnnouncer } from "@abgin/ui/announce";
import { DROPPED_EVENT, type DropDetail } from "./drop.ts";
import { loadLayout, sameLayout, saveLayout, type SavedLayout } from "./layout.ts";
import { CHANGE_EVENT, MOVE_EVENT, type MoveDetail } from "./move.ts";
import { RESIZE_EVENT } from "./resize.ts";

export const HISTORY_EVENT = "abgin:history";

export interface HistoryStep {
  /** A short name for what it did, such as "Move" or "Delete". */
  readonly label: string;
  undo(): void;
  redo(): void;
}

export interface HistoryDetail {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** What happened: a step was kept, undone or redone, or the history was cleared. */
  readonly kind: "add" | "undo" | "redo" | "clear";
  readonly label: string;
}

export interface MoveHistory {
  /** Adds a step the page did itself, after it did it. */
  add(step: HistoryStep): void;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  /** The step an undo would undo. */
  top(): HistoryStep | null;
  /** Forgets every step, as after a reset. */
  clear(): void;
  /** Takes the layout as it is now as the start of the next step, after a change that is not one. */
  rebase(): void;
}

/** Fields keep their own undo. */
const TYPING = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

export function moveHistory(root: HTMLElement, scope: Scope, options: { readonly limit?: number } = {}): MoveHistory {
  const limit = options.limit ?? 100;
  const done: HistoryStep[] = [];
  const undone: HistoryStep[] = [];
  const announcer = createAnnouncer(scope);
  let last: SavedLayout = saveLayout(root);
  let pending: string | null = null;
  let quiet = false;

  function tell(kind: HistoryDetail["kind"], label: string): void {
    const detail: HistoryDetail = { canUndo: done.length > 0, canRedo: undone.length > 0, kind, label };
    root.dispatchEvent(new CustomEvent<HistoryDetail>(HISTORY_EVENT, { bubbles: true, detail }));
  }

  function push(step: HistoryStep): void {
    done.push(step);
    if (done.length > limit) done.shift();
    undone.length = 0;
    tell("add", step.label);
  }

  /** A step from one layout to another, applied with a glide. */
  function layoutStep(label: string, before: SavedLayout, after: SavedLayout): HistoryStep {
    return {
      label,
      undo: () => loadLayout(root, before, { animate: true }),
      redo: () => loadLayout(root, after, { animate: true }),
    };
  }

  /** Changes that come together, as one move that pushes others, make one step, taken once they are all done. */
  function note(label: string): void {
    if (quiet) return;
    if (pending === null) {
      pending = label;
      queueMicrotask(() => {
        const name = pending;
        pending = null;
        if (name === null) return;
        const now = saveLayout(root);
        if (!sameLayout(now, last)) push(layoutStep(name, last, now));
        last = now;
      });
    }
  }

  const words: Record<MoveDetail["by"], string> = {
    pointer: "Move",
    keyboard: "Move",
    button: "Move",
    menu: "Arrange",
    area: "",
  };
  scope.listen(root, MOVE_EVENT, (event) => {
    const by = (event as CustomEvent<MoveDetail>).detail.by;
    // The area moving objects that no longer fit, as the window gets smaller, is no step of anyone's.
    if (by === "area") {
      if (pending === null) last = saveLayout(root);
      return;
    }
    note(words[by]);
  });
  scope.listen(root, RESIZE_EVENT, () => {
    note("Resize");
  });
  scope.listen(root, CHANGE_EVENT, (event) => {
    note((event as CustomEvent<{ what: string }>).detail.what === "lock" ? "Lock" : "Layer");
  });
  // Into another area the engine moved the elements, and keeps the step; into an object the page does, and adds it.
  scope.listen(root, DROPPED_EVENT, (event) => {
    const detail = (event as CustomEvent<DropDetail>).detail;
    if (detail.into === "area" && detail.mode === "move") {
      note(`Move into ${detail.target.getAttribute("aria-label") ?? "another area"}`);
    }
  });

  function rebase(): void {
    pending = null;
    last = saveLayout(root);
  }

  function run(step: HistoryStep, way: "undo" | "redo"): void {
    quiet = true;
    try {
      step[way]();
    } finally {
      quiet = false;
    }
    // A glide or a page's own change settles in the same task; the layout after it is the start of the next step.
    queueMicrotask(() => {
      last = saveLayout(root);
    });
    announcer.announce(
      `${way === "undo" ? "Undone" : "Redone"}: ${step.label.charAt(0).toLocaleLowerCase()}${step.label.slice(1)}.`,
    );
    tell(way, step.label);
  }

  const history: MoveHistory = {
    add(step) {
      pending = null;
      push(step);
      last = saveLayout(root);
    },
    undo() {
      // A change that is still being gathered is kept first, so it is the one undone.
      flush();
      const step = done.pop();
      if (!step) {
        announcer.announce("Nothing to undo.");
        return false;
      }
      undone.push(step);
      run(step, "undo");
      return true;
    },
    redo() {
      flush();
      const step = undone.pop();
      if (!step) {
        announcer.announce("Nothing to redo.");
        return false;
      }
      done.push(step);
      run(step, "redo");
      return true;
    },
    canUndo: () => done.length > 0 || pending !== null,
    canRedo: () => undone.length > 0,
    top: () => done[done.length - 1] ?? null,
    clear() {
      done.length = 0;
      undone.length = 0;
      rebase();
      tell("clear", "");
    },
    rebase,
  };

  function flush(): void {
    if (pending === null) return;
    const name = pending;
    pending = null;
    const now = saveLayout(root);
    if (!sameLayout(now, last)) push(layoutStep(name, last, now));
    last = now;
  }

  scope.listen(root, "keydown", (event) => {
    const e = event as KeyboardEvent;
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest(TYPING)) return;
    e.preventDefault();
    if (key === "y" || e.shiftKey) history.redo();
    else history.undo();
  });

  return history;
}
