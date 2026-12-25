import { widgetPage } from "./kit/widget.ts";

const task = (name: string, time: string, done = "") =>
  `<li><label><input type="checkbox" class="checkbox"${done} /><span>${name}</span><time>${time}</time></label></li>`;

export const page = widgetPage({
  since: "0.5.0",
  title: "Checklist widget",
  name: "checklist",
  lead: "What is left to do, with a box to tick.",
  also: "todo tasks to do",
  rows: [
    task("Send the offer", "9:30", " checked"),
    task("Call the bank", "11:00"),
    task("Review designs", "13:00"),
    task("Order new chairs", "14:30", " checked"),
    task("Plan next week", "16:00"),
    task("Write to Omar", "17:30"),
  ],
  colors: ["oklch(55% 0.17 145)", "oklch(56% 0.19 25)", "oklch(52% 0.16 270)"],
  more: [
    {
      title: "Save what people tick",
      text: "Your app hears change on a box, saves it, and writes the new count.",
      code: `list.addEventListener("change", () => {
  const left = list.querySelectorAll("input:not(:checked)").length;
  count.textContent = left + " left";
});`,
    },
  ],
  body: (rows) => `<h3 class="widget-title">To do today</h3>
<p class="widget-value widget-from-m">4 left</p>
<p class="widget-note widget-from-m">2 of 6 done</p>
<ul class="widget-detail widget-rows">
  ${rows}
</ul>`,
});
