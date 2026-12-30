import { classesOf, colors, each, label, type Page, sizeNames, sizes } from "./kit/page.ts";

const days = [
  ["Today", 11, 18, 15],
  ["Friday", 14, 24],
  ["Saturday", 17, 29],
] as const;

const storage = (id: string, value: string, text: string) => `<div class="stack stack-sm">
  <label for="${id}">${text}</label>
  <meter class="meter" id="${id}" value="${value}" max="10" [[low="6" high="9" optimum="2"]]></meter>
</div>`;

export const page: Page = {
  since: "0.8.1",
  title: "Meter",
  lead: "Shows how much of something there is, such as the space left on a phone.",
  tile: {
    also: "gauge level ring",
    html: `<meter class="meter meter-circle meter-xl" value="0.72"></meter>`,
  },
  sheets: ["meter", "stack", "type"],
  samples: [
    {
      title: "Basic",
      columns: true,
      code: `<div class="stack stack-sm">
  <label for="battery">Battery, 72%</label>
  <meter class="[[meter]]" id="battery" value="72" max="100"></meter>
</div>`,
    },
    {
      title: "Colors",
      columns: true,
      code: each(
        colors,
        (color) => `<meter class="meter [[meter-${color}]]" value="0.7" aria-label="${label(color)}"></meter>`,
      ),
    },
    {
      title: "Sizes",
      columns: true,
      code: each(
        sizes,
        (size) => `<meter class="meter [[meter-${size}]]" value="0.7" aria-label="${sizeNames[size]}"></meter>`,
      ),
    },
    {
      title: "Good, fair and poor",
      note: "Say where low and high begin, and what is best. The browser picks the color. Stripes say it without color.",
      columns: true,
      code: [
        storage("photos", "4", "4 GB of 10 GB used"),
        storage("videos", "7.8", "7.8 GB of 10 GB used"),
        storage("backup", "9.5", "9.5 GB of 10 GB used"),
      ].join("\n"),
    },
    {
      title: "Upright",
      note: "It fills from the bottom, as the level of a sound. `--ab-meter-length` says how tall it is.",
      code: `<meter class="meter [[meter-vertical]]" value="0.4" low="0.7" high="0.9" optimum="0.2" aria-label="Voice"></meter>
<meter class="meter [[meter-vertical]]" value="0.8" low="0.7" high="0.9" optimum="0.2" aria-label="Guitar"></meter>
<meter class="meter [[meter-vertical]]" value="0.95" low="0.7" high="0.9" optimum="0.2" aria-label="Drums"></meter>`,
    },
    {
      title: "From one value to another",
      note: "Such as the coldest and the warmest of a day. The box around them says where the scale begins and ends, so the bars compare.",
      code: `<div class="stack stack-sm" [[style="--ab-meter-min: 10; --ab-meter-max: 30"]]>
${days
  .map(
    ([day, low, high, now]) => `  <div>
    ${day}, ${String(low)} to ${String(high)} degrees
    <span class="meter [[meter-span]]" [[style="--ab-meter-low: ${String(low)}; --ab-meter-high: ${String(high)}${now ? `; --ab-meter-mark: ${String(now)}` : ""}"]]></span>
  </div>`,
  )
  .join("\n")}
</div>`,
    },
    {
      title: "With the colors of the scale",
      note: "A picture lies over the whole scale, and each bar shows its own part of it.",
      code: `<div
  class="stack stack-sm"
  style="--ab-meter-max: 40; [[--ab-meter-picture: linear-gradient(90deg, oklch(75% 0.13 235), oklch(87% 0.17 95), oklch(68% 0.19 35))]]"
>
  <span class="meter meter-span" style="--ab-meter-low: 4; --ab-meter-high: 17" role="img" aria-label="March, 4 to 17 degrees"></span>
  <span class="meter meter-span" style="--ab-meter-low: 13; --ab-meter-high: 28" role="img" aria-label="May, 13 to 28 degrees"></span>
  <span class="meter meter-span" style="--ab-meter-low: 21; --ab-meter-high: 38" role="img" aria-label="July, 21 to 38 degrees"></span>
</div>`,
    },
    {
      title: "As a ring",
      note: "With a progress element that has no value, a part of the ring goes round.",
      code: `<meter class="meter [[meter-circle]]" value="0.72" aria-label="Steps, 72%"></meter>
<meter class="meter [[meter-circle]] meter-success" value="0.4" aria-label="Training, 40%"></meter>
<meter class="meter [[meter-circle]] meter-warning meter-xl" value="0.9" aria-label="Storage, 90%"></meter>
<progress class="meter [[meter-circle]]" aria-label="Loading"></progress>`,
    },
    {
      title: "In the middle of a ring",
      note: "A number, a picture or a button. A picture is cut round.",
      code: `<div class="[[meter-ring]]">
  <meter class="meter meter-circle meter-xl" value="0.7" aria-label="Water, 70%"></meter>
  <div class="[[meter-inside]]" aria-hidden="true">70%</div>
</div>
<div class="[[meter-ring]]">
  <meter class="meter meter-circle meter-success" style="--ab-meter-ring: 8rem" value="0.45" aria-label="Sleep, 45%"></meter>
  <div class="[[meter-inside]]" aria-hidden="true"><b class="type-title-2">3:36</b> of 8 hours</div>
</div>`,
    },
  ],
  classes: [
    ["Color", classesOf("meter", colors)],
    ["Shape", "meter-circle meter-vertical meter-span"],
    ["Size", classesOf("meter", sizes)],
    ["Around a ring", "meter-ring meter-inside"],
  ],
  rows: [
    {
      title: "Meter or progress?",
      text: "A meter shows how full something is. A progress bar shows how far a task has come.",
    },
    {
      title: "The ring in Firefox and Safari",
      text: "They don’t tell the stylesheet the value yet. This script passes it on. Without it the ring stays empty there.",
      code: `import { meter } from "@abgin/ui/meter";

for (const ring of document.querySelectorAll(".meter-circle")) meter.mount(ring);`,
    },
    {
      title: "Customize",
      settings: [
        ["--ab-meter-color", "A good value, and the ring"],
        ["--ab-meter-fair", "A fair value"],
        ["--ab-meter-poor", "A poor value"],
        ["--ab-meter-track", "The empty part"],
        ["--ab-meter-size", "How thick the bar is"],
        ["--ab-meter-length", "How tall an upright one is"],
        ["--ab-meter-radius", "The corners of the bar"],
        ["--ab-meter-ring", "How big the ring is"],
        ["--ab-meter-thickness", "How thick the band of the ring is"],
        ["--ab-meter-value", "How full the ring is, from 0 to 1"],
        ["--ab-meter-low", "Where a meter-span begins"],
        ["--ab-meter-high", "Where it ends"],
        ["--ab-meter-min", "Where its scale begins, 0 if you don’t say"],
        ["--ab-meter-max", "Where its scale ends, 100 if you don’t say"],
        ["--ab-meter-mark", "One more value on it, as a dot"],
        ["--ab-meter-picture", "A gradient or a picture over the whole scale"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Give it a label, and write the value with its unit next to it.",
        'A meter-span says nothing by itself. Write both values beside it, or give it role="img" and a name.',
        "A ring keeps its color. When it runs full, change its color class and say it in words too.",
      ],
    },
    {
      title: "Right-to-left",
      text: "A bar fills from the right. A ring goes clockwise everywhere.",
    },
  ],
};
