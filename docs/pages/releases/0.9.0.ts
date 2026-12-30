import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "2026-12-30",
  lead: "AI assistants can ask Abgin, and components stay whole while a server updates the page.",
  improved: [
    ["use-with-ai", "`@abgin/mcp` lets an assistant find components, read their code and check its pages."],
    ["setup-livewire", "Every component works on after an update, also a calendar, a chart and a toolbar."],
    ["input-group", "Someone who types goes on typing after an update: the text and the caret stay."],
    ["combobox", "An open list of suggestions stays open after an update of the page."],
    ["voice", "A message plays on when an update of the page comes."],
    ["screen", "`screen-scroll` is for a part that scrolls by itself. The pull back works there too."],
    ["screen", "The event `abgin:screen-end` tells an app when a move has ended, and how."],
    ["icon-grid", "`icon-grid-wrap` gives long names a second line, in a window or a launcher too."],
  ],
  fixed: [
    ["renderer", "Pressed glass keeps its shadow and its edge. They went away for a moment."],
    ["split", "In a split inside a split, the outer line follows the hand all the way."],
    ["window-bar", "With Tailwind the window buttons always have their signs and colors."],
    ["list sidebar tree", "The line at the chosen row follows the corner of a very round row."],
    ["field", "An error on show stays after an update of the page."],
    ["masonry", "Items that are two columns wide stay so after an update of the page."],
    ["tabs", "A panel without a link or a button stays reachable with Tab after an update."],
  ],
};
