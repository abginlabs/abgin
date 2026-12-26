import type { Scope } from "@abgin/core/lifecycle";
import { DOCK_EVENT, type DockDetail } from "@abgin/ui/dock";

/** Each app takes a moment to start. Then it is open and in front, until another one is pressed. */
export function start(page: HTMLElement, scope: Scope) {
  const apps = page.querySelector<HTMLElement>("#apps");
  if (!apps) return;
  const front = (item: Element) => {
    for (const other of apps.querySelectorAll("[aria-current]")) other.removeAttribute("aria-current");
    item.setAttribute("aria-current", "true");
  };
  scope.listen(apps, DOCK_EVENT, (event) => {
    const { running, waitUntil } = (event as CustomEvent<DockDetail>).detail;
    const item = event.target as Element;
    if (running) {
      front(item);
      return;
    }
    waitUntil(
      new Promise((done) => setTimeout(done, 1400)).then(() => {
        item.setAttribute("data-running", "");
        front(item);
      }),
    );
  });
}
