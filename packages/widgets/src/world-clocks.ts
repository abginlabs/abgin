// World clocks (docs/widgets/world-clocks.md): writes the time of each city, how far it is from the reader's own time,
// and whether it is night there. Starting, sleeping and cleaning up come from the parent, index.ts.
//
//   <article class="card widget widget-m widget-world-clocks" data-surface="bar">
//     <div class="widget-body">
//       <h3 class="widget-title">World clocks</h3>
//       <ul class="widget-rows">
//         <li data-time-zone="Asia/Tokyo"><b>Tokyo</b><span></span><time></time></li>
//       </ul>
//     </div>
//   </article>
//
// - `data-time-zone` on a row is an IANA name.
// - The <span> gets the difference, such as "+5:30", and "tomorrow" or "yesterday" when it is another day there.
// - 12 or 24 hours is the habit of the language. To choose, add it to `lang`: `en-u-hc-h23`.

import type { Widget, WidgetTools } from "./index.ts";

export interface WorldClocks extends Widget {
  /** The time to show, from the time it is. Replace it to show your server's time, or a fixed one. */
  now(date: Date): Date;
}

const MINUTE = 60_000;

/** What a clock on the wall says there, as if it were UTC, in milliseconds: easy to compare with another place. */
function wall(date: Date, timeZone: string | undefined): number {
  const part: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  const format = new Intl.DateTimeFormat("en", {
    ...(timeZone ? { timeZone } : {}),
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  });
  for (const { type, value } of format.formatToParts(date)) part[type] = Number(value);
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0 } = part;
  return Date.UTC(year, month - 1, day, hour, minute);
}

export const worldClocks: WorldClocks = {
  name: "world-clocks",
  options: ["lang"],

  now: (date) => date,

  setup(element: HTMLElement, { every, lang }: WidgetTools) {
    const two = new Intl.NumberFormat(lang, { numberingSystem: "latn", minimumIntegerDigits: 2 });
    const one = new Intl.NumberFormat(lang, { numberingSystem: "latn", signDisplay: "always" });
    const away = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });

    every("minute", (date) => {
      const shown = this.now(date);
      const here = wall(shown, undefined);
      for (const row of element.querySelectorAll<HTMLElement>("[data-time-zone]")) {
        const { timeZone } = row.dataset;
        const there = wall(shown, timeZone);
        const hour = new Date(there).getUTCHours();
        row.toggleAttribute("data-night", hour < 6 || hour >= 18);

        const time = row.querySelector("time");
        time?.replaceChildren(
          ...new Intl.DateTimeFormat(lang, {
            ...(timeZone ? { timeZone } : {}),
            hour: "numeric",
            minute: "2-digit",
            numberingSystem: "latn",
          })
            .formatToParts(shown)
            .filter((piece) => piece.value.trim())
            .map((piece) => {
              if (piece.type !== "dayPeriod") return piece.value;
              const small = document.createElement("small");
              small.textContent = piece.value;
              return small;
            }),
        );

        const note = row.querySelector("span");
        if (!note) continue;
        const minutes = Math.round((there - here) / MINUTE);
        const past = Math.abs(minutes % 60);
        const days = Math.floor(there / (1440 * MINUTE)) - Math.floor(here / (1440 * MINUTE));
        // The sign goes with the hours, also for half an hour behind: -0:30.
        const hours = one.format(Math.trunc(minutes / 60) || (minutes < 0 ? -0 : 0));
        note.textContent = [`${hours}${past ? `:${two.format(past)}` : ""}`, days && away.format(days, "day")]
          .filter(Boolean)
          .join(", ");
      }
    });
  },
};
