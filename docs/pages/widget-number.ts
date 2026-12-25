import { widgetPage } from "./kit/widget.ts";

const share = (name: string, value: number, text: string) =>
  `<li><span>${name}</span><meter class="meter meter-sm" value="${String(value)}" aria-label="${name}"></meter><b>${text}</b></li>`;

export const page = widgetPage({
  since: "0.5.1",
  title: "Number widget",
  name: "number",
  lead: "One value, how it changed, and where it comes from.",
  also: "kpi metric stat value sales",
  sheets: ["meter"],
  few: 2,
  rows: [
    share("Website", 0.62, "$7,740"),
    share("App", 0.27, "$3,370"),
    share("Shops", 0.08, "$998"),
    share("Partners", 0.03, "$372"),
  ],
  colors: ["oklch(55% 0.19 265)", "oklch(62% 0.17 150)", "oklch(60% 0.2 25)"],
  body: (rows) => `<h3 class="widget-title">Sales today</h3>
<p class="widget-value">$12,480</p>
<p class="widget-note"><span class="badge badge-sm badge-soft badge-success">+12%</span> in a day</p>
<ul class="widget-detail widget-rows">
  ${rows}
</ul>`,
});
