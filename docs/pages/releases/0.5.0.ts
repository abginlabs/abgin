import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "2026-12-25",
  lead: "Charts, widgets, and things people can move around a page.",
  improved: [
    ["card modal sheet list", "What stands inside keeps clear of round corners."],
    ["menu combobox command", "A little less round, so the rows fit the corners."],
    ["checkbox radio toggle", "Easier to see when they are empty, in Neumorphism, Clay, Skeuo and Jelly."],
  ],
  fixed: [
    ["data-table", "Large pages change much faster in Chrome, also pages without a table."],
    ["checkbox radio toggle", "They keep their depth when a page loads only one style."],
    ["styles", "A card or a list with its own theme takes all of that theme’s colors."],
    ["list", "`list-plain` has no panel in Clay, Jelly and Skeuo."],
    ["knob range meter", "Skeuo shows all of their marks in Firefox."],
    ["code-entry", "The line under each box shows in Firefox too."],
    ["steps", "Long names break between words."],
  ],
  quiet: "accordion button calendar context-menu drawer dropdown picker popover stat table tree",
};
