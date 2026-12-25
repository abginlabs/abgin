import type { About } from "./types.ts";

const about: About = {
  title: "Now and before",
  group: "Numbers",
  design: { of: "number", name: "Now and before" },
  text: "A value beside the one it is measured against.",
  find: "compare yesterday last week difference",
  needs: [],
  look: ["sweep", "oklch(50% 0.13 165)", 40],
  empty: "No sales yet",
  error: "Can't reach the shop",
  html: `
<article class="card widget widget-m widget-number-before" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Sales</h3>
    <ul class="widget-rows">
      <li style="--ab-number-share: 1"><b>$12,480</b><span>sales</span><i>Today</i></li>
      <li style="--ab-number-share: 0.78"><b>$9,740</b><span>sales</span><i>Yesterday</i></li>
      <li class="widget-from-l" style="--ab-number-share: 0.63"><b>$7,860</b><span>sales</span><i>A week ago</i></li>
    </ul>
  </div>
</article>`,
  names: { "li > b": "Number", "li > span": "What it counts", "li > i": "When" },
  show: { "li > span": "What it counts" },
  rows: [{ label: "Length of the bar", as: "share", set: "--ab-number-share" }],
  follow: [{ in: ".widget-rows > li", read: "b", to: "--ab-number-share", by: "most" }],
  options: [
    { label: "Color of the first bar", as: "color", set: "--ab-number-color" },
    { label: "Word on the first bar", as: "color", set: "--ab-number-ink" },
  ],
  most: 3,
};
export default about;
