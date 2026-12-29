import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "next",
  lead: "New tastes for your whole app.",
  improved: [
    ["taste", "Valentine’s Day is new: lace on your cards, two lovebirds and falling hearts."],
    ["taste", "Midsummer is new: wreaths on your cards, a hedgehog, and fireflies at night."],
    ["taste", "Halloween is new: green slime on your cards, a black cat, and bats that fly past."],
    ["taste", "Yalda is new: a woven cloth with tassels, pomegranates and candlelight."],
    ["taste", "Orange is new: fresh juice along your cards and falling slices."],
    ["button", "Glass buttons can be seen on a white page, and the colored ones are stronger."],
    ["segmented", "Its track in Glass can be seen on a white page."],
    ["stepper", "Its frame in Glass can be seen on a white page."],
    ["list", "In Glass a list takes the warmth of the page."],
  ],
  fixed: [
    ["tailwind", "A gallery, a toast or a tour opened by a script has its full look with Tailwind."],
    ["list", "The rows of `list-plain` have their padding and lines back."],
    ["sidebar", "Its items have round corners in every style."],
  ],
  quiet: "color-field field",
};
