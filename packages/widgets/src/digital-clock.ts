// Digital clock (docs/widgets/digital-clock.md): writes the time and the date, in the language of the page. Starting,
// sleeping and cleaning up come from the parent, index.ts. Without this script the widget shows what the page wrote.
//
//   <article class="card widget widget-s widget-digital-clock" data-surface="bar" data-time-zone="Asia/Tehran">
//     <div class="widget-body">
//       <h3 class="widget-title">Tehran</h3>
//       <time class="widget-value"></time>
//       <p class="widget-note"></p>
//     </div>
//   </article>
//
// - `data-time-zone` is an IANA name; without it the clock shows the reader's own time.
// - 12 or 24 hours is the habit of the language. To choose, add it to `lang`: `en-u-hc-h23`.
// - `data-night` is on the widget from 18:00 to 6:00 there, for CSS of your own.

import type { Widget, WidgetTools } from "./index.ts";

export interface DigitalClock extends Widget {
  /** The time to show, from the time it is. Replace it to show your server's time, or a fixed one. */
  now(date: Date): Date;
}

/** The tag of each piece of the time; the rest, such as a space, is left out. */
const TAG: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {
  hour: "b",
  literal: "i",
  minute: "b",
  dayPeriod: "small",
};

export const digitalClock: DigitalClock = {
  name: "digital-clock",
  options: ["data-time-zone", "lang"],

  now: (date) => date,

  setup(element: HTMLElement, { every, lang }: WidgetTools) {
    const value = element.querySelector<HTMLElement>(".widget-value");
    const note = element.querySelector<HTMLElement>(".widget-note");
    const { timeZone } = element.dataset;
    const zone = timeZone ? { timeZone } : {};
    const time = new Intl.DateTimeFormat(lang, {
      ...zone,
      numberingSystem: "latn",
      hour: "2-digit",
      minute: "2-digit",
    });
    const day = new Intl.DateTimeFormat(lang, {
      ...zone,
      numberingSystem: "latn",
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    const hours = new Intl.DateTimeFormat("en", { ...zone, hour: "numeric", hourCycle: "h23" });

    every("minute", (date) => {
      const shown = this.now(date);
      const hour = Number(hours.format(shown));
      element.toggleAttribute("data-night", hour < 6 || hour >= 18);
      if (note)
        note.textContent = day
          .formatToParts(shown)
          .map(({ type, value: text }, i, all) =>
            // The day and the month stay together; a line may end only after the day of the week.
            type === "literal" && all[i - 1]?.type !== "weekday" && all[i + 1]?.type !== "weekday"
              ? text.replaceAll(" ", "\u00a0")
              : text,
          )
          .join("");
      value?.replaceChildren(
        ...time.formatToParts(shown).flatMap(({ type, value: text }) => {
          const tag = TAG[type];
          if (!tag || !text.trim()) return [];
          const piece = document.createElement(tag);
          piece.textContent = text;
          return piece;
        }),
      );
    });
  },
};
