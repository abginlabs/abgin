// A row of filters (chip.css, `.chip-filter`): one line of chips that scrolls sideways when it runs out of room. The
// browser brings the chip you move to into view, but Safari leaves a chip that is already partly in view where it is,
// and the chosen chip's check grows in after the move. This brings the whole chosen chip into view, in the row only,
// once more when its check has grown, from right to left too, and at once with reduced motion. The row works without it.
//
//   <fieldset class="chip-filter">…<label class="chip"><input type="radio" name="kind" /> <span>Photos</span></label>…

import { defineBehavior, type Behavior } from "./behavior.ts";

export const chipFilter: Behavior = /* @__PURE__ */ defineBehavior({
  name: "chip-filter",
  setup(row, scope) {
    const view = row.ownerDocument.defaultView;
    if (!view) return;
    const still = view.matchMedia("(prefers-reduced-motion: reduce)");
    // The chip last chosen: the one whose box or button changed.
    let chip: Element | null = null;
    const show = (): void => {
      if (!chip?.isConnected || row.scrollWidth <= row.clientWidth) return;
      const style = view.getComputedStyle(row);
      const room = row.getBoundingClientRect();
      const box = chip.getBoundingClientRect();
      // Physical sides: scrollBy moves to the right for a positive left in either direction.
      const start = box.left - (room.left + (parseFloat(style.scrollPaddingLeft) || 0));
      const end = box.right - (room.right - (parseFloat(style.scrollPaddingRight) || 0));
      const by = start < 0 ? start : end > 0 ? Math.min(end, start) : 0;
      if (Math.abs(by) >= 1) row.scrollBy({ left: by, behavior: still.matches ? "instant" : "smooth" });
    };
    scope.listen(row, "change", (event) => {
      const input = event.target as HTMLInputElement;
      if (!input.checked || input.parentElement?.parentElement !== row) return;
      chip = input.parentElement;
      show();
    });
    // The check grows in with an animation; a style may move it with a transition.
    for (const type of ["animationend", "transitionend"])
      scope.listen(row, type, (event) => {
        if (event.target === chip) show();
      });
  },
});
