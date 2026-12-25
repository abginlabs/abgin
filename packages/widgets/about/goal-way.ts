import type { About } from "./types.ts";

const about: About = {
  title: "Way",
  group: "Numbers",
  design: { of: "goal", name: "Way" },
  text: "A goal with five stops, ticked when you have passed them.",
  find: "progress target milestones stops line",
  needs: [],
  look: null,
  empty: "No goal set",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-goal-way" data-surface="bar" style="--ab-goal-share: 0.72">
  <div class="widget-body">
    <h3 class="widget-title">New customers</h3>
    <p class="widget-value">72 <small>of 100</small></p>
    <ol class="widget-way" aria-label="Stops">
      <li>0</li>
      <li>25</li>
      <li>50</li>
      <li>75</li>
      <li>100</li>
    </ol>
    <p class="widget-note">28 to go, 8 days left</p>
  </div>
</article>`,
  names: { ".widget-value small": "Of how many", ".widget-way > li": "Stop" },
  follow: [{ read: ".widget-value", to: "--ab-goal-share", by: "percent" }],
  options: [
    { label: "How far", as: "share", set: "--ab-goal-share" },
    { label: "Color of the way", as: "color", set: "--ab-goal-color" },
    { label: "Color of the ticks", as: "color", set: "--ab-goal-ink" },
  ],
};
export default about;
