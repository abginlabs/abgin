import type { About } from "./types.ts";

const about: About = {
  title: "Four numbers",
  group: "Numbers",
  design: { of: "number", name: "Four" },
  text: "Four values at a glance, and how each changed.",
  find: "kpi stats overview summary shop",
  needs: [],
  look: null,
  empty: "No sales yet",
  error: "Can't reach the shop",
  html: `
<article class="card widget widget-m widget-number-four" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">The shop today</h3>
    <ul class="widget-rows">
      <li><span>Sales</span><b>$12.4K</b><small class="widget-up">+12%</small></li>
      <li><span>Orders</span><b>318</b><small class="widget-up">+4%</small></li>
      <li><span>Visitors</span><b>9,204</b><small class="widget-up">+9%</small></li>
      <li><span>Basket</span><b>$39</b><small class="widget-down">−2%</small></li>
    </ul>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Number", "li > small": "Change" },
  show: { "li > small": "Changes" },
  rows: [
    {
      label: "It went",
      as: "choice",
      on: "small",
      class: { Up: "widget-up", Down: "widget-down", "Neither way": "" },
    },
  ],
  most: 4,
};
export default about;
