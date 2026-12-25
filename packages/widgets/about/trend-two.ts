import type { About } from "./types.ts";

const about: About = {
  title: "Two lines",
  group: "Charts",
  design: { of: "trend", name: "Two lines" },
  text: "A value, and the same days before it.",
  find: "compare last week line graph visitors",
  needs: ["chart"],
  script: "autoInit",
  look: null,
  empty: "No visits yet",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-trend-two" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Visitors</h3>
    <p class="widget-value">9,204</p>
    <ul class="chart-legend widget-from-m">
      <li>This week</li>
      <li>Last week</li>
    </ul>
    <div class="widget-detail">
      <div
        class="chart chart-line chart-plain"
        data-values="820, 1130, 1010, 1540, 1420, 1510, 1774"
        aria-label="Visitors this week"
        data-labels="Mon, Tue, Wed, Thu, Fri, Sat, Sun"
        data-min="700"
        data-max="1800"
      ></div>
      <div
        class="chart chart-line chart-plain"
        data-values="980, 900, 1240, 1130, 1340, 1300, 1390"
        aria-label="Visitors last week"
        data-labels="Mon, Tue, Wed, Thu, Fri, Sat, Sun"
        data-min="700"
        data-max="1800"
      ></div>
    </div>
  </div>
</article>`,
  names: {
    ".chart-legend > li": "Name of the line",
    ".chart:first-child": "The first line",
    ".chart": "The second line",
  },
  show: { ".chart-legend": "Names of the lines" },
};
export default about;
