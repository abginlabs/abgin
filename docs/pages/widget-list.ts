import { widgetPage } from "./kit/widget.ts";

const order = (initials: string, name: string, note: string, value: string) => `<li class="list-item">
  <span class="list-leading"><span class="avatar" aria-hidden="true">${initials}</span></span>
  <span class="list-content">
    <span class="list-title">${name}</span>
    <span class="list-subtitle">${note}</span>
  </span>
  <span class="list-trailing">${value}</span>
</li>`;

export const page = widgetPage({
  since: "0.5.0",
  title: "List widget",
  name: "list",
  lead: "The newest or the best of something, such as orders.",
  also: "orders rows latest table",
  sheets: ["list", "avatar"],
  few: 2,
  rows: [
    order("MR", "Mina Rahimi", "Two chairs, a minute ago", "$240"),
    order("JK", "Jonas Keller", "Desk lamp, 8 minutes ago", "$58"),
    order("SA", "Sara Ahmadi", "Bookshelf, 20 minutes ago", "$310"),
    order("LB", "Lena Brandt", "Rug, an hour ago", "$125"),
    order("OT", "Omar Tahan", "Coffee table, an hour ago", "$180"),
    order("EN", "Emi Nakano", "Two pillows, two hours ago", "$36"),
    order("PV", "Paul Vidal", "Mirror, three hours ago", "$92"),
  ],
  colors: ["oklch(50% 0.12 200)", "oklch(55% 0.19 330)", "oklch(48% 0.13 265)"],
  body: (rows) => `<h3 class="widget-title">Latest orders</h3>
<ul class="list list-plain list-xs widget-rows">
  ${rows}
</ul>`,
});
