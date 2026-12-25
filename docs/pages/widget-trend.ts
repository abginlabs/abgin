import { widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.5.1",
  title: "Trend widget",
  name: "trend",
  lead: "One value and the way it took.",
  also: "line chart graph revenue sparkline",
  sheets: ["chart"],
  colors: ["oklch(50% 0.17 265)", "oklch(58% 0.16 155)", "oklch(56% 0.2 330)"],
  more: [
    {
      title: "The line",
      text: "Abgin’s chart draws it, so everything on its page works here too. The scale begins near the smallest number.",
      settings: [
        ["data-values", "The numbers, with commas between them"],
        ["data-labels", "Their names, in the same order"],
        ["data-min", "Another beginning of the scale"],
        ["data-max", "Another end"],
      ],
    },
  ],
  body: () => `<h3 class="widget-title">Revenue</h3>
<p class="widget-value">$48,200</p>
<p class="widget-note widget-from-m"><span class="badge badge-sm badge-soft badge-success">+8%</span> this year</p>
<div class="widget-detail chart chart-line" data-format="currency:USD"
  data-values="21000, 24500, 23800, 29000, 33500, 31800, 36200, 39900, 38400, 43100, 45600, 48200"
  data-labels="Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec" aria-label="Revenue this year"></div>`,
});
