import type { About } from "./types.ts";

const about: About = {
  title: "Wide bars",
  group: "Numbers",
  design: { of: "rings", name: "Wide bars" },
  text: "Up to three goals, each named on its bar.",
  find: "goals progress three horizontal",
  needs: [],
  look: ["tint", "oklch(46% 0.16 20)", 50],
  empty: "No goals set",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-rings-bars" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Today's goals</h3>
    <ul class="widget-rows">
      <li style="--ab-rings-share: 0.82"><span>Sales</span><b>82%</b></li>
      <li style="--ab-rings-share: 0.6"><span>Calls</span><b>60%</b></li>
      <li style="--ab-rings-share: 0.45"><span>Mails</span><b>45%</b></li>
    </ul>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Number" },
  rows: [
    { label: "Length of the bar", as: "share", set: "--ab-rings-share" },
    {
      label: "Color of the bar",
      as: "color",
      set: "--ab-rings-color",
      help: "Keep it quiet, because the words stand on it.",
    },
  ],
  follow: [{ in: ".widget-rows > li", read: "b", to: "--ab-rings-share", by: "percent" }],
};
export default about;
