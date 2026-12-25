import { widgetPage } from "./kit/widget.ts";

const action = (icon: string, name: string, color: string) => `<li>
  <button class="tile tile-${color}">
    <span class="tile-media">{{${icon}}}</span>
    <span class="tile-label">${name}</span>
  </button>
</li>`;

export const page = widgetPage({
  since: "0.5.0",
  title: "Quick actions widget",
  name: "quick-actions",
  lead: "The things people do most, one press away.",
  also: "buttons shortcuts tiles",
  sheets: ["tile"],
  few: 4,
  rows: [
    action("plus", "New order", "primary"),
    action("invoice", "Invoice", "success"),
    action("mail", "Message", "warning"),
    action("upload", "Upload", "error"),
    action("user", "Customer", "info"),
    action("chart", "Report", "neutral"),
  ],
  colors: ["oklch(50% 0.17 270)", "oklch(55% 0.16 165)", "oklch(55% 0.19 340)"],
  note: "Each one is a Tile, as a button or a link.",
  body: (rows) => `<h3 class="widget-title">Quick actions</h3>
<ul class="widget-rows">
  ${rows}
</ul>`,
});
