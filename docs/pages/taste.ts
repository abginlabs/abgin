import type { Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.8.1",
  title: "Taste",
  route: "/docs/taste/",
  source: "packages/taste/README.md",
  lead: "One line dresses your whole app for a day or a season, and one setting takes it off again.",
  tile: { also: "season seasonal holiday celebration party decoration occasion dress up whole app" },
  samples: [
    {
      title: "Basic",
      note: "Your HTML stays as it is. This page wears Nowruz, the first day of spring.",
      more: ["Choose a taste", "/taste/"],
      wide: true,
      code: `import "[[@abgin/taste/nowruz]]";`,
      live: `<img src="/nowruz.jpg" alt="The page of a small hotel. Grass grows on its cards, a branch in blossom hangs under its navbar, and a tree stands in a garden below the headline." style="inline-size: 100%; block-size: auto; border-radius: var(--ab-radius-box)" />`,
    },
    {
      title: "Load it",
      note: "It works with every framework. On a server the import does nothing.",
      codeOnly: true,
      code: "npm install @abgin/css @abgin/core @abgin/taste",
    },
    {
      title: "Turn it off",
      note: "Everything, or only the part you don’t want.",
      more: ["See all settings", "/docs/taste/settings/"],
      codeOnly: true,
      code: `import { configure } from "@abgin/core/config";

configure({ [[taste: "off"]] });`,
    },
    {
      title: "Only on some days",
      note: "On all other days your visitors load nothing of it.",
      codeOnly: true,
      code: `const today = new Date();
const first = new Date(2027, 2, 20); // March 20
const last = new Date(2027, 3, 3); // Until the night before April 3

if (first <= today && today < last) [[await import("@abgin/taste/nowruz")]];`,
    },
    {
      title: "Only something that falls",
      note: "Your colors stay, and no picture shows.",
      more: ["More about effects", "/docs/taste/effects/"],
      codeOnly: true,
      code: `import "@abgin/taste/[[snow]]";`,
    },
  ],
  settingsTitle: "What a taste brings",
  settings: [
    ["Template", "Colors, corners and depth. They lie over your theme."],
    ["Pictures", "On your cards, bars, buttons and more, each drawn for the size it has there."],
    ["Effect", "Something that falls for five seconds, once in a visit."],
  ],
  rows: [
    {
      title: "Good to know",
      points: [
        "A page wears one taste at a time. The last import wins.",
        "A taste looks right in all six styles, light and dark.",
        "Nothing on your page moves. Only an empty state grows, for its picture.",
        "What your app adds later is dressed too.",
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Screen readers don’t hear of the pictures.",
        "With reduced motion, the pictures stay and nothing falls.",
        "Print and high contrast show none of it.",
      ],
    },
  ],
};
