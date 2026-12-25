import { widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.5.1",
  title: "Breakdown widget",
  name: "breakdown",
  lead: "The parts of a whole, on one bar.",
  also: "share split percent pie parts",
  sheets: ["chart"],
  colors: ["oklch(52% 0.16 255)", "oklch(56% 0.18 350)", "oklch(55% 0.14 170)"],
  more: [
    {
      title: "The parts",
      points: [
        "Put the biggest first, and keep to four or five. Join the small ones to “Other”.",
        "They are steps of one color. data-colors gives each one its own.",
      ],
      settings: [
        ["data-values", "The parts, with commas between them"],
        ["data-labels", "Their names, in the same order"],
        ["data-colors", "Their colors, in the same order"],
      ],
    },
  ],
  body: () => `<h3 class="widget-title">Payments</h3>
<p class="widget-value">52%</p>
<p class="widget-note">by card</p>
<div class="widget-detail chart chart-split chart-values" data-values="0.52, 0.26, 0.14, 0.08"
  data-labels="Card, Cash, Wallet, Other" data-format="percent" aria-label="How people pay"></div>`,
});
