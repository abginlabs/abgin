import type { About } from "./types.ts";

const about: About = {
  title: "Hours",
  group: "Charts",
  design: { of: "bars", name: "Hours" },
  text: "The day so far, and what comes.",
  find: "column day power energy visits forecast hour",
  needs: ["chart"],
  script: "autoInit",
  look: ["glow", "oklch(82% 0.15 90)", 35],
  empty: "Nothing measured yet",
  error: "Can't reach the meter",
  html: `
<article class="card widget widget-m widget-bars-hours" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Power today</h3>
    <p class="widget-value">14.2 <small>kWh</small></p>
    <p class="widget-note widget-from-m">Most at 13:00</p>
    <div
      class="widget-detail chart chart-bars chart-plain"
      data-values="0.4, 0.4, 0.3, 0.3, 0.3, 0.5, 0.9, 1.3, 1.2, 1.0, 0.9, 1.1, 1.4, 1.5, 1.3, 1.1, 1.3, 1.8, 2.1, 2.0, 1.5, 1.1, 0.7, 0.5"
      aria-label="Power for each hour of today"
      data-current="14:00"
      data-labels="0:00, 1:00, 2:00, 3:00, 4:00, 5:00, 6:00, 7:00, 8:00, 9:00, 10:00, 11:00, 12:00, 13:00, 14:00, 15:00, 16:00, 17:00, 18:00, 19:00, 20:00, 21:00, 22:00, 23:00"
    ></div>
  </div>
</article>`,
};
export default about;
