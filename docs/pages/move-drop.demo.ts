import { moveArea } from "@abgin/move";
import { DROPPED_EVENT, moveDrop, type DropDetail } from "@abgin/move/drop";
import type { Start } from "./kit/page.ts";

export const start: Start = (page, scope) => {
  for (const area of page.querySelectorAll<HTMLElement>(".move-area")) {
    for (const part of [moveArea, moveDrop]) {
      part.mount(area);
      scope.onDispose(() => {
        part.unmount(area);
      });
    }
    scope.listen(area, DROPPED_EVENT, (event) => {
      const { into, mode, objects } = (event as CustomEvent<DropDetail>).detail;
      if (into === "object" && mode === "move") for (const object of objects) object.remove();
    });
  }
};
