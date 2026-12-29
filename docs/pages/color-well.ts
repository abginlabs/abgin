import { classesOf, colors, each, label, type Page, sizeNames, sizes } from "./kit/page.ts";

export const page: Page = {
  since: "0.8.0",
  title: "Color well",
  lead: "A round button that shows a color and opens the color window of the device.",
  tile: {
    also: "color picker swatch",
    html: `<input class="color-well color-well-xl" type="color" value="#0a84ff" />`,
  },
  sheets: ["color-well"],
  samples: [
    {
      title: "Basic",
      code: `<input class="[[color-well]]" type="color" value="#0a84ff" aria-label="Highlight color" />`,
    },
    {
      title: "Colors",
      note: "On a radio button it is a swatch, and a class gives it its color.",
      code: `<fieldset class="[[color-well-group]]" aria-label="Label">
${each(
  colors,
  (color) =>
    `  <input class="color-well [[color-well-${color}]]" type="radio" name="label" value="${color}" aria-label="${label(color)}"${color === "primary" ? " checked" : ""} />`,
)}
</fieldset>`,
    },
    {
      title: "Sizes",
      code: each(
        sizes,
        (size) =>
          `<input class="color-well [[color-well-${size}]]" type="color" value="#0a84ff" aria-label="${sizeNames[size]}" />`,
      ),
    },
    {
      title: "Swatches to choose from",
      formerly: ["well-or-swatches"],
      note: "The colors of your app, and a well at the end for any other color.",
      code: `<fieldset class="color-well-group" id="tag">
  <legend>Tag color</legend>
  <input class="color-well" type="radio" name="tag" value="sky" aria-label="Sky" checked style="[[--ab-color-well-color]]: oklch(70% 0.14 235)" />
  <input class="color-well" type="radio" name="tag" value="mint" aria-label="Mint" style="[[--ab-color-well-color]]: oklch(80% 0.13 165)" />
  <input class="color-well" type="radio" name="tag" value="saffron" aria-label="Saffron" style="[[--ab-color-well-color]]: oklch(80% 0.16 75)" />
  <input class="color-well" type="radio" name="tag" value="rose" aria-label="Rose" style="[[--ab-color-well-color]]: oklch(65% 0.21 12)" />
  <input class="color-well" type="color" value="#bf5af2" aria-label="Another color" />
</fieldset>

<script type="module">
  // Another color takes the ring away from the swatches.
  tag.querySelector("[type=color]").oninput = () => {
    for (const swatch of tag.querySelectorAll("[type=radio]")) swatch.checked = false;
  };
</script>`,
    },
    {
      title: "Pictures and textures",
      note: "A picture lies over the color: a fabric, a wood, or a photo. The name of the chosen one stands in the title.",
      code: `<fieldset class="color-well-group" id="fabric">
  <legend>Fabric: <output>Linen</output></legend>
  <input class="color-well color-well-xl" type="radio" name="fabric" value="Linen" aria-label="Linen" checked style="--ab-color-well-color: oklch(84% 0.04 85); [[--ab-color-well-image]]: repeating-linear-gradient(0deg, oklch(100% 0 0 / 0.35) 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, oklch(40% 0.03 80 / 0.25) 0 1px, transparent 1px 3px)" />
  <input class="color-well color-well-xl" type="radio" name="fabric" value="Denim" aria-label="Denim" style="--ab-color-well-color: oklch(45% 0.08 255); [[--ab-color-well-image]]: repeating-linear-gradient(45deg, oklch(100% 0 0 / 0.25) 0 1px, transparent 1px 3px)" />
  <input class="color-well color-well-xl" type="radio" name="fabric" value="Stripes" aria-label="Stripes" style="--ab-color-well-color: oklch(96% 0.01 90); [[--ab-color-well-image]]: repeating-linear-gradient(90deg, oklch(55% 0.16 25) 0 4px, transparent 4px 9px)" />
  <input class="color-well color-well-xl" type="radio" name="fabric" value="Tulips" aria-label="Tulips" style="--ab-color-well-color: oklch(65% 0.18 20); [[--ab-color-well-image]]: url(/tulips.jpg)" />
</fieldset>

<script type="module">
  fabric.onchange = ({ target }) => (fabric.querySelector("output").value = target.value);
</script>`,
    },
    {
      title: "Several at once",
      note: "Checkboxes work too, for the colors of a filter.",
      code: `<fieldset class="color-well-group" aria-label="Colors to show">
  <input class="color-well" [[type="checkbox"]] value="rose" aria-label="Rose" checked style="--ab-color-well-color: oklch(65% 0.21 12)" />
  <input class="color-well" [[type="checkbox"]] value="saffron" aria-label="Saffron" checked style="--ab-color-well-color: oklch(80% 0.16 75)" />
  <input class="color-well" [[type="checkbox"]] value="mint" aria-label="Mint" style="--ab-color-well-color: oklch(80% 0.13 165)" />
</fieldset>`,
    },
  ],
  classes: [
    ["Together", "color-well-group"],
    ["Color", classesOf("color-well", colors)],
    ["Size", classesOf("color-well", sizes)],
  ],
  rows: [
    {
      title: "Customize",
      settings: [
        ["--ab-color-well-color", "The color of a swatch"],
        ["--ab-color-well-image", "A picture or a texture over the color"],
        ["--ab-color-well-blend", "How the picture mixes with the color"],
        ["--ab-color-well-size", "The size, with its ring"],
        ["--ab-color-well-ring", "How wide the ring is"],
        ["--ab-color-well-gap", "The space between the ring and the color"],
        ["--ab-color-well-spectrum", "The rainbow around a well"],
        ["--ab-color-well-target", "The area that reacts to a finger"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Name each swatch after its color, and the group with a legend.",
        "The chosen one has a ring, so nobody has to see its color to find it.",
        "The arrow keys move between the swatches.",
      ],
    },
    {
      title: "Right-to-left",
      text: "A row of swatches starts on the right. There is nothing to set.",
    },
  ],
};
