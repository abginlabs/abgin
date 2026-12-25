import { moveArea } from "@abgin/move";
import { moveResize } from "@abgin/move/resize";
import { moveSnap } from "@abgin/move/snap";
import type { Start } from "./kit/page.ts";

export const start: Start = (page, scope) => {
  for (const area of page.querySelectorAll<HTMLElement>(".move-area")) {
    for (const part of [moveArea, moveResize, moveSnap]) {
      part.mount(area);
      scope.onDispose(() => {
        part.unmount(area);
      });
    }
  }
};
