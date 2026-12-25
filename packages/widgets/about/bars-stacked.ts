import type { About } from "./types.ts";

const about: About = {
  title: "Stacked bars",
  group: "Charts",
  design: { of: "bars", name: "Stacked" },
  text: "What each day is made of, on one bar.",
  find: "column stack parts share web app shop",
  needs: ["chart"],
  look: null,
  empty: "No orders yet",
  error: "Can't reach the shop",
  html: `
<article class="card widget widget-m widget-bars-stacked" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Orders</h3>
    <p class="widget-value">1,848</p>
    <ul class="chart-legend widget-from-m">
      <li>Web</li>
      <li>App</li>
      <li>Shop</li>
    </ul>
    <div
      class="widget-detail chart chart-bars chart-plain"
      role="img"
      aria-label="Orders of the last seven days. About half came from the web, a third from the app and the rest from the shop"
      style="--ab-chart-max: 368"
    >
      <i style="--ab-bars-one: 120; --ab-bars-two: 72; --ab-bars-three: 40"><span>Mon</span></i>
      <i style="--ab-bars-one: 152; --ab-bars-two: 80; --ab-bars-three: 56"><span>Tue</span></i>
      <i style="--ab-bars-one: 104; --ab-bars-two: 64; --ab-bars-three: 32"><span>Wed</span></i>
      <i style="--ab-bars-one: 184; --ab-bars-two: 112; --ab-bars-three: 72"><span>Thu</span></i>
      <i style="--ab-bars-one: 176; --ab-bars-two: 96; --ab-bars-three: 64"><span>Fri</span></i>
      <i style="--ab-bars-one: 80; --ab-bars-two: 56; --ab-bars-three: 24"><span>Sat</span></i>
      <i style="--ab-bars-one: 136; --ab-bars-two: 80; --ab-bars-three: 48"><span>Sun</span></i>
    </div>
  </div>
</article>`,
  names: { ".chart-legend > li": "Name of the part" },
  show: { ".chart-legend": "Names of the parts" },
  options: [
    {
      label: "Names and numbers",
      as: "marks",
      on: ".chart",
      ends: "sum",
      marks: {
        First: "--ab-bars-one",
        Second: "--ab-bars-two",
        Third: "--ab-bars-three",
      },
    },
    { label: "Color of the first", as: "color", set: "--ab-bars-one-color" },
    { label: "Color of the second", as: "color", set: "--ab-bars-two-color" },
    { label: "Color of the third", as: "color", set: "--ab-bars-three-color" },
  ],
};
export default about;
