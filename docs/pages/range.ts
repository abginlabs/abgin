import { classesOf, colors, each, label, type Page, sizeNames, sizes } from "./kit/page.ts";

export const page: Page = {
  since: "next",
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
      text: "The value grows from right to left. A vertical one always grows upward.",
    },
  ],
};
