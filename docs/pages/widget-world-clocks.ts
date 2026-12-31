import { startOf, widgetPage } from "./kit/widget.ts";

const city = (name: string, zone: string) =>
  `<li data-time-zone="${zone}"><b>${name}</b><span></span><time></time></li>`;

export const page = widgetPage({
  since: "0.10.0",
  title: "World clocks widget",
  name: "world-clocks",
  lead: "The time in several cities, light by day and dark by night.",
  also: "time zones cities office",
  rows: [
    city("Berlin", "Europe/Berlin"),
    city("Tokyo", "Asia/Tokyo"),
    city("New York", "America/New_York"),
    city("Sydney", "Australia/Sydney"),
    city("Los Angeles", "America/Los_Angeles"),
  ],
  still: `<h3 class="widget-title">World clocks</h3>
<ul class="widget-rows">
  <li><b>Berlin</b><span>Today</span><time>10:10</time></li>
  <li data-night><b>Tokyo</b><span>+8 h</span><time>18:10</time></li>
  <li data-night><b>New York</b><span>-6 h</span><time>4:10</time></li>
</ul>`,
  script: startOf("world-clocks", "worldClocks"),
  note: "The script writes the time, and how far a city is from the reader’s own time.",
  more: [
    {
      title: "Customize",
      text: "Set them on the widget, or on one city.",
      settings: [
        ["--ab-world-day", "The sky by day, a color or a gradient. Keep it light: the words on it are dark"],
        ["--ab-world-night", "The sky by night. Keep it dark: the words on it are light"],
      ],
    },
  ],
  body: (rows) => `<h3 class="widget-title">World clocks</h3>
<ul class="widget-rows">
  ${rows}
</ul>`,
});
