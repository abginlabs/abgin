import type { About } from "./types.ts";

const about: About = {
  title: "Scale",
  group: "Numbers",
  design: { of: "gauge", name: "Scale" },
  text: "Where a value stands on a line from good to bad.",
  find: "air quality index range slider uv",
  needs: [],
  look: ["tint", "oklch(45% 0.1 230)", 50],
  empty: "No place chosen",
  error: "Can't reach the station",
  html: `
<article class="card widget widget-m widget-gauge-scale" data-surface="bar" style="--ab-gauge-share: 0.21">
  <div class="widget-body">
    <h3 class="widget-title">Air quality</h3>
    <p class="widget-value">42 <small>Good</small></p>
    <p class="widget-note widget-from-l">Open the windows, the air stays clean until the evening.</p>
    <i class="widget-line"></i>
    <p class="widget-ends"><span>0</span><span>50</span><span>100</span><span>150</span><span>200</span></p>
  </div>
</article>`,
  names: { ".widget-value small": "What it means", ".widget-ends > span": "Number under the line" },
  show: { ".widget-ends": "Numbers under the line" },
  options: [
    { label: "Where the value stands", as: "share", set: "--ab-gauge-share" },
    { label: "Colors of the line", as: "paint", set: "--ab-gauge-colors" },
  ],
};
export default about;
