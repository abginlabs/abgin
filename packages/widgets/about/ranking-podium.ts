import type { About } from "./types.ts";

const about: About = {
  title: "Podium",
  group: "Charts",
  design: { of: "ranking", name: "Podium" },
  text: "The best three, the first in the middle.",
  find: "winner first second third best people sales",
  needs: ["avatar"],
  look: ["glow", "oklch(80% 0.14 85)", 40],
  empty: "No sales yet",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-ranking-podium" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Sales this month</h3>
    <ol class="widget-rows">
      <li><span class="avatar" aria-hidden="true">SA</span><span>Sara</span><b>$42K</b></li>
      <li><span class="avatar" aria-hidden="true">JK</span><span>Jonas</span><b>$31K</b></li>
      <li><span class="avatar" aria-hidden="true">OT</span><span>Omar</span><b>$24K</b></li>
    </ol>
  </div>
</article>`,
  names: { "li > span:not(.avatar)": "Name", "li > b": "Number", "li > .avatar": "Initials" },
  options: [
    {
      label: "Color of the steps",
      as: "color",
      set: "--ab-ranking-color",
      help: "Keep it quiet, because the words stand on it.",
    },
  ],
  most: 3,
};
export default about;
