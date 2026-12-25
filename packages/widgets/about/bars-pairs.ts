import type { About } from "./types.ts";

const about: About = {
  title: "Pairs",
  group: "Charts",
  design: { of: "bars", name: "Pairs" },
  text: "Each month beside the same month a year before.",
  find: "compare last year column grouped revenue",
  needs: ["chart"],
  look: ["tint", "oklch(47% 0.12 170)", 50],
  empty: "No sales yet",
  error: "Can't reach the shop",
  html: `
<article class="card widget widget-m widget-bars-pairs" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Revenue</h3>
    <p class="widget-value">$48.2K</p>
    <ul class="chart-legend widget-from-m">
      <li>2026</li>
      <li>2025</li>
    </ul>
    <div
      class="widget-detail chart chart-bars chart-plain"
      role="img"
      aria-label="Revenue of the last six months beside the year before. Every month but September was better"
      style="--ab-chart-max: 100"
    >
      <i style="--ab-chart-value: 52; --ab-bars-before: 44"><span>Jul</span></i>
      <i style="--ab-chart-value: 60; --ab-bars-before: 50"><span>Aug</span></i>
      <i style="--ab-chart-value: 48; --ab-bars-before: 54"><span>Sep</span></i>
      <i style="--ab-chart-value: 74; --ab-bars-before: 58"><span>Oct</span></i>
      <i style="--ab-chart-value: 82; --ab-bars-before: 66"><span>Nov</span></i>
      <i style="--ab-chart-value: 94; --ab-bars-before: 70"><span>Dec</span></i>
    </div>
  </div>
</article>`,
  names: { ".chart-legend > li": "Name of the bar" },
  show: { ".chart-legend": "Names of the bars" },
  options: [
    {
      label: "Names and numbers",
      as: "marks",
      on: ".chart",
      ends: "most",
      marks: {
        Now: "--ab-chart-value",
        Before: "--ab-bars-before",
      },
    },
    { label: "Color of now", as: "color", set: "--ab-bars-color" },
    { label: "Color of before", as: "color", set: "--ab-bars-before-color" },
  ],
};
export default about;
