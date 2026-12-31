import { startOf, widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.10.0",
  title: "Digital clock widget",
  name: "digital-clock",
  lead: "The time in big type, here or in another city.",
  also: "time hours minutes city",
  attributes: 'data-time-zone="Asia/Tehran"',
  colors: ["oklch(30% 0.08 270)", "oklch(58% 0.18 35)", "oklch(52% 0.17 300)"],
  still: `<h3 class="widget-title">Tehran</h3>
<time class="widget-value"><b>10</b><i>:</i><b>10</b></time>
<p class="widget-note">Fri, 25 Dec</p>`,
  script: startOf("digital-clock", "digitalClock"),
  more: [
    {
      title: "The time",
      points: [
        'The numbers, the date and 12 or 24 hours follow the language of the page. lang="en-u-hc-h23" counts to 23.',
        "From 18:00 to 6:00 there, the widget has data-night, for a dark color of your own.",
      ],
      settings: [
        ["data-time-zone", "The zone by its IANA name, such as Europe/Berlin. Without it, the reader’s own time"],
        ["--ab-clock-minute", "The color of the minutes"],
      ],
    },
  ],
  body: () => `<h3 class="widget-title">Tehran</h3>
<time class="widget-value"></time>
<p class="widget-note"></p>`,
});
