// What a page of the documentation is made of. Read README.md in the folder above first.

import type { Scope } from "@abgin/core/lifecycle";
import type { ProductionGlassLoader } from "@abgin/glass/loader";

/**
 * One example on a component page. It is written once, in `code`, and that text becomes the real component, the code
 * people read, and the code they copy.
 *
 * - `[[btn-soft]]` marks the part that makes the difference. It is shown in bold.
 * - `{{plus}}` is an icon. People read `<svg>…</svg>` and copy the whole drawing. `{{plus.icon}}` gives it a class, for
 *   the places that don't size an icon by themselves, or that turn it round from right to left.
 */
export interface Sample {
  title: string;
  /** One sentence, only when the example can't explain itself. */
  note?: string;
  code: string;
  /** More pieces of code, such as the stylesheet after the command. Each one can be copied by itself. */
  next?: readonly string[];
  /** There is nothing to see but the code, such as a command. */
  codeOnly?: boolean;
  /** The choice of the top bar, in the middle of the page. */
  picks?: "styles" | "themes";
  /** A picture of a template, by the name of the template, and what is on it. */
  picture?: readonly [name: string, about: string];
  /** How much something weighs, measured while the website is built. */
  sizes?: "pages" | "styles" | "scripts";
  /** A tile for every page `setup-<name>`, in the order of the sidebar. */
  frameworks?: boolean;
  /** Under the sample stands a button that measures the speed of its glass. */
  deviceTest?: boolean;
  /** Markup for the page alone, when the code needs an app around it, such as a request that takes time. */
  live?: string;
  /** The component takes the whole width, like a table or a paragraph, instead of standing in a row with others. */
  wide?: boolean;
  /** Two beside each other where there is room, such as form fields and cards. */
  columns?: boolean;
  /** No photo in the Glass style, where a photo would hide what the sample shows, such as colors. */
  plain?: boolean;
  /** A small app around the sample, for a component that belongs to a whole screen, such as a button in its corner. */
  screen?: Screen;
  /** One of the pictures of the website, for a sample that is always glass. The glass drifts over it. `waves` is a film. */
  photo?: "garden" | "window" | "waves";
  /** Numbers to play with. Each one is a custom property in the `style` of the sample, and its code follows along. */
  knobs?: readonly Knob[];
  /** A page that says more, after the note. */
  more?: readonly [text: string, href: string];
  /** Headings of the older page that other articles still link to. They lead here now. */
  formerly?: readonly string[];
}

export interface Screen {
  /** What else is on the screen. It is not part of the code. */
  around?: string;
  /** What the screen is, for people who can't see it. */
  title: string;
  /** What to open, press or pull once, when the sample is first seen. */
  opens?: string;
  /** Space around the component, which would touch the edges of the screen otherwise. In the middle there is the most. */
  room?: boolean | "middle";
  /** How tall it is, in rem. */
  height?: number;
  /** No photo in the Glass style, for a page with text on it. */
  plain?: boolean;
  /** How wide it is, in rem, for the screen of a computer. It is drawn smaller to fit the page, and is a phone on a phone. */
  width?: number;
  /** On a phone such a screen is low. This keeps its height. */
  tall?: boolean;
}

export interface Knob {
  label: string;
  property: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit?: string;
}

/** A closed row at the end of the page. */
export interface GuideRow {
  title: string;
  text?: string;
  points?: readonly string[];
  /** Settings and what they change. */
  settings?: readonly (readonly [name: string, meaning: string])[];
  code?: string;
}

/** A small, still picture of the component: real markup, but nobody can press it. The whole tile leads to its page. */
export interface Tile {
  /** Other words people look for, such as “switch” for a toggle. */
  also?: string;
  /** Without it, the first sample. */
  html?: string;
  /** For what would not fit otherwise. */
  size?: "small" | "tiny" | "mini";
  /** Words that stand on the page itself get no photo in Glass. */
  plain?: boolean;
}

export interface Page {
  /**
   * The version this page is written for. It also serves every later version, until the page changes. Write "next" for a
   * new page; `pnpm run docs:pages` looks after the rest.
   */
  since: string;
  /** What the page is called. */
  title: string;
  /** Its address. A component needs none: it gets `/docs/components/<name>/`. */
  route?: string;
  /** The document in this repository that says everything. For a component it is `docs/components/<name>.md`. */
  source?: string;
  /** One sentence under the name. */
  lead: string;
  /** How it looks on the page of all components. */
  tile?: Tile;
  /** The stylesheets the samples need besides `@abgin/css/standard.css`: `table`, or `widgets/gauge` of another package. */
  sheets?: readonly string[];
  /** A text field, which comes in several kinds. The page gets a button to choose one for all its samples. */
  kinds?: boolean;
  samples: readonly Sample[];
  classes?: readonly (readonly [group: string, names: string])[];
  /** What can be set, for a page that isn't about a component. */
  settings?: readonly (readonly [name: string, meaning: string])[];
  /** What the list of settings is called, when it lists something else. */
  settingsTitle?: string;
  rows: readonly GuideRow[];
}

/** What the website hands to a demo: the page around the samples. */
export interface Site {
  /** Whether the page is dark now. */
  isDark(): boolean;
  /** The chosen style, such as `clay`. */
  style(): string;
  /** Fetches the other styles, and these themes, before people ask for them. */
  prepare(themes?: readonly string[]): Promise<unknown>;
  /** Switches the whole page between light, dark and the setting of the system. */
  chooseMode(mode: Mode): void;
  /** Tells when people choose another style, theme or mode. */
  onLook(scope: Scope, tell: () => void): void;
  /** The engine that bends the photos, while it runs. */
  glass(): ProductionGlassLoader | undefined;
  /** The address of a picture in `docs/pages/pictures`, such as `tulips.jpg`. */
  picture(name: string): string;
  /** What a page shows of somebody else, such as `tinymce`, loaded when it is asked for. A website may not have it. */
  library?(name: string): Promise<unknown> | undefined;
}

export type Mode = "auto" | "light" | "dark";

/** A demo, in `<name>.demo.ts`: what the samples of a page do by script. `page` is the element with all the samples. */
export type Start = (page: HTMLElement, scope: Scope, site: Site) => void;

/** What most components share, so a sample of all colors or sizes is one line. */
export const colors = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"] as const;

export const sizes = ["xs", "sm", "md", "lg", "xl"] as const;

/** One piece of markup for each name, on lines of their own. */
export const each = <Name extends string>(names: readonly Name[], draw: (name: Name) => string) =>
  names.map(draw).join("\n");

/** A class for each name, as the list of all classes writes them: `btn-xs btn-sm btn-md`. */
export const classesOf = (component: string, names: readonly string[]) =>
  names.map((name) => `${component}-${name}`).join(" ");

/** A name as a label: `Primary`. */
export const label = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

/** What the five sizes are called, for people. */
export const sizeNames = {
  xs: "Extra small",
  sm: "Small",
  md: "Medium",
  lg: "Large",
  xl: "Extra large",
} as const;

/** The kinds a text field comes in, as the classes of the framework name them. The first one needs no class. */
export const kinds = [
  ["box", "Box"],
  ["filled", "Filled"],
  ["outline", "Outline"],
  ["underline", "Underline"],
  ["ghost", "Ghost"],
  ["solo", "Solo"],
  ["solo-filled", "Solo filled"],
  ["solo-inverted", "Solo inverted"],
] as const;

export type Kind = (typeof kinds)[number][0];

/** Stands in the code where the class of the chosen kind goes. No keyboard writes it, so it is never part of a sample. */
export const kindPlace = "\ue000";

/** And this one where the name of the chosen style goes, such as in a command. */
export const stylePlace = "\ue001";

/** And this one where the version of Abgin goes, such as in the address of a file. */
export const versionPlace = "\ue002";
