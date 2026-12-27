import { classesOf, colors, each, label, type Page, sizeNames, sizes } from "./kit/page.ts";

export const page: Page = {
  since: "0.7.0",
  title: "Select",
  lead: "One choice from a list that opens, in the look of your style.",
  tile: {
    also: "dropdown options",
    html: `<select class="select"><option>Shiraz</option></select>`,
  },
  kinds: true,
  samples: [
    {
      title: "Basic",
      columns: true,
      code: `<select class="[[select]]" aria-label="City">
  <option>Isfahan</option>
  <option>Shiraz</option>
  <option>Tabriz</option>
</select>`,
    },
    {
      title: "Colors",
      columns: true,
      code: each(
        colors,
        (color) => `<select class="select [[select-${color}]]" aria-label="${label(color)}">
  <option>${label(color)}</option>
</select>`,
      ),
    },
    {
      title: "Sizes",
      columns: true,
      code: each(
        sizes,
        (size) => `<select class="select [[select-${size}]]" aria-label="${sizeNames[size]}">
  <option>${sizeNames[size]}</option>
</select>`,
      ),
    },
    {
      title: "In groups",
      columns: true,
      code: `<div class="field">
  <label class="field-label" for="place">Where to?</label>
  <select class="select" id="place">
    <option value="">Choose a place</option>
    [[<optgroup label="By the sea">]]
      <option>Hormuz</option>
      <option>Ramsar</option>
    </optgroup>
    [[<optgroup label="In the mountains">]]
      <option>Masuleh</option>
      <option>Palangan</option>
    </optgroup>
  </select>
</div>`,
    },
    {
      title: "In a sentence",
      note: "Only the list gets a look. If you draw an arrow of your own, hide the browser's: select::picker-icon { display: none }",
      code: `<p>I am making <select class="[[select-list]]" aria-label="What are you making?">
  <option>a music player</option>
  <option>a bank</option>
  <option>a calm journal</option>
</select></p>`,
    },
    {
      title: "Disabled",
      columns: true,
      code: `<div class="field">
  <label class="field-label" for="region">Region</label>
  <select class="select" id="region" [[disabled]]>
    <option>Choose a country first</option>
  </select>
</div>`,
    },
  ],
  classes: [
    ["The list alone", "select-list"],
    ["Color", classesOf("select", colors)],
    ["Size", classesOf("select", sizes)],
  ],
  rows: [
    {
      title: "Customize",
      text: "It takes the looks of a field, such as field-outline.",
      settings: [
        ["--ab-select-color", "A color for the line"],
        ["--ab-select-bg", "The fill"],
        ["--ab-select-fg", "The text"],
        ["--ab-select-border", "The line around it"],
        ["--ab-select-height", "How tall it is"],
        ["--ab-select-padding", "The space at each end"],
        ["--ab-select-font-size", "The size of the text"],
        ["--ab-select-radius", "The corners"],
        ["--ab-select-shadow", "Its depth"],
        ["--ab-select-list-size", "How wide the list gets at most"],
        ["--ab-select-list-max", "How tall the list gets before it scrolls"],
        ["--ab-select-list-radius", "The corners of the list"],
        ["--ab-select-inset", "The room around its rows"],
      ],
    },
    {
      title: "Browsers",
      points: [
        "Chrome and Edge from 135 and Safari 27 show the list in your style.",
        "Firefox and older browsers show their own list, in the colors of your theme.",
        "Phones and tablets keep the list of the device, because it is made for a finger.",
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Give it a label people can see.",
        "It is the browser's own select, so forms, typing to search and screen readers work without a script.",
        "For a long list people want to search, use a combobox around the same select.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The arrow moves to the left and the text starts on the right.",
    },
  ],
};
