import { widgetPage } from "./kit/widget.ts";

const control = (icon: string, name: string, note: string, on = "") => `<li>
  <label>
    <span class="widget-sign">{{${icon}}}</span>
    <b>${name}</b>
    <small>${note}</small>
    <input type="checkbox" role="switch" class="toggle toggle-sm"${on} aria-label="${name}" />
  </label>
</li>`;

export const page = widgetPage({
  since: "0.5.0",
  title: "Switches widget",
  name: "switches",
  lead: "Things to turn on and off, such as the lights of an office.",
  also: "toggle smart home settings lights",
  few: 4,
  rows: [
    control("bulb", "Lights", "Four lamps", " checked"),
    control("snow", "Cooling", "Holds 22 degrees"),
    control("lock", "Door", "Locked since 18:00", " checked"),
    control("wifi", "Wi-Fi", "Six people", " checked"),
    control("bell", "Alarm", "From 20:00"),
  ],
  colors: ["oklch(48% 0.12 230)", "oklch(58% 0.17 50)", "oklch(50% 0.17 290)"],
  note: "A press anywhere on a row turns it. The large size shows the line under the name too.",
  body: (rows) => `<h3 class="widget-title">Office</h3>
<ul class="widget-rows">
  ${rows}
</ul>`,
});
