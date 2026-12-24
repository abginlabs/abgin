// Countdown: the time left until a moment, or the time since one, on a `countdown` (countdown.css). Every second this
// turns the wheels of its digits (`--ab-countdown-digit` on each `countdown-digit`), adds the digits a number needs, and
// writes each number in the language of the page into its `countdown-text`, for a screen reader.
//
//   <div class="countdown" role="timer" aria-label="The sale ends in" data-countdown-to="2027-01-01T00:00">
//     <span class="countdown-unit" data-unit="days">
//       <span class="countdown-value"></span><span class="countdown-label">days</span></span>
//     … hours, minutes, seconds
//   </div>
//
// - `data-countdown-to` counts down to a moment, `data-countdown-from` counts up from one. A moment is an ISO 8601 date,
//   or a date and time: with a zone (`Z`, `+03:30`) it is that moment everywhere; without one it is the time on the
//   reader's own clock, so "2027-01-01" is their midnight.
// - Days are days of the calendar: across a change to or from summer time a day has 23 or 25 hours, and the countdown
//   to a midnight still shows whole days at midnight.
// - At zero it sets `data-ended` and sends `abgin:countdown-end` once. Then it stops at zero, or with
//   `data-countdown-after="up"` it goes on counting the time since.
// - A tab that slept, or a computer that did, shows the right time as soon as it wakes.
// - A unit left out is carried by the next bigger one: without days, the hours count past 24.
// - It is a timer: a screen reader reads it when asked, and it never speaks by itself every second.
//
// From a script: `countTo(clock, date)` and `countFrom(clock, date)` set the moment and start or restart it.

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

/** What a countdown does once its moment has passed: stop at zero, or count the time since. */
export type CountdownAfter = "stop" | "up";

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

/** A day later on the calendar, at the same time on the clock, which may be 23 or 25 hours on. */
const laterDays = (time: number, days: number): number => {
  const date = new Date(time);
  date.setDate(date.getDate() + days);
  return date.getTime();
};

/**
 * The time from one moment to a later one, split over the units shown. Days are days of the calendar where the reader
 * is, so a change to or from summer time takes no hour away from them; the rest is split as `splitTime` does.
 */
function splitBetween(
  from: Date,
  to: Date,
  shown: readonly CountdownUnit[],
): Partial<Record<CountdownUnit, number>> {
  const start = from.getTime();
  const end = to.getTime();
  if (!(end > start)) return splitTime(0, shown);
  if (!shown.includes("days")) return splitTime((end - start) / 1000, shown);
  let days = Math.floor((end - start) / 86_400_000);
  while (days > 0 && laterDays(start, days) > end) days -= 1;
  while (laterDays(start, days + 1) <= end) days += 1;
  return { ...splitTime((end - laterDays(start, days)) / 1000, shown), days };
}

/**
 * A moment from ISO 8601: a date, or a date and time. With a zone it is that moment; without one, the time on the
 * reader's clock, a date alone its midnight. Another form the browser can read is read as it reads it; `null` for
 * anything else.
 */
function parseMoment(text: string): Date | null {
  const local = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3})\d*)?)?)?$/.exec(text.trim());
  if (local) {
    const [, y = "", mo = "", d = "", h = "0", mi = "0", s = "0", ms = "0"] = local;
    const date = new Date(+y, +mo - 1, +d, +h, +mi, +s, +ms.padEnd(3, "0"));
    // A day that does not exist, such as February 30, is no moment.
    return date.getMonth() === +mo - 1 && date.getDate() === +d ? date : null;
  }
  // With a zone, or any other form the browser reads, as it always did.
  const time = Date.parse(text.trim());
  return Number.isNaN(time) ? null : new Date(time);
}

const moment = (value: Date | string): string => (typeof value === "string" ? value : value.toISOString());

/** Mount it on each `countdown`, or let a page script do it. */
export const countdown: Behavior = /* @__PURE__ */ defineBehavior({
  name: "countdown",
  setup(element, scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    if (!view) return;
    const prefix = readPrefix(doc.documentElement);
    const lang = element.closest<HTMLElement>("[lang]")?.lang || undefined;
    const words = new Intl.NumberFormat(lang, { useGrouping: false });
    // A timer is read when asked; it does not speak by itself, every second.
    if (!element.hasAttribute("aria-live")) element.setAttribute("aria-live", "off");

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
      const said = words.format(value);
      if (text.textContent !== said) text.textContent = said;
    };

    let timer = 0;
    let tick = (): void => undefined;
    /** Reads the moment and the way from the attributes, and counts from there. */
    const start = (): void => {
      view.clearTimeout(timer);
      const units = UNITS.map(([unit]) => {
        const box = element.querySelector<HTMLElement>(`[data-unit="${unit}"] .${prefix}countdown-value`);
        return box ? ([unit, box] as const) : null;
      }).filter((entry) => entry !== null);
      const shown = units.map(([unit]) => unit);
      const to = parseMoment(element.dataset["countdownTo"] ?? "");
      const from = to ? null : parseMoment(element.dataset["countdownFrom"] ?? "");
      const target = to ?? from;
      if (!target) return;
      const up = element.dataset["countdownAfter"] === "up";
      let ended = to !== null && element.hasAttribute("data-ended");
      tick = (): void => {
        const now = Date.now();
        const at = target.getTime();
        // Whole seconds: before the moment the time left is rounded up, after it the time since is rounded down, so
        // the seconds change together with the clock.
        const before = to !== null && now < at;
        const seconds = before ? Math.ceil((at - now) / 1000) : Math.floor((now - at) / 1000);
        const counting = before || !to || up;
        const parts = counting
          ? before
            ? splitBetween(new Date(at - seconds * 1000), target, shown)
            : splitBetween(target, new Date(at + seconds * 1000), shown)
          : splitTime(0, shown);
        for (const [unit, box] of units) show(box, parts[unit] ?? 0);
        if (to && !before && !ended) {
          ended = true;
          element.dataset["ended"] = "";
          element.dispatchEvent(
            new CustomEvent<CountdownEndDetail>("abgin:countdown-end", { bubbles: true, detail: { to } }),
          );
        }
        if (!counting) return;
        // The next whole second of this count, a little after it, so a sleepy timer doesn't land just before it.
        const into = before ? (at - now) % 1000 : 1000 - ((now - at) % 1000);
        timer = view.setTimeout(tick, (into || 1000) + 20);
      };
      tick();
    };
    start();

    // A new moment or way starts it again; a sleeping tab or computer catches up as soon as it wakes.
    const watch = new MutationObserver(() => {
      element.removeAttribute("data-ended");
      start();
    });
    watch.observe(element, {
      attributes: true,
      attributeFilter: ["data-countdown-to", "data-countdown-from", "data-countdown-after"],
    });
    const wake = (): void => {
      if (doc.visibilityState !== "visible") return;
      view.clearTimeout(timer);
      tick();
    };
    doc.addEventListener("visibilitychange", wake);
    view.addEventListener("pageshow", wake);
    scope.onDispose(() => {
      view.clearTimeout(timer);
      watch.disconnect();
      doc.removeEventListener("visibilitychange", wake);
      view.removeEventListener("pageshow", wake);
    });
  },
});

/** Counts down to a moment, a `Date` or an ISO 8601 text, on a countdown; starts it, or starts it again. */
export function countTo(element: HTMLElement, to: Date | string, options: { after?: CountdownAfter } = {}): void {
  if (options.after) element.dataset["countdownAfter"] = options.after;
  element.removeAttribute("data-countdown-from");
  element.dataset["countdownTo"] = moment(to);
  countdown.mount(element);
}

/** Counts up from a moment, a `Date` or an ISO 8601 text, on a countdown; starts it, or starts it again. */
export function countFrom(element: HTMLElement, from: Date | string): void {
  element.removeAttribute("data-countdown-to");
  element.dataset["countdownFrom"] = moment(from);
  countdown.mount(element);
}
