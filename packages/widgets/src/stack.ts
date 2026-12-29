// Stack (docs/widgets/stack.md): lets a mouse pull the widgets of a stack, as a finger does. A finger, a trackpad and the
// keys move it without any script, and so do the dots. `pageControl` of @abgin/ui lights the dot of the one on show.

import type { Widget, WidgetTools } from "./index.ts";

/** What people press or write in instead of pulling. */
const OWN = "button, input, label, select, textarea, [contenteditable]";

export const stack: Widget = {
  name: "stack",

  setup(element: HTMLElement, { scope }: WidgetTools) {
    const track = element.querySelector<HTMLElement>(".carousel-track");
    if (!track) return;
    let start: { x: number; left: number } | undefined;
    let last = 0;
    let speed = 0;
    let pulled = false;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const settle = (): void => {
      clearTimeout(rest);
      delete element.dataset["pulled"];
    };
    scope.onDispose(settle);

    scope.listen(track, "pointerdown", (event) => {
      pulled = false;
      if (!(event instanceof PointerEvent) || event.pointerType !== "mouse" || event.button) return;
      if ((event.target as Element).closest(OWN)) return;
      settle();
      start = { x: event.clientX, left: track.scrollLeft };
      last = event.clientX;
      speed = 0;
    });
    scope.listen(document, "pointermove", (event) => {
      if (!start || !(event instanceof PointerEvent)) return;
      const { clientX } = event;
      const way = clientX - start.x;
      if (!pulled && Math.abs(way) < 5) return;
      pulled = true;
      element.dataset["pulled"] = "";
      speed = speed * 0.6 + (clientX - last) * 0.4;
      last = clientX;
      track.scrollLeft = start.left - way;
    });
    const drop = (): void => {
      const from = start;
      start = undefined;
      if (!from || !pulled) return;
      const [one, two] = track.children as unknown as HTMLElement[];
      // From one widget to the next. From right to left it is below zero, and so is the scroll position.
      const step = one && two ? two.offsetLeft - one.offsetLeft : 1;
      const to =
        Math.abs(speed) > 2
          ? Math.round(from.left / step) - Math.sign(speed * step)
          : Math.round(track.scrollLeft / step);
      const still = Number(getComputedStyle(track).getPropertyValue("--ab-motion-scale")) === 0;
      track.scrollTo({
        left: step * Math.max(0, Math.min(track.children.length - 1, to)),
        behavior: still ? "instant" : "smooth",
      });
      // Until it stands, the browser doesn't pull it to a place of its own.
      rest = setTimeout(settle, 600);
    };
    scope.listen(document, "pointerup", drop);
    scope.listen(document, "pointercancel", drop);
    scope.listen(track, "dragstart", (event) => {
      event.preventDefault();
    });
    // A pull is no press.
    scope.listen(
      track,
      "click",
      (event) => {
        if (!pulled) return;
        pulled = false;
        event.preventDefault();
        event.stopPropagation();
      },
      { capture: true },
    );
  },
};
