// Range pair: `<div class="range-pair">` around two `<input class="range" type="range">`, a lowest and a highest value on
// one track. Each stays an ordinary range, with its own label, keys and value in a form. This fills the band between the
// handles, keeps the first at or below the second, writes each value over its handle, and moves the nearer handle where
// you press the track. `data-label="{value} €"` on the pair writes the values with a unit, for the eye and for screen
// readers; numbers take the digits of the page's language.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { enter } from "./enter.ts";

/** On the pair while the script runs: `first` when the first handle is on top, `near` when the two share one label. */
export const RANGE_PAIR_ATTRIBUTE = "data-abgin-range-pair";

/** Closer than this, as a share of the track, the two values share one label. */
const NEAR = 0.18;

const share = (input: HTMLInputElement): number => {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  return max > min ? (Number(input.value) - min) / (max - min) : 0;
};

/** Mount it on each `range-pair`, or let `@abgin/ui/auto` do it. */
export const rangePair: Behavior = /* @__PURE__ */ defineBehavior({
  name: "range-pair",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const [low, high] = element.querySelectorAll<HTMLInputElement>(":scope > input[type=range]");
    if (!element.classList.contains(`${prefix}range-pair`) || !low || !high) return;
    const lang = element.closest("[lang]")?.getAttribute("lang") || undefined;
    const label = element.dataset["label"] ?? "{value}";
    const say = (input: HTMLInputElement): string => label.replace("{value}", Number(input.value).toLocaleString(lang));
    const bubbles = [low, high].map(() => {
      const bubble = doc.createElement("span");
      bubble.className = `${prefix}range-bubble`;
      // The ranges say their own values; this is for the eye.
      bubble.setAttribute("aria-hidden", "true");
      return bubble;
    });
    element.append(...bubbles);
    const [lowBubble, highBubble] = bubbles as [HTMLSpanElement, HTMLSpanElement];
    const valueTexts = [low.getAttribute("aria-valuetext"), high.getAttribute("aria-valuetext")];

    const update = (): void => {
      const from = share(low);
      const to = share(high);
      element.style.setProperty("--ab-range-low", String(from));
      element.style.setProperty("--ab-range-high", String(to));
      const near = to - from < NEAR;
      const marks = [];
      // At the far end the first handle lies on top, so it can be dragged back.
      if (from > 0.5) marks.push("first");
      if (near) marks.push("near");
      element.setAttribute(RANGE_PAIR_ATTRIBUTE, marks.join(" "));
      lowBubble.textContent = near && low.value !== high.value ? `${say(low)} – ${say(high)}` : say(low);
      highBubble.textContent = say(high);
      if (element.dataset["label"]) {
        low.setAttribute("aria-valuetext", say(low));
        high.setAttribute("aria-valuetext", say(high));
      }
    };
    // A handle stops at the other one.
    scope.listen(element, "input", (event) => {
      if (event.target === low && Number(low.value) > Number(high.value)) enter(low, high.value);
      if (event.target === high && Number(high.value) < Number(low.value)) enter(high, low.value);
      update();
    });
    scope.listen(element, "change", update);
    // A press on the track moves the nearer handle there, as a single range does.
    scope.listen(element, "pointerdown", (event) => {
      const { clientX, target } = event as PointerEvent;
      if (target !== element || low.disabled) return;
      // The handle that moves takes the focus, so the press must not give it back to the page.
      event.preventDefault();
      const box = low.getBoundingClientRect();
      const room = box.height / 2;
      let at = (clientX - box.left - room) / Math.max(1, box.width - room * 2);
      if (getComputedStyle(element).direction === "rtl") at = 1 - at;
      at = Math.min(1, Math.max(0, at));
      const input = Math.abs(at - share(low)) <= Math.abs(at - share(high)) ? low : high;
      const min = Number(input.min || 0);
      enter(input, String(min + at * (Number(input.max || 100) - min)));
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.focus();
    });
    update();
    scope.onDispose(() => {
      for (const bubble of bubbles) bubble.remove();
      element.removeAttribute(RANGE_PAIR_ATTRIBUTE);
      element.style.removeProperty("--ab-range-low");
      element.style.removeProperty("--ab-range-high");
      for (const [i, input] of [low, high].entries()) {
        const text = valueTexts[i];
        if (text == null) input.removeAttribute("aria-valuetext");
        else input.setAttribute("aria-valuetext", text);
      }
    });
  },
});
