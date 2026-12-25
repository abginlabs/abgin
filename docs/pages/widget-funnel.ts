import { widgetPage } from "./kit/widget.ts";

const step = (name: string, value: string, share: number, next?: number) =>
  `<li style="--ab-funnel-share: ${String(share)}${next ? `; --ab-funnel-next: ${String(next)}` : ""}"><i></i><span>${name}</span><b>${value}</b></li>`;

export const page = widgetPage({
  since: "0.5.1",
  title: "Funnel widget",
  name: "funnel",
  lead: "How many go on from step to step.",
  also: "conversion steps checkout visits",
  few: 4,
  rows: [
    step("Visits", "12,400", 1, 0.62),
    step("Cart", "7,690", 0.62, 0.34),
    step("Checkout", "4,220", 0.34, 0.16),
    step("Orders", "1,980", 0.16),
  ],
  colors: ["oklch(54% 0.17 285)", "oklch(56% 0.14 190)", "oklch(58% 0.19 30)"],
  more: [
    {
      title: "Customize",
      settings: [
        ["--ab-funnel-share", "On a row: its share of the first step, from 0 to 1"],
        ["--ab-funnel-next", "On a row: the share of the step after it. The last row has none"],
        ["--ab-funnel-color", "The color. Each step is a little quieter than the one before"],
      ],
    },
  ],
  body: (rows) => `<h3 class="widget-title">Conversion</h3>
<p class="widget-value">16%</p>
<p class="widget-note">of visits buy</p>
<ol class="widget-detail widget-rows">
  ${rows}
</ol>`,
});
