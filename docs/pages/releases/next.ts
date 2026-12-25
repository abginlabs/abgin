import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "next",
  lead: "Many small mistakes are gone: colors you couldn't see, and words that broke in two.",
  fixed: [
    ["renderer", "Glass is ready before you scroll to it, and stays on its buttons."],
    ["renderer", "After the page loads, bent glass fades in instead of jumping in."],
    ["icon display-text", "Neutral and warning are dark enough to see on a light page."],
    ["divider card", "The neutral line shows on a light page."],
    ["timeline steps", "What comes later has a dot you can see in every style."],
    ["page-control toast", "Colors stay colorful in dark Clay, Jelly and Skeuo."],
    ["list", "Colored icons are easy to read in Skeuo, and the check in dark Jelly."],
    ["stat menu", "Without a panel they are really plain in Clay, Jelly and Skeuo."],
    ["tile", "The outline look has its line in Neumorphism."],
    ["join", "A button beside a field keeps its words on one line."],
    ["field", "Short words stay beside their checkbox, radio or toggle in a row."],
    ["chip", "A row of filters starts where the text around it does."],
    ["code-entry", "Codes of seven and eight characters fit on a phone."],
    ["dropdown", "A form in the panel keeps clear of its edge."],
    ["kbd", "A shortcut in a menu stands at the end of its row."],
    ["command", "The magnifier stands in the middle of its field in Clay and Jelly."],
    ["card", "A card that is a link has no line under its words."],
    ["data-table", "On a phone there is no empty line on top when nothing can be sorted."],
    ["color-field", "Shows a color as you wrote it, not in capitals."],
    ["button", "`data-shape` works on buttons in Clay, Jelly and Skeuo."],
  ],
  quiet: "tooltip tabs",
};
