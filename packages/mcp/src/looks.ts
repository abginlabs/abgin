// The six styles and what each one is good for. The themes come from the packages (knowledge.json).

import type { Knowledge } from "./knowledge.ts";

export interface Look {
  readonly name: string;
  readonly label: string;
  readonly about: string;
  readonly goodFor: string;
  /** When another style does the job better. */
  readonly notFor: string;
}

export const looks: readonly Look[] = [
  {
    name: "standard",
    label: "Standard",
    about: "Flat color, clean edges, and a shadow only under what floats.",
    goodFor: "invoices, admin desks, long tables, banks, documentation, news, forms, anything people keep open all day",
    notFor: "a page people should fall in love with before they read",
  },
  {
    name: "glass",
    label: "Glass",
    about: "Clear bars, menus and cards that bend what is behind them.",
    goodFor: "music, photos, film, maps, weather, travel, bars and menus that float over content",
    notFor: "a page with plain white behind it. Glass needs a photo or a colorful background",
  },
  {
    name: "neumorphism",
    label: "Neumorphism",
    about: "One soft sheet: things rise out of the page and press into it, lit from one side.",
    goodFor: "smart homes, sleep, breathing, health, small tools with a few big controls",
    notFor: "a screen with fifty things to press",
  },
  {
    name: "clay",
    label: "Clay",
    about: "Thick, round modelling clay in cheerful colors that gives way under a finger.",
    goodFor: "learning, apps for children, welcome screens, quizzes, shops and brands that like to smile",
    notFor: "bad news and serious letters",
  },
  {
    name: "jelly",
    label: "Jelly",
    about: "Deep, wet, see-through pieces that wobble when they are touched.",
    goodFor: "games, points and rewards, food, drinks and sweets, one moment worth a party",
    notFor: "steps people repeat a hundred times a day",
  },
  {
    name: "skeuo",
    label: "Skeuo",
    about: "Studio hardware: knobs that turn, keys that click, lamps and metal plates.",
    goodFor: "mixers, synthesizers, recorders, cameras, measuring tools, panels for machines and cars",
    notFor: "things that never had a knob in real life",
  },
];

const fence = (language: string, code: string): string => `\`\`\`${language}\n${code}\n\`\`\``;

/** Every style and theme in a few words, or how to turn the chosen ones on. */
export function lookAnswer({ themes, version }: Knowledge, style?: string, theme?: string): string {
  if (!style && !theme)
    return [
      "# Styles",
      "A style is what the page is made of. The HTML and the classes stay the same in all six.",
      looks
        .map(
          ({ name, about, goodFor, notFor }) =>
            `- **${name}**: ${about}\n  Good for: ${goodFor}.\n  Choose another one for: ${notFor}.`,
        )
        .join("\n"),
      "# Themes",
      "A theme is the colors. Every theme goes with every style, and each one has a light and a dark side. " +
        "Without a theme the page has Abgin’s own calm blue, called Abgineh, which fits any product.",
      themes.map(({ name, about }) => `- **${name}**: ${about}`).join("\n"),
      "Clay, Jelly and Skeuo have colors of their own that are made for their material. " +
        "For the people’s own brand color, read the page `themes`.",
      "Call this tool again with the style and the theme you chose, and it gives you the lines to write.",
    ].join("\n\n");

  const look = looks.find(({ name }) => name === style?.toLowerCase());
  if (style && !look)
    return `There is no style “${style}”. The styles are ${looks.map(({ name }) => name).join(", ")}.`;
  const base = theme?.toLowerCase().replace(/-(?:light|dark)$/, "");
  const own = !base || ["abgineh", "auto", "light", "dark"].includes(base);
  const chosen = themes.find(({ name }) => name === base);
  if (theme && !own && !chosen)
    return `There is no theme “${theme}”. The themes are abgineh (built in), ${themes.map(({ name }) => name).join(", ")}.`;

  const packages = ["@abgin/css"];
  const imports = [`@import "@abgin/css/standard.css";`];
  const attributes: string[] = [];
  if (look && look.name !== "standard") {
    packages.push("@abgin/styles");
    imports.push(`@import "@abgin/styles/${look.name}.css";`);
    attributes.push(`data-style="${look.name}"`);
  }
  if (chosen) imports.push(`@import "@abgin/css/themes/${chosen.name}.css";`);
  const side = theme?.toLowerCase();
  if (side && side !== "abgineh") attributes.push(`data-theme="${side}"`);

  return [
    look && `**${look.label}**: ${look.about} Good for ${look.goodFor}. Choose another one for ${look.notFor}.`,
    chosen && `**${chosen.label}**: ${chosen.about}`,
    fence("sh", `npm install ${packages.join(" ")}`),
    fence("css", imports.join("\n")),
    look && look.name !== "standard"
      ? `Without a build step, link \`https://cdn.jsdelivr.net/npm/@abgin/styles@${version}/dist/${look.name}.css\` after \`standard.css\`.`
      : undefined,
    attributes.length > 0
      ? fence("html", `<html ${attributes.join(" ")}>`)
      : "This is how every page looks from the start, so `<html>` needs no attribute.",
    chosen && !/-(?:light|dark)$/.test(side ?? "")
      ? `Light and dark follow the device. \`${chosen.name}-light\` and \`${chosen.name}-dark\` stay on one side.`
      : undefined,
    "Both attributes also work on one part of a page. With Tailwind, name them in the options of the plugin " +
      "(read the page `tailwind`).",
  ]
    .filter(Boolean)
    .join("\n\n");
}
