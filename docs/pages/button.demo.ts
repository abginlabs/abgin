import { busy } from "@abgin/ui/button";

/** The first button of “Loading” and of “Working, done, failed” really work: each takes a moment. */
export function start(page: HTMLElement) {
  const load = page.querySelector<HTMLElement>('[data-demo="load"]');
  load?.addEventListener("click", () => {
    load.setAttribute("aria-busy", "true");
    setTimeout(() => {
      load.removeAttribute("aria-busy");
    }, 1600);
  });

  const save = page.querySelector<HTMLElement>('[data-demo="save"]');
  save?.addEventListener("click", () => {
    if (save.hasAttribute("data-feedback")) return;
    void busy(save, new Promise((resolve) => setTimeout(resolve, 1600)));
  });
}
