import { moveArea } from "@abgin/move";
import type { Start } from "./kit/page.ts";

export const start: Start = (page, scope) => {
  for (const area of page.querySelectorAll<HTMLElement>(".move-area")) {
    moveArea.mount(area);
    scope.onDispose(() => {
      moveArea.unmount(area);
    });
  }
};
