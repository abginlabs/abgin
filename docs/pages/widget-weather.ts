import { widgetPage } from "./kit/widget.ts";

const hours = [
  ["14", "sun", "Sunny", 23],
  ["16", "sun", "Sunny", 24],
  ["18", "cloud", "Cloudy", 21],
  ["20", "moon", "Clear", 17],
]
  .map(
    ([time, icon, sky, degrees]) =>
      `<li><time>${time}</time>{{${icon}}}<span class="visually-hidden">${sky}</span><b>${degrees}°</b></li>`,
  )
  .join("\n  ");

/** The coldest and the warmest of these days are the ends of the scale. */
const place = (degrees: number) => ((degrees - 9) / 18).toFixed(2).replace(/\.?0+$/, "");
const day = (name: string, icon: string, sky: string, low: number, high: number) => `<li>
  <b>${name}</b>{{${icon}}}<span class="visually-hidden">${sky}</span><span>${String(low)}°</span>
  <i style="--ab-weather-low: ${place(low)}; --ab-weather-high: ${place(high)}"></i>
  <b>${String(high)}°</b>
</li>`;
const days = [
  day("Fri", "sun", "Sunny", 13, 25),
  day("Sat", "cloud", "Cloudy", 14, 22),
  day("Sun", "rain", "Rain", 11, 17),
  day("Mon", "rain", "Rain", 9, 15),
  day("Tue", "sun", "Sunny", 12, 27),
]
  .join("\n")
  .replaceAll("\n", "\n  ");

const skies = [
  ["clear", "sun", "Tehran", "21°", "Sunny"],
  ["clouds", "cloud", "Berlin", "12°", "Cloudy"],
  ["rain", "rain", "London", "9°", "Light rain"],
  ["snow", "snow", "Oslo", "-3°", "Snow all day"],
  ["storm", "rain", "Lagos", "26°", "Storm until 18:00"],
  ["night", "moon", "Sydney", "19°", "Clear night"],
] as const;

export const page = widgetPage({
  since: "0.5.0",
  title: "Weather widget",
  name: "weather",
  lead: "The weather now, in the next hours, and on the next days.",
  also: "forecast temperature sky sun rain",
  attributes: 'data-theme="tint" data-sky="clear"',
  size: "l",
  samples: [
    {
      title: "The sky",
      note: "It colors the widget. widget-sweep or widget-glow gives it more than one color.",
      code: skies
        .map(
          ([sky], index) =>
            `<article class="card widget widget-s${index % 2 ? " widget-sweep" : ""} widget-weather" data-surface="bar" data-theme="tint" [[data-sky="${sky}"]]>…</article>`,
        )
        .join("\n"),
      live: skies
        .map(
          (
            [sky, icon, city, now, words],
            index,
          ) => `<article class="card widget widget-s${index % 2 ? " widget-sweep" : ""} widget-weather" data-surface="bar" data-theme="tint" data-sky="${sky}">
  <div class="widget-body">
    <h3 class="widget-title">${city}</h3>
    <span class="widget-sky" aria-hidden="true">{{${icon}}}</span>
    <p class="widget-value">${now}</p>
    <p class="widget-note">${words}</p>
  </div>
</article>`,
        )
        .join("\n"),
    },
  ],
  more: [
    {
      title: "The bars of the days",
      text: "Each bar goes from the low to the high of its day, and all of them share one scale: the coldest and the warmest of the week.",
      settings: [
        ["--ab-weather-low", "Where a bar begins, from 0 to 1"],
        ["--ab-weather-high", "Where it ends"],
      ],
      code: `bar.style.setProperty("--ab-weather-low", (low - coldest) / (warmest - coldest));
bar.style.setProperty("--ab-weather-high", (high - coldest) / (warmest - coldest));`,
    },
  ],
  body: () => `<h3 class="widget-title">Tehran</h3>
<span class="widget-sky" aria-hidden="true">{{sun}}</span>
<p class="widget-value">21°</p>
<p class="widget-note">Sunny, 13° to 24°</p>
<ul class="widget-detail widget-hours">
  ${hours}
</ul>
<ul class="widget-rows widget-days">
  ${days}
</ul>`,
});
