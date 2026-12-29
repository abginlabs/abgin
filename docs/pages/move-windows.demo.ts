import { moveResize } from "@abgin/move/resize";
import { moveSnapLayouts } from "@abgin/move/snap-layouts";
import { moveWindows, openWindow } from "@abgin/move/window";
import type { Start } from "./kit/page.ts";

export const start: Start = (page, scope) => {
  const drawings = new Map(
    [...page.querySelectorAll<HTMLTemplateElement>("template[data-draw]")].map((one) => [
      one.dataset["draw"],
      one.innerHTML,
    ]),
  );
  const draw = () => {
    for (const place of page.querySelectorAll<HTMLElement>("[data-icon]")) {
      place.innerHTML = drawings.get(place.dataset["icon"]) ?? "";
      place.firstElementChild?.setAttribute("class", place.className);
      place.replaceWith(...place.children);
    }
  };
  for (const area of page.querySelectorAll<HTMLElement>(".move-area")) {
    for (const part of [moveWindows, moveResize, ...(area.id === "office" ? [moveSnapLayouts] : [])]) {
      part.mount(area);
      scope.onDispose(() => {
        part.unmount(area);
      });
    }
    // A window that opens again gets its buttons then, and the dock too.
    scope.track(new MutationObserver(draw)).observe(area, { childList: true, subtree: true });
  }
  draw();

  const studio = page.querySelector<HTMLElement>("#studio");
  const photos = page.querySelector<HTMLElement>('[data-move="photos"]');
  const open = page.querySelector("#open");
  if (studio && photos && open)
    scope.listen(open, "click", () => {
      openWindow(studio, photos);
    });
};
