import { widgetPage } from "./kit/widget.ts";

/** Customers by day and hour, most of them on Wednesday afternoon. */
const customers = Array.from({ length: 56 }, (_, place) => {
  const [day, hour] = [Math.floor(place / 8), place % 8];
  return Math.max(0, 34 - Math.abs(hour - 5) * 7 - Math.abs(day - 2) * 5 + ((place * 7) % 5));
}).join(", ");

export const page = widgetPage({
  since: "0.5.0",
  title: "Heat map widget",
  name: "heat-map",
  lead: "When something happens most, by day and hour.",
  also: "busy hours activity grid",
  sheets: ["chart"],
  colors: ["oklch(50% 0.15 160)", "oklch(52% 0.17 275)", "oklch(56% 0.19 20)"],
  more: [
    {
      title: "The numbers",
      text: "They go row by row: all hours of Monday first, then Tuesday. Say the answer in words too, because nobody should have to compare shades.",
      settings: [
        ["data-values", "One number for each square"],
        ["data-columns", "The names over the squares, up to twelve"],
        ["data-rows", "The names beside them"],
      ],
    },
  ],
  body: () => `<h3 class="widget-title">Busy hours</h3>
<p class="widget-value">Wed, 14:00</p>
<p class="widget-note">is the busiest</p>
<div class="widget-detail chart chart-heat" data-columns="9, 10, 11, 12, 13, 14, 15, 16"
  data-rows="Mon, Tue, Wed, Thu, Fri, Sat, Sun" aria-label="Customers by day and hour"
  data-values="${customers}"></div>`,
});
