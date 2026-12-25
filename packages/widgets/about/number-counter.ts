import type { About } from "./types.ts";

const about: About = {
  title: "Counter",
  group: "Numbers",
  design: { of: "number", name: "Counter" },
  text: "A number on flaps, like the board of a station.",
  find: "visitors flip digits live odometer",
  needs: ["badge"],
  look: ["tint", "oklch(30% 0.05 265)", 50],
  empty: "Nobody yet",
  error: "Can't reach the shop",
  html: `
<article class="card widget widget-m widget-number-counter" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Visitors</h3>
    <p class="widget-value">024816</p>
    <p class="widget-note"><span class="badge badge-sm badge-soft badge-success">+312</span> today</p>
    <ul class="widget-rows widget-from-l">
      <li><span>Yesterday</span><b>481</b></li>
      <li><span>This week</span><b>2,180</b></li>
      <li><span>Best day</span><b>674</b></li>
    </ul>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Number" },
  show: { ".widget-rows": "More numbers in large" },
  follow: [{ read: ".widget-value", to: "--ab-number-letters", by: "letters" }],
  options: [
    {
      label: "Digits",
      as: "number",
      set: "--ab-number-letters",
      min: 2,
      max: 9,
      auto: 6,
      help: "The flaps share the width.",
    },
    { label: "Color of the flaps", as: "color", set: "--ab-number-flap" },
    { label: "Color of the digits", as: "color", set: "--ab-number-ink" },
  ],
};
export default about;
