import type { About } from "./types.ts";

const about: About = {
  title: "Half a year",
  group: "Charts",
  design: { of: "heat-map", name: "Half a year" },
  text: "A square for each day, a column for each week.",
  find: "contributions activity streak days github calendar",
  needs: ["chart"],
  script: "autoInit",
  look: ["tint", "oklch(27% 0.04 155)", 50],
  empty: "Nothing happened yet",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-heat-map-year" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Activity</h3>
    <p class="widget-value">681</p>
    <p class="widget-note">changes</p>
    <div
      class="widget-detail chart chart-heat chart-days"
      data-values="0, 8, 0, 0, 5, 0, 0, 8, 8, 4, 7, 6, 1, 0, 3, 10, 10, 0, 10, 0, 2, 17, 0, 7, 23, 13, 1, 1, 26, 25, 4, 3, 22, 0, 0, 2, 6, 2, 28, 10, 2, 3, 0, 2, 9, 8, 5, 0, 3, 0, 3, 3, 12, 23, 0, 0, 3, 1, 2, 3, 2, 0, 1, 0, 13, 3, 11, 6, 0, 0, 2, 4, 9, 1, 5, 0, 0, 0, 0, 0, 3, 4, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 3, 2, 2, 1, 0, 0, 0, 0, 4, 7, 0, 7, 0, 1, 13, 8, 2, 0, 8, 1, 0, 1, 3, 16, 6, 2, 1, 1, 3, 14, 4, 1, 2, 3, 3, 12, 23, 26, 1, 12, 0, 0, 10, 19, 29, 7, 1, 0, 0"
      aria-label="Changes on each day of the last half year"
    ></div>
    <ul class="widget-rows widget-from-l">
      <li><span>Best day</span><b>December 23</b></li>
      <li><span>Without a break</span><b>19 days</b></li>
      <li><span>This week</span><b>66 changes</b></li>
    </ul>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Value" },
  options: [{ label: "Color of the squares", as: "color", set: "--ab-heat-map-color" }],
  without: ["Color"],
};
export default about;
