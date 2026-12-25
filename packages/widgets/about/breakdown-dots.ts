import type { About } from "./types.ts";

const about: About = {
  title: "Dots",
  group: "Charts",
  design: { of: "breakdown", name: "Dots" },
  text: "A whole as fifty dots: one dot is two of a hundred.",
  find: "waffle people parts share split percent",
  needs: ["chart"],
  script: "autoInit",
  look: ["tint", "oklch(88% 0.07 20)", 50],
  empty: "No payments yet",
  error: "Can't reach the shop",
  html: `
<article class="card widget widget-m widget-breakdown-dots" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Payments</h3>
    <p class="widget-value">52%</p>
    <p class="widget-note">by card</p>
    <div
      class="widget-detail chart chart-split chart-values"
      data-values="0.52, 0.26, 0.14, 0.08"
      aria-label="How people pay"
      data-format="percent"
      data-labels="Card, Cash, Wallet, Other"
    ></div>
  </div>
</article>`,
  written: ["--ab-chart-from"],
  without: ["Color", "Thickness of the bar", "Corners"],
};
export default about;
