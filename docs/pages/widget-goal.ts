import { widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.5.0",
  title: "Goal widget",
  name: "goal",
  lead: "How far a value is to its target, on a ring.",
  also: "target progress ring percent",
  sheets: ["meter"],
  colors: ["oklch(62% 0.17 150)", "oklch(58% 0.2 300)", "oklch(60% 0.15 220)"],
  more: [
    {
      title: "Customize",
      settings: [["--ab-goal-ring", "How big the ring is. Without it, the ring fills the widget"]],
    },
  ],
  body: () => `<h3 class="widget-title">Monthly goal</h3>
<div class="widget-ring">
  <meter class="meter meter-circle" value="0.72" style="--ab-meter-value: 0.72" aria-label="Monthly goal"></meter>
  <p class="widget-value">72%</p>
</div>
<p class="widget-note widget-from-m">$72k of $100k, 8 days left</p>`,
});
