import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "2027-01-02",
  lead: "The text editor TinyMCE wears Abgin in every style, and React apps work as they should.",
  improved: [
    ["prose", "The lines an editor gives a table have the color of every other line."],
    ["composer", "A file you upload before sending shows a bar, then a check or what went wrong."],
    ["steps", "A step can hold a button, and it looks and works like a step with a link."],
    ["installation", "`data-abgin-wait` keeps Abgin off a part that React has not taken over yet."],
    ["menu menubar", "`abgin:check` comes before a check changes, and your app can say no."],
    ["data-table", "`data-chosen` is how many rows are chosen on all pages."],
    ["data-table", "A screen reader hears how many rows your server found."],
    ["combobox", "`data-answer` ends the waiting when an answer has the same options again."],
    ["move-windows", "With `data-move-keep` a closed window stays in the page, hidden."],
    ["badge", "An icon and its words have a gap, however the HTML is written."],
  ],
  fixed: [
    ["composer", "The send button follows when your app fills or empties the text by itself."],
    ["combobox", "The tails of letters such as g are whole in the chips."],
    ["combobox", "Tags follow when your own code changes the field and sends `change`."],
    ["list", "A wide photo with `avatar` stays round at the start of a row."],
    ["split", "With Tailwind a split that is a card keeps its panes side by side."],
    ["combobox", "An error from your server shows on the field people see."],
    ["data-table", "Choosing all rows presses each checkbox, so React hears it too."],
    ["sortable", "A button in an item works at the first press after a drag."],
    ["field", "Emptying the form keeps an error that your server sent."],
    ["input-group", "A price and a shown password stay right when React draws the field again."],
    ["sidebar sheet tabbar", "They stay folded, tall or small when React writes their classes again."],
    ["sidebar navbar", "On a phone the links close when one is pressed."],
    ["look-switch", "A switcher that appears later works too."],
    ["move-windows", "The dock and the buttons follow when the title changes."],
    ["window-bar", "An `icon` in the title is as large as any other picture there."],
    ["alert card tile", "In Neumorphism a soft one has its own color. A red one stood on blue."],
  ],
  // The file input shares a script with the composer and does the same. Widgets wait for React too, and Move has its lines above.
  quiet: "file-input widgets move",
};
