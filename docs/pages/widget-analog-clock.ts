import { startOf, widget, widgetPage } from "./kit/widget.ts";

const clock = (name: string, zone: string, dial = "", attributes = "") => ({
  name: "analog-clock",
  attributes: `data-time-zone="${zone}"${attributes}`,
  body: () => `<h3 class="widget-title">${name}</h3>
<div class="widget-dial${dial}" role="img" aria-label="Clock">
  <i class="widget-hand widget-hand-hour"></i>
  <i class="widget-hand widget-hand-minute"></i>
  <i class="widget-hand widget-hand-second"></i>
</div>`,
});
const faces = [
  ["dots", "Berlin", "Europe/Berlin"],
  ["numbers", "Tokyo", "Asia/Tokyo"],
  ["roman", "Rome", "Europe/Rome"],
  ["none", "New York", "America/New_York"],
] as const;

export const page = widgetPage({
  since: "0.10.0",
  title: "Analog clock widget",
  name: "analog-clock",
  lead: "A clock with hands, for the time here or in another city.",
  also: "time watch hands dial",
  attributes: 'data-time-zone="Asia/Tehran"',
  colors: ["oklch(60% 0.2 20)", "oklch(56% 0.17 250)", "oklch(55% 0.16 160)"],
  script: startOf("analog-clock", "analogClock"),
  samples: [
    {
      title: "Faces",
      code: faces
        .map(
          ([face, , zone]) =>
            `<article class="card widget widget-s widget-analog-clock" data-surface="bar" data-time-zone="${zone}" [[data-face="${face}"]]>…</article>`,
        )
        .join("\n"),
      live: faces.map(([face, name, zone]) => widget(clock(name, zone, "", ` data-face="${face}"`), {})).join("\n"),
    },
    {
      title: "A full dial",
      note: "It has the color of the words.",
      code: `<div class="widget-dial [[widget-dial-solid]]" role="img" aria-label="Clock">…</div>`,
      live: [
        widget(clock("Sydney", "Australia/Sydney", " widget-dial-solid"), {}),
        widget(clock("Cairo", "Africa/Cairo", " widget-dial-solid"), {
          tint: ` data-theme="tint" style="--ab-widget-color: oklch(62% 0.17 60)"`,
        }),
      ].join("\n"),
    },
  ],
  classes: [
    ["Extra", "widget-dial-solid"],
    ["Written by the script", "widget-dial-numbers"],
  ],
  more: [
    {
      title: "The time",
      points: [
        "Leave out the second hand, and the clock moves once a minute.",
        "The numbers, the time and the day follow the language of the page.",
        "From 18:00 to 6:00 there, the widget has data-night, for a dark color of your own.",
      ],
      settings: [
        ["data-time-zone", "The zone by its IANA name, such as Europe/Berlin. Without it, the reader’s own time"],
        ["data-face", "dots, numbers, roman or none. Without it, twelve bars"],
      ],
      code: `/* The time of your server. */
start({ ...analogClock, now: (date) => new Date(date.getTime() + serverOffset) });`,
    },
    {
      title: "Customize",
      settings: [
        ["--ab-clock-face", "The dial"],
        ["--ab-clock-mark", "The marks and the numbers"],
        ["--ab-clock-hand", "The hour and the minute hand"],
        ["--ab-clock-second", "The second hand and the cap in the middle"],
        ["--ab-clock-width", "How thick the hands are: 1 is normal, 1.5 is bold"],
        ["--ab-clock-time", "The time they show, in seconds of the day, when you don’t load the script"],
      ],
    },
  ],
  body: () => `<h3 class="widget-title">Tehran</h3>
<div class="widget-dial" role="img" aria-label="Clock">
  <i class="widget-hand widget-hand-hour"></i>
  <i class="widget-hand widget-hand-minute"></i>
  <i class="widget-hand widget-hand-second"></i>
</div>
<p class="widget-value widget-from-m"></p>
<p class="widget-note widget-from-m"></p>`,
});
