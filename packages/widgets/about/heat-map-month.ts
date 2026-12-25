import type { About } from "./types.ts";

const about: About = {
  title: "Month of days",
  group: "Charts",
  design: { of: "heat-map", name: "Month" },
  text: "The days of a month, the busy ones marked.",
  find: "calendar busiest day visits december",
  needs: ["chart"],
  script: "autoInit",
  look: null,
  empty: "No visits yet",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-heat-map-month" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">December</h3>
    <p class="widget-value">Fri 18</p>
    <p class="widget-note">was the busiest day</p>
    <div
      class="widget-detail chart chart-heat"
      data-values=", 9, 12, 21, 38, 0, 0, 14, 24, 27, 40, 48, 9, 0, 21, 24, 43, 38, 52, 12, 0, 14, 27, 21, 9, 0, 0, 0, 0, 0, 0, 0"
      aria-label="Visits on each day of December"
      data-columns="M, T, W, T, F, S, S"
      data-labels=", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31"
    ></div>
  </div>
</article>`,
};
export default about;
