import { classesOf, colors, each, label, type Page, sizeNames, sizes } from "./kit/page.ts";

export const page: Page = {
  since: "0.8.0",
  title: "Range",
  lead: "A handle to drag along a track, for a rough amount.",
  tile: {
    also: "slider",
  },
  samples: [
    {
      title: "Basic",
      columns: true,
      code: `<input class="[[range]]" type="range" value="60" aria-label="Volume" />`,
    },
    {
      title: "Colors",
      columns: true,
      code: each(
        colors,
        (color) => `<input class="range [[range-${color}]]" type="range" value="60" aria-label="${label(color)}" />`,
      ),
    },
    {
      title: "Sizes",
      columns: true,
      code: each(
        sizes,
        (size) => `<input class="range [[range-${size}]]" type="range" value="60" aria-label="${sizeNames[size]}" />`,
      ),
    },
    {
      title: "From and to",
      note: "The script fills the part between the handles and writes the values over them.",
      columns: true,
      code: `<div class="[[range-pair]]" role="group" aria-label="Price" [[data-label="{value} €"]]>
  <input class="range" type="range" min="0" max="500" step="10" value="80" aria-label="Lowest price" />
  <input class="range" type="range" min="0" max="500" step="10" value="320" aria-label="Highest price" />
</div>`,
    },
    {
      title: "With its value",
      columns: true,
      code: `<div class="field">
  <label class="field-label" for="light">Light: <output for="light" id="shown">60</output> %</label>
  <input class="range" id="light" type="range" value="60" />
</div>

<script type="module">
  light.oninput = () => (shown.value = light.value);
</script>`,
    },
    {
      title: "From the middle",
      note: "For a value with its zero in the middle, such as balance or tone. `--ab-range-zero` puts the zero elsewhere.",
      columns: true,
      code: `<input class="range [[range-center]]" type="range" min="-12" max="12" value="5" aria-label="Treble" />
<input class="range [[range-center]]" type="range" min="-12" max="12" value="-7" aria-label="Bass" />
<input class="range [[range-center]]" type="range" min="-10" max="40" value="24" aria-label="Temperature" style="[[--ab-range-zero: 0.2]]" />`,
    },
    {
      title: "Only a place",
      note: "Nothing is filled, for a way from one thing to another.",
      columns: true,
      code: `<input class="range [[range-plain]]" type="range" value="40" aria-label="From the first record to the second" />`,
    },
    {
      title: "A lens",
      note: "The track is a picture, and the handle magnifies what lies under it. `--ab-range-count` says how many fields the picture has.",
      columns: true,
      code: `<input class="range [[range-lens]]" type="range" min="0" max="360" value="150" aria-label="Hue" />
<input class="range [[range-lens]]" type="range" min="1" max="8" value="3" aria-label="Lipstick" style="[[--ab-range-count: 8]]; [[--ab-range-picture]]: linear-gradient(90deg, oklch(86% 0.06 30) 12.5%, oklch(78% 0.1 25) 0 25%, oklch(70% 0.15 28) 0 37.5%, oklch(64% 0.19 25) 0 50%, oklch(56% 0.2 22) 0 62.5%, oklch(48% 0.17 18) 0 75%, oklch(40% 0.13 14) 0 87.5%, oklch(32% 0.09 10) 0); --ab-range-track: oklch(86% 0.06 30)" />
<input class="range [[range-lens]]" type="range" value="60" aria-label="Part of the photo" style="[[--ab-range-ratio]]: 1; [[--ab-range-picture]]: url(/tulips.jpg)" />`,
    },
    {
      title: "Vertical",
      note: "`--ab-range-length` says how long it is.",
      code: `<input class="range [[range-vertical]]" type="range" value="70" aria-label="Bass" />
<input class="range [[range-vertical]]" type="range" value="45" aria-label="Middle" />
<input class="range [[range-vertical]]" type="range" value="60" aria-label="Treble" />
<input class="range [[range-vertical range-center]]" type="range" min="-8" max="8" value="3" aria-label="Tempo" style="[[--ab-range-length: 14rem]]" />`,
    },
  ],
  classes: [
    ["Color", classesOf("range", colors)],
    ["Size", classesOf("range", sizes)],
    ["Direction", "range-vertical"],
    ["Filled part", "range-center range-plain"],
    ["Lens", "range-lens"],
    ["From and to", "range-pair range-bubble"],
  ],
  rows: [
    {
      title: "Customize",
      settings: [
        ["--ab-range-color", "The filled part and the ring of the handle"],
        ["--ab-range-track", "The empty part"],
        ["--ab-range-track-size", "How thick the track is"],
        ["--ab-range-size", "The size of the handle"],
        ["--ab-range-thumb", "The fill of the handle"],
        ["--ab-range-band", "The part between two handles"],
        ["--ab-range-length", "How long a vertical range is"],
        ["--ab-range-zero", "Where range-center fills from, 0 at the start and 1 at the end"],
        ["--ab-range-picture", "The picture that range-lens has for a track"],
        ["--ab-range-count", "How many fields that picture has"],
        ["--ab-range-ratio", "The width of a photo by its height, so it keeps its shape"],
        ["--ab-range-zoom", "How much the lens magnifies"],
        ["--ab-range-lens-size", "The size of the lens"],
        ["--ab-range-target", "The height that reacts to a finger"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "The arrow keys, Page Up, Page Down, Home and End change the value.",
        "Show the number too when the exact value matters.",
        "Name both handles of a pair, such as “Lowest price” and “Highest price”.",
        "Use a stepper for a small number that has to be exact.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The value grows from right to left. A vertical one always grows upward. Draw the picture of a lens from right to left too.",
    },
  ],
};
