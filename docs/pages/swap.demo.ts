import type { Scope } from "@abgin/core/lifecycle";
import type { Mode, Site } from "./kit/page.ts";

const next = { light: "dark", dark: "auto", auto: "light" } as const;
const words = { light: "Light", dark: "Dark", auto: "System" };

/** Play really presses, and the two switches of light and dark switch this page. */
export function start(page: HTMLElement, scope: Scope, site: Site) {
  const play = page.querySelector("#play");
  play?.addEventListener("click", () => {
    play.setAttribute("aria-pressed", String(play.getAttribute("aria-pressed") !== "true"));
  });

  const two = page.querySelector<HTMLInputElement>('[data-demo="two"]');
  const three = page.querySelector<HTMLElement>('[data-demo="three"]');
  const mode = () => document.documentElement.dataset["theme"] as Mode;
  const show = () => {
    if (two) two.checked = site.isDark();
    three?.setAttribute("data-abgin-theme-choice", mode() === "auto" ? "system" : mode());
    three?.setAttribute("aria-label", "Theme: " + words[mode()]);
  };
  two?.addEventListener("change", () => {
    site.chooseMode(two.checked ? "dark" : "light");
  });
  three?.addEventListener("click", () => {
    site.chooseMode(next[mode()]);
  });
  site.onLook(scope, show);
  show();
}
