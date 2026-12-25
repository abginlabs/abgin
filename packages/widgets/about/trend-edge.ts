import type { About } from "./types.ts";

const about: About = {
  title: "To the edges",
  group: "Charts",
  design: { of: "trend", name: "To the edges" },
  text: "The line runs through the whole widget.",
  find: "line graph area sparkline full revenue",
  needs: ["chart", "badge"],
  script: "autoInit",
  look: ["glow", "oklch(48% 0.18 265)", 50],
  empty: "No sales yet",
  error: "Can't reach the shop",
  html: `
<article class="card widget widget-m widget-trend-edge" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Revenue</h3>
    <p class="widget-value">$48,200</p>
    <p class="widget-note widget-from-m"><span class="badge badge-sm badge-soft badge-success">+8%</span> this year</p>
    <div
      class="widget-detail chart chart-line chart-plain"
      data-values="21000, 24500, 22800, 29000, 27500, 34800, 31200, 38900, 36400, 43100, 41600, 48200"
      aria-label="Revenue this year"
      data-format="currency:USD"
      data-labels="Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec"
    ></div>
  </div>
</article>`,
};
export default about;
