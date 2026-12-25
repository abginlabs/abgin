import type { About } from "./types.ts";

const about: About = {
  title: "Week",
  group: "Numbers",
  design: { of: "goal", name: "Week" },
  text: "A habit: which days of the week are done.",
  find: "habit streak days routine",
  needs: [],
  look: ["sweep", "oklch(48% 0.19 330)", 45],
  empty: "No habit yet",
  error: "Can't reach the days",
  html: `
<article class="card widget widget-m widget-goal-week" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Daily report</h3>
    <p class="widget-value">5 days <small>in a row</small></p>
    <ol class="widget-week">
      <li data-done><span>Mon<span class="visually-hidden">, done</span></span></li>
      <li data-done><span>Tue<span class="visually-hidden">, done</span></span></li>
      <li data-done><span>Wed<span class="visually-hidden">, done</span></span></li>
      <li data-done><span>Thu<span class="visually-hidden">, done</span></span></li>
      <li data-done><span>Fri<span class="visually-hidden">, done</span></span></li>
      <li aria-current="date"><span>Sat</span></li>
      <li><span>Sun</span></li>
    </ol>
    <ul class="widget-rows widget-from-l">
      <li><span>This month</span><b>19 of 24 days</b></li>
      <li><span>Longest</span><b>23 days in a row</b></li>
      <li><span>Next report</span><b>Today, 18:00</b></li>
    </ul>
  </div>
</article>`,
  names: {
    ".widget-value small": "Words beside it",
    ".widget-week > li > span": "Day",
    ".widget-rows span": "Name",
    ".widget-rows b": "Answer",
  },
  show: { ".widget-rows": "Facts in large" },
  rows: [
    {
      label: "Done",
      as: "switch",
      attr: "data-done",
      when: ".widget-week > li",
      adds: [{ in: "span", html: '<span class="visually-hidden">, done</span>' }],
    },
    {
      label: "It is today",
      as: "switch",
      attr: "aria-current",
      value: "date",
      one: true,
      when: ".widget-week > li",
    },
  ],
  options: [
    { label: "Color of the days", as: "color", set: "--ab-goal-color" },
    { label: "Color of the ticks", as: "color", set: "--ab-goal-ink" },
  ],
};
export default about;
