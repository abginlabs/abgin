// Sun and moon (docs/widgets/sun-moon.md): moves the sun from sunrise to sunset, and the moon through the night. Starting,
// sleeping and cleaning up come from the parent, index.ts.
//
//   <article class="card widget widget-s widget-sun-moon" data-surface="bar" data-rise="07:11" data-set="16:58">
//     <div class="widget-body">
//       <h3 class="widget-title">Tehran</h3>
//       <p class="widget-value"></p>
//       <p class="widget-note" data-for="day">Sunset</p>
//       <p class="widget-note" data-for="night">Sunrise</p>
//       <div class="widget-way" aria-hidden="true"><i></i></div>
//     </div>
//   </article>
//
// - `data-rise` and `data-set` are the times of the sun there, as hours and minutes of 24. Your weather data has them.
// - `data-time-zone` is an IANA name; without it the hours are the reader's own.
// - The value gets the time of what comes next: the sunset by day, the sunrise by night.

import type { Widget, WidgetTools } from "./index.ts";

export interface SunMoon extends Widget {
  /** The time to show, from the time it is. Replace it to show your server's time, or a fixed one. */
  now(date: Date): Date;
}

const DAY = 1440;
/** "16:58" as minutes of the day. */
const minutes = (text = ""): number => {
  const [hour, minute] = text.split(":").map(Number);
  return (hour ?? NaN) * 60 + (minute ?? NaN);
};

export const sunMoon: SunMoon = {
  name: "sun-moon",
  options: ["data-rise", "data-set", "data-time-zone", "lang"],

  now: (date) => date,

  setup(element: HTMLElement, { every, lang }: WidgetTools) {
    const { timeZone, rise, set } = element.dataset;
    const up = minutes(rise);
    const down = minutes(set);
    if (Number.isNaN(up + down) || up === down) return;
    const value = element.querySelector<HTMLElement>(".widget-value");
    const clock = new Intl.DateTimeFormat("en", {
      ...(timeZone ? { timeZone } : {}),
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
    });
    const time = new Intl.DateTimeFormat(lang, {
      timeZone: "UTC",
      numberingSystem: "latn",
      hour: "numeric",
      minute: "2-digit",
    });
    /** Minutes from one time of the day to the next other one. */
    const between = (from: number, to: number): number => (to - from + DAY) % DAY;

    every("minute", (date) => {
      const now = minutes(clock.format(this.now(date)));
      const light = between(up, down);
      const night = between(up, now) >= light;
      const at = night ? between(down, now) / (DAY - light) : between(up, now) / light;
      element.style.setProperty("--ab-sun-at", at.toFixed(4));
      element.toggleAttribute("data-night", night);
      value?.replaceChildren(
        ...time
          .formatToParts((night ? up : down) * 60_000)
          .filter((piece) => piece.value.trim())
          .map((piece) => {
            if (piece.type !== "dayPeriod") return piece.value;
            const small = document.createElement("small");
            small.textContent = piece.value;
            return small;
          }),
      );
    });
  },
};
