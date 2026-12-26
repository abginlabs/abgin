import { moveArea } from "@abgin/move";
import { tidy } from "@abgin/move/arrange";
import type { Start } from "./kit/page.ts";

export const start: Start = (page, scope) => {
  for (const area of page.querySelectorAll<HTMLElement>(".move-area")) {
    moveArea.mount(area);
    if (area.dataset["moveColumns"]) tidy(area, { animate: false });
    scope.onDispose(() => {
      moveArea.unmount(area);
    });
  }
};
