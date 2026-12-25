import { widgetPage } from "./kit/widget.ts";

const level = (icon: string, name: string, value: number, color: string) => `<li>
  <span class="widget-ring">
    <meter class="meter meter-circle meter-${color}" value="${String(value)}" style="--ab-meter-value: ${String(value)}" aria-label="${name}"></meter>
    {{${icon}}}
  </span>
  <b>${String(Math.round(value * 100))}%</b>
  <span>${name}</span>
</li>`;

export const page = widgetPage({
  since: "0.5.1",
  title: "Levels widget",
  name: "levels",
  lead: "How full several things are, such as batteries.",
  also: "battery disk storage stock",
  sheets: ["meter"],
  few: 4,
  rows: [
    level("phone", "Phone", 0.84, "success"),
    level("laptop", "Laptop", 0.62, "success"),
    level("headphones", "Headset", 0.35, "warning"),
    level("watch", "Watch", 0.12, "error"),
    level("camera", "Camera", 0.91, "success"),
  ],
  colors: ["oklch(54% 0.16 150)", "oklch(50% 0.15 265)", "oklch(56% 0.17 50)"],
  more: [
    {
      title: "Customize",
      settings: [["--ab-levels-ring", "How big a ring is"]],
    },
  ],
  body: (rows) => `<h3 class="widget-title">Batteries</h3>
<ul class="widget-rows">
  ${rows}
</ul>`,
});
