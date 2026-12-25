import type { About } from "./types.ts";

const about: About = {
  title: "Donut",
  group: "Charts",
  design: { of: "breakdown", name: "Donut" },
  text: "The parts of a whole as a ring, with the whole in its middle.",
  find: "ring pie parts share split payments",
  needs: ["chart"],
  script: "autoInit",
  look: null,
  empty: "No payments yet",
  error: "Can't reach the shop",
  html: `
<article class="card widget widget-m widget-breakdown-donut" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Payments</h3>
    <p class="widget-value">$48K</p>
    <p class="widget-note">this month</p>
    <div
      class="widget-detail chart chart-split chart-values"
      data-values="0.52, 0.26, 0.14, 0.08"
      aria-label="How people pay"
      data-format="percent"
      data-labels="Card, Cash, Wallet, Other"
    ></div>
  </div>
</article>`,
  options: [{ label: "Size of the ring", as: "length", set: "--ab-breakdown-ring", min: 4, max: 16, step: 0.25 }],
  written: ["--ab-chart-from"],
  without: ["Color", "Thickness of the bar", "Corners"],
};
export default about;
