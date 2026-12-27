import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "2026-12-27",
  lead: "Ten new components, from a dock to a photo gallery, and a select in your style.",
  improved: [
    ["select input-group", "The list a select opens has the look of your style, in Chrome, Edge and Safari 27."],
    ["taste", "Turn the template off in one part, and that part keeps its own colors."],
    ["move-areas", "Tiles fill the columns of a grid, and you hear their new order after a drag."],
    ["move-windows", "The windows can use your own dock, with your icons and their colors."],
  ],
  fixed: [
    ["button spinner", "A busy button keeps its width: the spinner stands in the middle, in place of the label."],
    ["list widget-list", "Rows keep their layout beside Tailwind, which has a `list-item` of its own."],
    ["toast", "It stays in the corner of the window, whatever a page says about its sections."],
    ["range", "The soft shadow of its handle is whole, and the filled part starts round."],
    ["knob", "A round dial from the first moment: no slider shows while the page loads."],
    ["calendar", "It keeps its place while the page loads, so nothing moves when the month comes."],
    ["move-windows", "A list inside a window can be sorted by dragging again."],
  ],
  renamed: [["list-item", "list-row"]],
  quiet: "combobox move",
};
