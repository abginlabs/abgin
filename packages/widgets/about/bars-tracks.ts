import type { About } from "./types.ts";

const about: About = {
  title: "Tracks",
  group: "Charts",
  design: { of: "bars", name: "Tracks" },
  text: "Every day against the most it can be.",
  find: "column days active hours capsule week",
  needs: ["chart"],
  script: "autoInit",
  look: ["glow", "oklch(50% 0.2 300)", 50],
  empty: "Nothing measured yet",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-bars-tracks" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Active time</h3>
    <p class="widget-value">6h 20m</p>
    <p class="widget-note widget-from-m">Best day: Thursday</p>
    <div
      class="widget-detail chart chart-bars chart-plain"
      data-values="5.4, 7.2, 4.6, 10.2, 8.7, 3.3, 6.3"
      aria-label="Active hours this week"
      data-max="11"
      data-current="last"
      data-labels="Mon, Tue, Wed, Thu, Fri, Sat, Sun"
    ></div>
  </div>
</article>`,
  without: ["Corners"],
};
export default about;
