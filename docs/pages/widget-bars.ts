import { widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.5.1",
  title: "Bars widget",
  name: "bars",
  lead: "One number, and the days that made it.",
  also: "bar chart graph week orders",
  sheets: ["chart"],
  colors: ["oklch(58% 0.19 45)", "oklch(52% 0.18 290)", "oklch(55% 0.13 200)"],
  more: [
    {
      title: "The bars",
      text: "Abgin’s chart draws them. Up to a dozen read well at a glance.",
      settings: [
        ["data-values", "The numbers, with commas between them"],
        ["data-labels", "Their names, in the same order"],
        ["data-current", "The strong bar: its name, or last. Without it, all are the same"],
      ],
    },
  ],
  body: () => `<h3 class="widget-title">Orders</h3>
<p class="widget-value">1,970</p>
<p class="widget-note widget-from-m"><span class="badge badge-sm badge-soft badge-success">+12%</span> this week</p>
<div class="widget-detail chart chart-bars" data-values="240, 310, 180, 420, 390, 150, 280"
  data-labels="Mon, Tue, Wed, Thu, Fri, Sat, Sun" data-current="last" aria-label="Orders this week"></div>`,
});
