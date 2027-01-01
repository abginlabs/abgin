import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "next",
  lead: "Files in a chat say how far they are, and eight small things look and work right.",
  improved: [
    ["composer", "A file you upload before sending shows a bar, then a check or what went wrong."],
    ["steps", "A step can hold a button, and it looks and works like a step with a link."],
  ],
  fixed: [
    ["composer", "The send button follows when your app fills or empties the text by itself."],
    ["combobox", "The tails of letters such as g are whole in the chips."],
    ["combobox", "Tags follow when your own code changes the field and sends `change`."],
    ["list", "A wide photo with `avatar` stays round at the start of a row."],
    ["split", "With Tailwind a split that is a card keeps its panes side by side."],
    ["window-bar", "An `icon` in the title is as large as any other picture there."],
    ["neumorphism alert tile", "Soft alerts, cards and tiles have their own color. A red one stood on blue."],
  ],
  // Its script shares a part with the composer now, and does the same.
  quiet: "file-input",
};
