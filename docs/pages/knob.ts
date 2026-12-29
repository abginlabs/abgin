import { classesOf, colors, each, label, type Page, sizeNames, sizes } from "./kit/page.ts";

export const page: Page = {
  since: "0.8.0",
  title: "Knob",
  lead: "A dial to turn, as on a mixing desk.",
  tile: {
    also: "dial rotary",
    html: `<div class="knob knob-lg" style="--ab-knob-value: 0.65"><input class="knob-input" type="range" value="65" /></div>`,
  },
  sheets: ["knob"],
  samples: [
    {
      title: "Basic",
      note: "Drag up or down, with Shift five times finer. `--ab-knob-value`, from 0 to 1, shows the value before the script has loaded.",
      code: `<div class="[[knob]]" [[style="--ab-knob-value: 0.4"]]>
  <input class="[[knob-input]]" type="range" value="40" aria-label="Gain" />
</div>`,
    },
    {
      title: "Colors",
      code: each(
        colors,
        (color) => `<div class="knob [[knob-${color}]]" style="--ab-knob-value: 0.6">
  <input class="knob-input" type="range" value="60" aria-label="${label(color)}" />
</div>`,
      ),
    },
    {
      title: "Sizes",
      code: each(
        sizes,
        (size) => `<div class="knob [[knob-${size}]]" style="--ab-knob-value: 0.6">
  <input class="knob-input" type="range" value="60" aria-label="${sizeNames[size]}" />
</div>`,
      ),
    },
    {
      title: "With a name and a value",
      code: `<div class="knob" style="--ab-knob-value: 0.4">
  <input class="knob-input" type="range" value="40" aria-label="Bass" />
  <span class="[[knob-value]]" aria-hidden="true">40</span>
  <span class="[[knob-label]]" aria-hidden="true">Bass</span>
</div>
<div class="knob" style="--ab-knob-value: 0.75">
  <input class="knob-input" type="range" value="75" aria-label="Treble" />
  <span class="[[knob-value]]" aria-hidden="true">75</span>
  <span class="[[knob-label]]" aria-hidden="true">Treble</span>
</div>`,
    },
    {
      title: "From the middle",
      note: "The zero is at the top, for balance, tone or a filter.",
      code: `<div class="knob [[knob-center]]" style="--ab-knob-value: 0.7">
  <input class="knob-input" type="range" min="-10" max="10" value="4" aria-label="Balance" />
</div>
<div class="knob [[knob-center]]" style="--ab-knob-value: 0.2">
  <input class="knob-input" type="range" min="-10" max="10" value="-6" aria-label="Tone" />
</div>`,
    },
    {
      title: "The number inside",
      note: "For a large knob. `knob-min` and `knob-max` stand at the two ends of the arc.",
      code: `<div class="knob [[knob-inside]]" style="--ab-knob-size: 11rem; --ab-knob-value: 0.3636">
  <input class="knob-input" type="range" min="5" max="60" step="5" value="25" aria-label="Time" aria-valuetext="25 minutes" />
  <span class="knob-value" aria-hidden="true">25</span>
  <span class="[[knob-unit]]" aria-hidden="true">minutes</span>
  <span class="[[knob-min]]" aria-hidden="true">5</span>
  <span class="[[knob-max]]" aria-hidden="true">60</span>
</div>`,
    },
    {
      title: "A menu",
      note: "Two to five links around a knob. Press a name, or turn the knob and let go.",
      code: `<nav class="knob [[knob-menu]] knob-lg" aria-label="Main">
  <a class="[[knob-stop]]" href="#plan">Plan</a>
  <a class="[[knob-stop]]" href="#today" [[aria-current="page"]]>Today</a>
  <a class="[[knob-stop]]" href="#body">Body</a>
  <input class="knob-input" type="range" min="0" max="1" step="any" value="0.5" [[inert]] />
</nav>`,
    },
    {
      title: "Smallest and largest number",
      note: "`--ab-knob-value` is the part of the way from min to max: 5.5 of 12 here.",
      code: `<div class="knob" style="--ab-knob-value: 0.458">
  <input class="knob-input" type="range" [[min="16" max="28" step="0.5"]] value="21.5" aria-label="Heating" />
  <span class="knob-value" aria-hidden="true">21.5</span>
  <span class="knob-label" aria-hidden="true">Heating</span>
</div>`,
    },
  ],
  classes: [
    ["Color", classesOf("knob", colors)],
    ["Size", classesOf("knob", sizes)],
    ["Arc", "knob-center"],
    ["Number inside", "knob-inside"],
    ["Menu", "knob-menu knob-stop"],
    ["Parts", "knob-value knob-label knob-unit knob-min knob-max"],
  ],
  rows: [
    {
      title: "Customize",
      settings: [
        ["--ab-knob-value", "Where it points before the script has loaded, 0 to 1"],
        ["--ab-knob-zero", "Where the arc starts, 0 to 1"],
        ["--ab-knob-color", "The arc and the needle"],
        ["--ab-knob-size", "The size of the dial"],
        ["--ab-knob-arc", "How wide the arc is"],
        ["--ab-knob-gap", "The space between the arc and the cap"],
        ["--ab-knob-track", "The part of the arc above the value"],
        ["--ab-knob-cap", "The cap people turn"],
        ["--ab-knob-needle", "The color of the needle"],
        ["--ab-knob-room", "The room at each side of a menu for its names"],
        ["--ab-knob-needle-width", "How wide the needle is"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Name the input. Keep aria-hidden on the name and the value under it, so nothing is read twice.",
        "The arrow keys, Page Up, Page Down, Home and End turn it.",
        "For a value with a unit, set aria-valuetext on the input, such as “40 percent”.",
        "In a menu the links do the work, so keep its input inert.",
        "The wheel of a mouse turns it only while it has the focus.",
      ],
    },
    {
      title: "Right-to-left",
      text: "Clockwise is always more, as on any real knob.",
    },
  ],
};
