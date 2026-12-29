// Knob menu: `<nav class="knob knob-menu">` with a `.knob-stop` at each stop and a `.knob-input` that is `inert`. The links are
// the menu, for the keyboard and a screen reader too; the knob is for the hand. It stands at the link with `aria-current`.
// Turn it, and the name it points at lights up; let go, and that link is pressed, as if you had clicked it. So a router, a
// plain page and a button all work as they do without the knob, and this only watches where `aria-current` goes.
// `@abgin/ui/knob` turns the knob: mount both, or let `@abgin/ui/auto` do it.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";
import { fractionOf, turnTo } from "./fraction.ts";

/** Marks the link the knob points at while you turn it. */
export const KNOB_STOP_ATTRIBUTE = "data-abgin-knob-stop";

/** The stops go through the upper half, 180 of the 270 degrees a knob turns. */
const HALF = 180 / 270;

/** Mount it on each `knob-menu`, next to `knob`. */
export const knobMenu: Behavior = /* @__PURE__ */ defineBehavior({
  name: "knob-menu",
  setup(element: HTMLElement, scope: Scope) {
    const prefix = readPrefix(element.ownerDocument.documentElement);
    const input = element.querySelector<HTMLInputElement>(`input.${prefix}knob-input[type="range"]`);
    if (!input) return;
    const links = (): HTMLElement[] => [...element.querySelectorAll<HTMLElement>(`:scope > .${prefix}knob-stop`)];
    /** Where the knob points for a link, from 0 to 1. In a right-to-left page the first stands at the right. */
    const placeOf = (index: number, count: number): number =>
      0.5 + (count > 1 ? index / (count - 1) - 0.5 : 0) * HALF * (directionOf(element) === "rtl" ? -1 : 1);
    const show = (index: number, count: number): void => {
      turnTo(input, placeOf(index, count));
      // The knob follows the attribute, not the property.
      input.setAttribute("value", input.value);
    };
    const light = (link: HTMLElement | null): void => {
      for (const other of links()) other.toggleAttribute(KNOB_STOP_ATTRIBUTE, other === link);
    };
    let held = false;
    /** The knob goes to the link of the open page. */
    const follow = (): void => {
      const all = links();
      const now = all.findIndex((link) => (link.getAttribute("aria-current") ?? "false") !== "false");
      if (!held && now >= 0) show(now, all.length);
    };
    const nearest = (): number => {
      const at = fractionOf(input);
      const all = links();
      const far = all.map((_, index) => Math.abs(placeOf(index, all.length) - at));
      return far.indexOf(Math.min(...far));
    };
    follow();

    scope.listen(input, "input", () => {
      held = true;
      light(links()[nearest()] ?? null);
    });
    scope.listen(input, "change", () => {
      held = false;
      const index = nearest();
      const all = links();
      light(null);
      if (index < 0) return;
      show(index, all.length);
      const link = all[index];
      if ((link?.getAttribute("aria-current") ?? "false") === "false") link?.click();
    });
    const observer = scope.track(new MutationObserver(follow));
    observer.observe(element, { attributes: true, attributeFilter: ["aria-current"], childList: true, subtree: true });
    scope.onDispose(() => {
      light(null);
    });
  },
});
