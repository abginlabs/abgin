import { widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.5.0",
  title: "Gauge widget",
  name: "gauge",
  lead: "Where a value stands between two ends.",
  also: "meter dial load speed temperature",
  sheets: ["meter"],
  colors: ["oklch(50% 0.13 215)", "oklch(58% 0.18 40)", "oklch(52% 0.18 300)"],
  more: [
    {
      title: "A warning",
      text: "Give the arc another color, and say it in the note too: “High, 17 of 18 cores busy”.",
      code: `<meter class="meter meter-circle meter-warning" value="0.94" style="--ab-meter-value: 0.94" aria-label="Server load"></meter>`,
    },
    {
      title: "Customize",
      settings: [["--ab-gauge-ring", "How big the arc is. Without it, the arc fills the widget"]],
    },
  ],
  body: () => `<h3 class="widget-title">Server load</h3>
<div class="widget-ring">
  <meter class="meter meter-circle" value="0.68" style="--ab-meter-value: 0.68" aria-label="Server load"></meter>
  <p class="widget-value">68%</p>
  <small>0</small><small>100</small>
</div>
<p class="widget-note widget-from-m">Normal, 12 of 18 cores busy</p>`,
});
