import { widgetPage } from "./kit/widget.ts";

const goals = [
  ["Sales", 0.82, "error"],
  ["Calls", 0.6, "success"],
  ["Replies", 0.45, "info"],
] as const;
const inColor = (color: string) => `--ab-rings-color: var(--ab-color-${color})`;
const circles = goals
  .map(
    ([name, value, color]) =>
      `<meter class="meter meter-circle" value="${String(value)}" style="--ab-meter-value: ${String(value)}; ${inColor(color)}" aria-label="${name}"></meter>`,
  )
  .join("\n  ");

export const page = widgetPage({
  since: "0.5.1",
  title: "Rings widget",
  name: "rings",
  lead: "Up to three goals in one picture.",
  also: "activity goals circles progress",
  sheets: ["meter"],
  rows: goals.map(
    ([name, value, color]) =>
      `<li style="${inColor(color)}"><span>${name}</span><b>${String(Math.round(value * 100))}%</b></li>`,
  ),
  colors: ["oklch(52% 0.18 300)", "oklch(56% 0.19 20)", "oklch(50% 0.13 200)"],
  more: [
    {
      title: "Customize",
      settings: [
        ["--ab-rings-color", "On a ring and its row: their color"],
        ["--ab-rings-size", "How big the outer ring is. Without it, the rings fill the widget"],
      ],
    },
  ],
  body: (rows) => `<h3 class="widget-title">Today’s goals</h3>
<div class="widget-ring">
  ${circles}
</div>
<ul class="widget-detail widget-rows">
  ${rows}
</ul>`,
});
