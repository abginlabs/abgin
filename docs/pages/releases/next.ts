import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "next",
  lead: "Small repairs, found while building eight whole apps with Abgin.",
  improved: [
    ["tailwind", "A new example shows the one line that brings the look of a toast."],
    ["tailwind", "The names under a chart in two parts have their dots back."],
    ["tailwind", "The tooltip of a button with only an icon has its look on every page."],
    ["tooltip", "It keeps its distance from the edges of a phone."],
    ["composer", "It stays white in use, also with a main color close to black."],
    ["combobox", "A closing list stays at its field. It blinked in a corner of the window."],
    ["date-field", "A closing calendar stays at its field and keeps its shape."],
    ["knob", "Long names around a `knob-menu` stand in the middle of their place."],
    ["shell", "The fold button no longer shows up while the panel of a phone slides out."],
    ["sidebar", "The parts of the open page fade when the bar folds."],
    ["widgets", "A colored widget has the fonts and corners of your theme file too."],
    ["meter", "In Skeuo the lamps of an upright meter all have the same light."],
  ],
};
