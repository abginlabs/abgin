import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "next",
  lead: "New tastes for your whole app.",
  improved: [
    ["card", "`card-stretch` on the link in the title makes the whole card a link."],
    ["navbar", "`navbar-fixed` lies over a picture, and a link to a heading stops below the bar."],
    ["text", "`type-display-1` to `type-display-3` are for a big headline at the top of a page."],
    ["themes", "A theme file sets the weight of titles, and another font for the small ones."],
    ["icons", "`iconComponent` makes a React component of your icon set."],
    ["tailwind", "The gaps and corners have names, such as `gap-related` and `rounded-box`."],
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
    ["tailwind", "Abgin's font stays on the page, also after Tailwind's reset."],
    ["tailwind", "A gallery, a toast or a tour opened by a script has its full look with Tailwind."],
    ["tailwind", "A page with a style, such as Jelly, has about a third less CSS."],
    ["tailwind", "Radios and titles keep their style on a page with few components."],
    ["navbar", "On a phone the menu of a floating bar is as wide as the bar."],
    ["list", "The rows of `list-plain` have their padding and lines back."],
    ["sidebar", "Its items have round corners in every style."],
  ],
  quiet: "color-field field",
};
