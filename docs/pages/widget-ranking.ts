import { widgetPage } from "./kit/widget.ts";

const place = (name: string, value: string, share: number) =>
  `<li style="--ab-ranking-share: ${String(share)}"><i></i><span>${name}</span><b>${value}</b></li>`;

export const page = widgetPage({
  since: "0.5.1",
  title: "Ranking widget",
  name: "ranking",
  lead: "The first ones of something, each on a bar.",
  also: "top best leaderboard pages countries",
  rows: [
    place("Home", "8,120", 1),
    place("Pricing", "5,340", 0.66),
    place("Docs", "4,410", 0.54),
    place("Blog", "2,980", 0.37),
    place("About us", "1,620", 0.2),
    place("Jobs", "890", 0.11),
    place("Contact", "540", 0.07),
  ],
  colors: ["oklch(55% 0.17 250)", "oklch(58% 0.17 140)", "oklch(56% 0.19 340)"],
  more: [
    {
      title: "Customize",
      settings: [
        ["--ab-ranking-share", "On a row: its number divided by the first one, from 0 to 1"],
        ["--ab-ranking-color", "The color of the bars. Keep it quiet, because the names stand on them"],
      ],
    },
  ],
  body: (rows) => `<h3 class="widget-title">Top pages</h3>
<ol class="widget-rows">
  ${rows}
</ol>`,
});
