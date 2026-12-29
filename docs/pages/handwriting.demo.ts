import type { Scope } from "@abgin/core/lifecycle";
import { writeAgain } from "@abgin/ui/handwriting";

/** The buttons under the name of a guest. */
export function start(page: HTMLElement, scope: Scope) {
  const guest = page.querySelector<HTMLElement>("#guest");
  if (!guest) return;
  scope.listen(page, "click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("[data-guest], #guest-again");
    if (!button) return;
    const name = button.dataset["guest"];
    if (name) guest.textContent = name;
    else void writeAgain(guest);
  });
}
