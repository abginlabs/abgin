import { startOf, widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.10.0",
  title: "Month widget",
  name: "month",
  lead: "This month, with a dot under the days that have something.",
  also: "calendar date events",
  sheets: ["calendar"],
  attributes: 'data-marks="2026-12-24 2026-12-28"',
  size: "l",
  colors: ["oklch(56% 0.19 25)", "oklch(52% 0.16 275)", "oklch(52% 0.13 185)"],
  still: `<h3 class="widget-title">This month</h3>
<div class="widget-detail calendar"><input type="date" aria-label="Day" /></div>`,
  script: startOf("month", "month"),
  note: "The script writes today’s date and puts the dots.",
  more: [
    {
      title: "The days",
      points: [
        "Leave the title, the value or the note empty, and the script writes the month, the day and the day of the week. Words of your own stay.",
        "In the large size people can choose a day. Listen for change on the input to show its events.",
        "The calendar is Abgin’s own, so its languages and its other calendars, such as the Persian one, work here too.",
      ],
      settings: [
        ["data-marks", "The days with a dot, as yyyy-mm-dd, with a space between them"],
        ["--ab-month-mark", "The color of the dots"],
      ],
    },
  ],
  body: () => `<h3 class="widget-title"></h3>
<p class="widget-value"></p>
<p class="widget-note"></p>
<div class="widget-detail calendar"><input type="date" aria-label="Day" /></div>`,
});
