import { createScope } from "@abgin/core/lifecycle";
import { carousel } from "@abgin/ui/carousel";
import { dropdown } from "@abgin/ui/dropdown";
import { modal } from "@abgin/ui/modal";
import { pageControl } from "@abgin/ui/page-control";
import { popover } from "@abgin/ui/popover";
import { tabs } from "@abgin/ui/tabs";
import { toolbar } from "@abgin/ui/toolbar";

const scope = createScope();
const tabSet = document.querySelector<HTMLElement>("#tabs")!;
const commandBar = document.querySelector<HTMLElement>("#toolbar")!;
const dots = document.querySelector<HTMLElement>("#page-control")!;
const highlights = document.querySelector<HTMLElement>("#carousel")!;
const reviewMenu = document.querySelector<HTMLElement>("#review-menu")!;
const reset = document.querySelector<HTMLDialogElement>("#modal")!;
const status = document.querySelector<HTMLElement>("#review-status")!;

dropdown.mount(document);
popover.mount(document);
modal.mount(document);
tabs.mount(tabSet);
toolbar.mount(commandBar);
pageControl.mount(dots);
carousel.mount(highlights);
scope.onDispose(() => dropdown.unmount(document));
scope.onDispose(() => popover.unmount(document));
scope.onDispose(() => modal.unmount(document));
scope.onDispose(() => tabs.unmount(tabSet));
scope.onDispose(() => toolbar.unmount(commandBar));
scope.onDispose(() => pageControl.unmount(dots));
scope.onDispose(() => carousel.unmount(highlights));

// Steps need no script; this one only moves aria-current with Back and Next.
const steps = [...document.querySelectorAll<HTMLElement>("#steps > li")];
const stepsStatus = document.querySelector<HTMLElement>("#steps-status")!;
const back = document.querySelector<HTMLButtonElement>("#steps-back")!;
const next = document.querySelector<HTMLButtonElement>("#steps-next")!;
function goTo(index: number): void {
  for (const [i, step] of steps.entries())
    if (i === index) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  back.disabled = index === 0;
  next.disabled = index === steps.length - 1;
  stepsStatus.textContent = `Step ${String(index + 1)} of ${String(steps.length)}: ${steps[index]?.textContent ?? ""}`;
}
const current = (): number => steps.findIndex((step) => step.hasAttribute("aria-current"));
scope.listen(back, "click", () => {
  goTo(Math.max(0, current() - 1));
});
scope.listen(next, "click", () => {
  goTo(Math.min(steps.length - 1, current() + 1));
});

scope.listen(reviewMenu, "click", (event) => {
  const command = (event.target as Element).closest("[role=menuitem]");
  if (command) status.textContent = `Status: ${command.textContent}`;
});
scope.listen(reset, "close", () => {
  if (reset.returnValue === "reset") status.textContent = "Status: Draft";
  reset.returnValue = "";
});
window.addEventListener(
  "pagehide",
  (event) => {
    if (!event.persisted) scope.dispose();
  },
  { signal: scope.signal },
);
