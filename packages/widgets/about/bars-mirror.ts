import type { About } from "./types.ts";

const about: About = {
  title: "In and out",
  group: "Charts",
  design: { of: "bars", name: "In and out" },
  text: "What came over what went.",
  find: "cash flow income expense money column mirror",
  needs: ["chart"],
  look: null,
  empty: "No payments yet",
  error: "Can't reach the bank",
  html: `
<article class="card widget widget-m widget-bars-mirror" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Cash flow</h3>
    <p class="widget-value">+$24.2K</p>
    <p class="widget-note widget-from-m">in eight months</p>
    <ul class="chart-legend widget-from-l">
      <li>In</li>
      <li>Out</li>
    </ul>
    <div
      class="widget-detail chart chart-bars chart-plain"
      role="img"
      aria-label="Money in and out for eight months. More came in than went out in every month"
      style="--ab-chart-min: -60; --ab-chart-max: 100"
    >
      <i style="--ab-chart-value: 60; --ab-bars-out: 34"><span>May</span></i>
      <i style="--ab-chart-value: 72; --ab-bars-out: 40"><span>Jun</span></i>
      <i style="--ab-chart-value: 50; --ab-bars-out: 46"><span>Jul</span></i>
      <i style="--ab-chart-value: 84; --ab-bars-out: 38"><span>Aug</span></i>
      <i style="--ab-chart-value: 66; --ab-bars-out: 58"><span>Sep</span></i>
      <i style="--ab-chart-value: 90; --ab-bars-out: 44"><span>Oct</span></i>
      <i style="--ab-chart-value: 76; --ab-bars-out: 52"><span>Nov</span></i>
      <i style="--ab-chart-value: 96; --ab-bars-out: 40"><span>Dec</span></i>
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
      ends: "sides",
      marks: {
        In: "--ab-chart-value",
        Out: "--ab-bars-out",
      },
    },
    { label: "Color of in", as: "color", set: "--ab-bars-color" },
    { label: "Color of out", as: "color", set: "--ab-bars-out-color" },
  ],
};
export default about;
