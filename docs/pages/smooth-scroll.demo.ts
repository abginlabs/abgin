import type { Scope } from "@abgin/core/lifecycle";
import { smoothScrollTo } from "@abgin/ui/smooth-scroll";

export function start(page: HTMLElement, scope: Scope) {
  const week = page.querySelector<HTMLElement>("#week");
  const stops = page.querySelector("#stops");
  if (week && stops)
    scope.listen(stops, "change", (event) => {
      week.setAttribute("data-smooth-scroll", (event.target as HTMLInputElement).value);
      // Shows the stop at once, also to who has no wheel: three cards on, or back to the start.
      const cards = week.children;
      const there = cards[week.scrollTop > week.clientHeight / 2 ? 0 : 3];
      if (there) smoothScrollTo(there);
    });

  const ways = page.querySelector("#ways");
  if (ways)
    scope.listen(ways, "click", (event) => {
      const button = (event.target as Element).closest("button");
      const part = button && page.querySelector(`#${button.value}`);
      if (part) smoothScrollTo(part);
    });
}
