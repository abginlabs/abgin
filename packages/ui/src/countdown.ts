// Countdown: the time left until a moment, on a `countdown` (countdown.css). Every second this turns the wheels of its
// digits (`--ab-countdown-digit` on each `countdown-digit`), adds the digits a number needs, and writes each number in
// the language of the page into its `countdown-text`, for a screen reader. At the end it stops at zero and sends
// `abgin:countdown-end`.
//
//   <div class="countdown" role="timer" aria-label="The sale ends in" data-countdown-to="2027-01-01T00:00:00Z">
//     <span class="countdown-unit" data-unit="days">
//       <span class="countdown-value"></span><span class="countdown-label">days</span></span>
//     … hours, minutes, seconds
//   </div>
//
// `data-countdown-to` is the moment, as a date and time with its zone. A unit left out is carried by the next bigger
// one: without days, the hours count past 24.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** The units a countdown can show, from the biggest, with their length in seconds. */
const UNITS = [
  ["days", 86_400],
  ["hours", 3_600],
  ["minutes", 60],
  ["seconds", 1],
] as const;

export type CountdownUnit = (typeof UNITS)[number][0];

/** What `abgin:countdown-end` tells: the moment it counted to. */
export interface CountdownEndDetail {
  readonly to: Date;
}

/** The time left, split over the units shown; the biggest one takes what the missing bigger ones would have. */
export function splitTime(seconds: number, shown: readonly CountdownUnit[]): Partial<Record<CountdownUnit, number>> {
  let rest = Math.max(0, Math.floor(seconds));
  const parts: Partial<Record<CountdownUnit, number>> = {};
  for (const [unit, length] of UNITS) {
    if (!shown.includes(unit)) continue;
    parts[unit] = Math.floor(rest / length);
    rest -= (parts[unit] ?? 0) * length;
  }
  return parts;
}

/** Mount it on each `countdown`, or let a page script do it. */
export const countdown: Behavior = /* @__PURE__ */ defineBehavior({
  name: "countdown",
  setup(element, scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    const prefix = readPrefix(doc.documentElement);
    const end = Date.parse(element.dataset["countdownTo"] ?? "");
    if (!view || Number.isNaN(end)) return;
    const lang = element.closest<HTMLElement>("[lang]")?.lang || undefined;
    const words = new Intl.NumberFormat(lang, { useGrouping: false });

    const units = UNITS.map(([unit]) => {
      const box = element.querySelector<HTMLElement>(`[data-unit="${unit}"] .${prefix}countdown-value`);
      return box ? ([unit, box] as const) : null;
    }).filter((entry) => entry !== null);
    const shown = units.map(([unit]) => unit);

    /** Shows a number on a tile: two digits at least, each on its wheel, and the number in words. */
    const show = (box: HTMLElement, value: number): void => {
      const digits = String(value).padStart(2, "0");
      let wheels = [...box.querySelectorAll<HTMLElement>(`:scope > .${prefix}countdown-digit`)];
      let text = box.querySelector<HTMLElement>(`:scope > .${prefix}countdown-text`);
      if (!text) {
        text = doc.createElement("span");
        text.className = `${prefix}countdown-text`;
        box.append(text);
      }
      while (wheels.length < digits.length) {
        const wheel = doc.createElement("span");
        wheel.className = `${prefix}countdown-digit`;
        wheel.setAttribute("aria-hidden", "true");
        box.insertBefore(wheel, wheels[0] ?? text);
        wheels = [wheel, ...wheels];
      }
      while (wheels.length > digits.length) wheels.shift()?.remove();
      wheels.forEach((wheel, i) => {
        wheel.style.setProperty("--ab-countdown-digit", digits.charAt(i));
      });
      text.textContent = words.format(value);
    };

    let timer = 0;
    const tick = (): void => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      const parts = splitTime(left, shown);
      for (const [unit, box] of units) show(box, parts[unit] ?? 0);
      if (left === 0) {
        element.dataset["ended"] = "";
        element.dispatchEvent(
          new CustomEvent<CountdownEndDetail>("abgin:countdown-end", { bubbles: true, detail: { to: new Date(end) } }),
        );
        return;
      }
      // The next whole second, so the seconds change together with the clock.
      timer = view.setTimeout(tick, ((end - Date.now()) % 1000) + 20);
    };
    tick();
    scope.onDispose(() => {
      view.clearTimeout(timer);
    });
  },
});
