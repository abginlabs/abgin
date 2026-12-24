// Analog clock (docs/widgets/analog-clock.md): turns the hands and writes the time in words. Starting, sleeping and
// cleaning up come from the parent, index.ts. Without this script the hands rest at ten past ten.
//
//   <article class="card widget widget-s widget-analog-clock" data-surface="bar" data-time-zone="Asia/Tehran">
//     <div class="widget-body">
//       <h3 class="widget-title">Tehran</h3>
//       <div class="widget-dial" role="img" aria-label="Clock">
//         <i class="widget-hand widget-hand-hour"></i>
//         <i class="widget-hand widget-hand-minute"></i>
//         <i class="widget-hand widget-hand-second"></i>
//       </div>
//       <p class="widget-value widget-from-m"></p>
//       <p class="widget-note widget-from-m"></p>
//     </div>
//   </article>
//
// - `data-time-zone` is an IANA name; without it the clock shows the reader's own time.
// - `data-face`: `dots`, `numbers`, `roman` or `none`; without it, bars. Numbers follow the language of the page.
// - Leave out the second hand, and the clock moves once a minute.
// - `data-night` is on the widget from 18:00 to 6:00 there, for CSS of your own.

import type { Widget, WidgetTools } from "./index.ts";

export interface AnalogClock extends Widget {
  /** The time to show, from the time it is. Replace it to show your server's time, or a fixed one. */
  now(date: Date): Date;
}

const DAY = 86_400;
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"] as const;

/** The twelve numbers around the dial. The time is read from the dial's label, so a screen reader skips them. */
function numbers(face: string, lang: string | undefined): HTMLElement {
  const words = new Intl.NumberFormat(lang);
  const ring = document.createElement("div");
  ring.className = "widget-dial-numbers";
  ring.setAttribute("aria-hidden", "true");
  ROMAN.forEach((roman, i) => {
    const hour = document.createElement("b");
    hour.style.setProperty("--ab-private-clock-hour", String(i + 1));
    hour.textContent = face === "roman" ? roman : words.format(i + 1);
    ring.append(hour);
  });
  return ring;
}

export const analogClock: AnalogClock = {
  name: "analog-clock",
  options: ["data-time-zone", "data-face", "lang"],

  now: (date) => date,

  setup(element: HTMLElement, { every, lang, scope }: WidgetTools) {
    const dial = element.querySelector<HTMLElement>(".widget-dial");
    if (!dial) return;
    const value = element.querySelector<HTMLElement>(".widget-value");
    const note = element.querySelector<HTMLElement>(".widget-note");
    const { timeZone, face } = element.dataset;
    const zone = timeZone ? { timeZone } : {};
    const clock = new Intl.DateTimeFormat("en", {
      ...zone,
      hourCycle: "h23",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    const time = new Intl.DateTimeFormat(lang, { ...zone, hour: "numeric", minute: "2-digit" });
    const day = new Intl.DateTimeFormat(lang, { ...zone, weekday: "long", day: "numeric", month: "short" });

    if (face === "numbers" || face === "roman") {
      const ring = numbers(face, lang);
      dial.prepend(ring);
      scope.onDispose(() => {
        ring.remove();
      });
    }

    let last = -1;
    let minute = -1;
    every(element.querySelector(".widget-hand-second") ? "second" : "minute", (date) => {
      const shown = this.now(date);
      const part: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
      for (const { type, value: text } of clock.formatToParts(shown)) part[type] = Number(text);
      const { hour = 0, minute: past = 0, second = 0 } = part;
      let turned = hour * 3600 + past * 60 + second;
      // The hands keep turning forward past midnight. After a pause they go to their place at once.
      while (turned < last - DAY / 2) turned += DAY;
      dial.toggleAttribute("data-jump", last < 0 || Math.abs(turned - last) > 60);
      last = turned;
      dial.style.setProperty("--ab-clock-time", String(turned));

      if (hour * 60 + past === minute) return;
      minute = hour * 60 + past;
      element.toggleAttribute("data-night", hour < 6 || hour >= 18);
      dial.setAttribute("aria-label", time.format(shown));
      if (note) note.textContent = day.format(shown);
      value?.replaceChildren(
        ...time
          .formatToParts(shown)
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
