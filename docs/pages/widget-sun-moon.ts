import { startOf, widgetPage } from "./kit/widget.ts";

const fact = (name: string, value: string) => `<li><span>${name}</span><b>${value}</b></li>`;

export const page = widgetPage({
  since: "0.10.0",
  title: "Sun and moon widget",
  name: "sun-moon",
  lead: "The sun on its way from sunrise to sunset, and the moon through the night.",
  also: "sunrise sunset day night weather sky",
  attributes: 'data-rise="07:11" data-set="16:58" data-time-zone="Asia/Tehran"',
  rows: [fact("Sunrise", "07:11"), fact("Daylight", "9 h 47 min"), fact("Moon", "Nearly full")],
  still: `<h3 class="widget-title">Tehran</h3>
<p class="widget-value">16:58</p>
<p class="widget-note" data-for="day">Sunset</p>
<div class="widget-way"><i></i></div>`,
  script: startOf("sun-moon", "sunMoon"),
  note: "The script writes what comes next: the sunset by day, the sunrise by night.",
  more: [
    {
      title: "The time",
      settings: [
        ["data-rise", "When the sun rises there today, as hours and minutes of 24. Your weather data has it"],
        ["data-set", "When it sets"],
        ["data-time-zone", "The zone of the place by its IANA name. Without it, the reader’s own"],
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-sun-at", "Without the script: how far it is on its way, from 0 to 1. Add data-night for the moon"],
        ["--ab-sun-day", "The sky by day, a color or a gradient. Keep it light"],
        ["--ab-sun-night", "The sky by night. Keep it dark"],
      ],
    },
  ],
  body: (rows) => `<h3 class="widget-title">Tehran</h3>
<p class="widget-value"></p>
<p class="widget-note" data-for="day">Sunset</p>
<p class="widget-note" data-for="night">Sunrise</p>
<div class="widget-way" aria-hidden="true"><i></i></div>
<ul class="widget-rows widget-from-l">
  ${rows}
</ul>`,
});
