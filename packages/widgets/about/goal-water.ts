import type { About } from "./types.ts";

const about: About = {
  title: "Water",
  group: "Numbers",
  design: { of: "goal", name: "Water" },
  text: "A goal that fills the widget from its foot.",
  find: "progress target fill level wave tank",
  needs: [],
  look: ["tint", "oklch(50% 0.14 240)", 50],
  empty: "No goal set",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-goal-water" data-surface="bar" style="--ab-goal-share: 0.62">
  <div class="widget-body">
    <h3 class="widget-title">Monthly goal</h3>
    <p class="widget-value">62%</p>
    <p class="widget-note">$62k of $100k</p>
  </div>
</article>`,
  follow: [{ read: ".widget-value", to: "--ab-goal-share", by: "percent" }],
  options: [
    { label: "How far", as: "share", set: "--ab-goal-share" },
    { label: "Color of the water", as: "color", set: "--ab-goal-color" },
  ],
};
export default about;
