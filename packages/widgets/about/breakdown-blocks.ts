import type { About } from "./types.ts";

const about: About = {
  title: "Blocks",
  group: "Charts",
  design: { of: "breakdown", name: "Blocks" },
  text: "The bigger the part, the bigger its block.",
  find: "treemap storage parts share space disk",
  needs: [],
  look: ["sweep", "oklch(48% 0.17 285)", 50],
  empty: "Nothing is stored yet",
  error: "Can't reach the disk",
  html: `
<article class="card widget widget-m widget-breakdown-blocks" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Storage</h3>
    <p class="widget-value widget-from-l">76 GB</p>
    <ul
      class="widget-rows"
      style="--ab-breakdown-1: 38; --ab-breakdown-2: 21; --ab-breakdown-3: 11; --ab-breakdown-4: 6"
    >
      <li><span>Photos</span><b>38 GB</b></li>
      <li><span>Apps</span><b>21 GB</b></li>
      <li><span>Music</span><b>11 GB</b></li>
      <li><span>Mail</span><b>6 GB</b></li>
    </ul>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Number" },
  rows: [{ label: "Color of the block", as: "color", set: "--ab-breakdown-color" }],
  follow: [{ in: ".widget-rows > li", read: "b", to: "--ab-breakdown-#", by: "number" }],
  most: 4,
  written: ["--ab-breakdown-1", "--ab-breakdown-2", "--ab-breakdown-3", "--ab-breakdown-4"],
};
export default about;
