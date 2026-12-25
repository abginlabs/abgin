import { moveArea } from "@abgin/move";
import { HISTORY_EVENT, moveHistory, type HistoryDetail } from "@abgin/move/history";
import { loadLayout, saveLayout, type SavedLayout } from "@abgin/move/layout";
import type { Start } from "./kit/page.ts";

export const start: Start = (page, scope) => {
  for (const area of page.querySelectorAll<HTMLElement>(".move-area")) {
    moveArea.mount(area);
    scope.onDispose(() => {
      moveArea.unmount(area);
    });
  }
  const [desk, board] = page.querySelectorAll<HTMLElement>(".move-area");
  const button = (id: string) => page.querySelector<HTMLButtonElement>(`#${id}`);
  const [undo, redo, save, load] = [button("undo"), button("redo"), button("save"), button("load")];
  if (!desk || !board || !undo || !redo || !save || !load) return;

  const history = moveHistory(desk, scope);
  scope.listen(undo, "click", () => history.undo());
  scope.listen(redo, "click", () => history.redo());
  scope.listen(desk, HISTORY_EVENT, (event) => {
    const { canUndo, canRedo } = (event as CustomEvent<HistoryDetail>).detail;
    undo.disabled = !canUndo;
    redo.disabled = !canRedo;
  });

  let saved: SavedLayout | undefined;
  scope.listen(save, "click", () => {
    saved = saveLayout(board);
    load.disabled = false;
  });
  scope.listen(load, "click", () => loadLayout(board, saved, { animate: true }));
};
