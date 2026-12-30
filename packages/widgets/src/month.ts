// Month (docs/widgets/month.md): marks the days that have something, and writes today's date. The month itself is Abgin's
// calendar (@abgin/ui/calendar), which autoInit() starts; this script only reads what it draws.
//
//   <article class="card widget widget-l widget-month" data-surface="bar" data-marks="2026-12-24 2026-12-28">
//     <div class="widget-body">
//       <h3 class="widget-title"></h3>
//       <p class="widget-value"></p>
//       <p class="widget-note">2 events</p>
//       <div class="widget-detail calendar"><input type="date" aria-label="Day" /></div>
//     </div>
//   </article>
//
// - `data-marks` lists the days with a dot, as yyyy-mm-dd.
// - An empty title gets the month, an empty value the day, and an empty note the day of the week. Words of your own stay.

import type { Widget, WidgetTools } from "./index.ts";

export const month: Widget = {
  name: "month",
  options: ["data-marks", "lang"],

  setup(element: HTMLElement, { every, lang, scope }: WidgetTools) {
    const calendar = element.querySelector<HTMLElement>(".calendar");
    const marks = new Set(element.dataset["marks"]?.split(/[\s,]+/));

    const words = (
      [
        [".widget-title", { month: "long" }],
        [".widget-value", { day: "numeric" }],
        [".widget-note", { weekday: "long" }],
      ] as const
    ).flatMap(([part, options]) => {
      const node = element.querySelector<HTMLElement>(part);
      if (!node || node.textContent.trim()) return [];
      const format = new Intl.DateTimeFormat(lang, { numberingSystem: "latn", ...options });
      const type = Object.keys(options)[0];
      return {
        node,
        write: (date: Date) => format.formatToParts(date).find((piece) => piece.type === type)?.value ?? "",
      };
    });
    every("minute", (date) => {
      for (const { node, write } of words) {
        const text = write(date);
        if (node.textContent !== text) node.textContent = text;
      }
    });
    scope.onDispose(() => {
      for (const { node } of words) node.textContent = "";
    });
    if (!calendar) return;

    // The calendar draws its days again for every month.
    const mark = (): void => {
      for (const day of calendar.querySelectorAll<HTMLElement>("[data-date]"))
        day.toggleAttribute("data-marked", marks.has(day.dataset["date"] ?? ""));
    };
    mark();
    scope.track(new MutationObserver(mark)).observe(calendar, { childList: true, subtree: true });

    // Where month.css makes it a picture, its days are too small to press, so the keyboard passes them too.
    scope
      .track(
        new ResizeObserver(() => {
          calendar.inert = getComputedStyle(calendar).pointerEvents === "none";
        }),
      )
      .observe(element);
  },
};
