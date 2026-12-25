import type { About } from "./types.ts";

const row = (name: string, more: string, values: string, value: string, change: string): string => `
      <li>
        <b>${name}</b>
        <span>${more}</span>
        <div class="chart chart-line chart-plain" role="img" aria-label="${name}, the last seven days" data-values="${values}"></div>
        <b>${value}</b>
        <small class="widget-${change.startsWith("+") ? "up" : "down"}">${change}</small>
      </li>`;

const about: About = {
  title: "Watch list",
  group: "Charts",
  design: { of: "trend", name: "Watch list" },
  text: "A few things that go up and down, each with its line.",
  find: "stocks shares sparkline market crypto rows",
  needs: ["chart"],
  script: "autoInit",
  look: ["tint", "oklch(24% 0.03 265)", 50],
  empty: "Nothing to watch yet",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-trend-watch" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Sales by place</h3>
    <ul class="widget-rows">${[
      row("Shop", "Online", "4, 6, 5, 8, 7, 9, 12", "$7,740", "+8.2%"),
      row("App", "iOS and Android", "9, 8, 9, 7, 8, 6, 5", "$3,370", "−3.1%"),
      row("Stores", "Four cities", "5, 5, 6, 5, 7, 7, 8", "$1,370", "+1.4%"),
      row("Partners", "Six companies", "3, 4, 4, 6, 5, 7, 7", "$1,120", "+2.6%"),
      row("Phone", "Orders by call", "6, 6, 5, 5, 4, 4, 3", "$640", "−4.8%"),
      row("Market", "On Saturdays", "2, 3, 5, 4, 6, 8, 9", "$510", "+12%"),
    ].join("")}
    </ul>
  </div>
</article>`,
  names: { "li > span": "Second line", "li > b:first-child": "Name", "li > b": "Value", "li > small": "Change" },
  show: { "li > span": "Second line", "li > .chart": "Lines" },
  rows: [{ label: "It went", as: "choice", on: "small", class: { Up: "widget-up", Down: "widget-down" } }],
};
export default about;
