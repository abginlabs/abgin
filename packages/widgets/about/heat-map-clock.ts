import type { About } from "./types.ts";

const about: About = {
  title: "Around the clock",
  group: "Charts",
  design: { of: "heat-map", name: "Around the clock" },
  text: "The 24 hours of a day as a ring, midnight at the top.",
  find: "busy hours ring day radial circle 24",
  needs: ["chart"],
  script: "autoInit",
  look: ["glow", "oklch(42% 0.15 280)", 60],
  empty: "No visits yet",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-heat-map-clock" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Busy hours</h3>
    <p class="widget-value">14:00</p>
    <p class="widget-note">is the busiest</p>
    <div
      class="widget-detail chart chart-heat"
      data-values="0, 1, 2, 3, 0, 1, 14, 16, 28, 24, 36, 38, 44, 46, 62, 44, 36, 38, 24, 26, 18, 14, 2, 3"
      aria-label="Visits in each hour of the day"
      data-labels="0:00, 1:00, 2:00, 3:00, 4:00, 5:00, 6:00, 7:00, 8:00, 9:00, 10:00, 11:00, 12:00, 13:00, 14:00, 15:00, 16:00, 17:00, 18:00, 19:00, 20:00, 21:00, 22:00, 23:00"
    ></div>
  </div>
</article>`,
  options: [
    { label: "Size of the ring", as: "length", set: "--ab-heat-map-ring", min: 4, max: 16, step: 0.25 },
    { label: "Color of the ring", as: "color", set: "--ab-heat-map-color" },
  ],
  most: 24,
  without: ["Color", "Corners"],
};
export default about;
