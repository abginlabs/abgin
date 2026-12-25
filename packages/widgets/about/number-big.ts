import type { About } from "./types.ts";

const about: About = {
  title: "Big number",
  group: "Numbers",
  design: { of: "number", name: "Big" },
  text: "The number fills the widget.",
  find: "kpi stat sales wall screen",
  needs: ["badge"],
  look: ["glow", "oklch(52% 0.2 285)", 60],
  empty: "No sales yet",
  error: "Can't reach the shop",
  html: `
<article class="card widget widget-m widget-number-big" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Sales today</h3>
    <p class="widget-value">$12,480</p>
    <p class="widget-note"><span class="badge badge-sm badge-soft badge-success">+12%</span> in a day</p>
    <ul class="widget-rows widget-from-l">
      <li><span>Website</span><b>$7,740</b></li>
      <li><span>App</span><b>$3,370</b></li>
      <li><span>Shops</span><b>$1,370</b></li>
    </ul>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Number" },
  show: { ".widget-rows": "Its parts in large" },
  follow: [{ read: ".widget-value", to: "--ab-number-letters", by: "letters" }],
  options: [
    {
      label: "Letters of the number",
      as: "number",
      set: "--ab-number-letters",
      min: 2,
      max: 14,
      auto: 7,
      help: "The number is as big as so many letters allow.",
    },
  ],
};
export default about;
