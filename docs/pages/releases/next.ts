import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "next",
  lead: "Small things that look right everywhere.",
  improved: [["steps", "A step can hold a button, and it looks and works like a step with a link."]],
  fixed: [
    ["combobox", "The tails of letters such as g are whole in the chips."],
    ["list", "A wide photo with `avatar` stays round at the start of a row."],
    ["split", "With Tailwind a split that is a card keeps its panes side by side."],
    ["window-bar", "An `icon` in the title is as large as any other picture there."],
    ["neumorphism alert tile", "Soft alerts, cards and tiles have their own color. A red one stood on blue."],
  ],
};
