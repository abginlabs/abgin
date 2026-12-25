import type { About } from "./types.ts";

const about: About = {
  title: "Climb",
  group: "Numbers",
  design: { of: "goal", name: "Climb" },
  text: "A goal in ten steps, each higher than the one before.",
  find: "progress target steps stairs bars",
  needs: ["chart"],
  look: ["glow", "oklch(76% 0.15 75)", 40],
  empty: "No goal set",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-goal-climb" data-surface="bar" style="--ab-goal-share: 0.72">
  <div class="widget-body">
    <h3 class="widget-title">Monthly goal</h3>
    <p class="widget-value">72%</p>
    <p class="widget-note widget-from-m">$28k to go</p>
    <div class="widget-detail chart" role="img" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
  </div>
</article>`,
  follow: [{ read: ".widget-value", to: "--ab-goal-share", by: "percent" }],
  options: [
    { label: "How far", as: "share", set: "--ab-goal-share" },
    { label: "Color of the steps", as: "color", set: "--ab-goal-color" },
  ],
};
export default about;
