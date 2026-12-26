// The guides for frameworks are all told in the same way: install it, two files, see that it works, and what is special
// about this framework.

import type { GuideRow, Page, Sample } from "./page.ts";

/** What makes the guide of one framework. */
export interface SetupPage extends Pick<Page, "since" | "lead" | "source"> {
  /** The file is `setup-<name>.ts`, and the address `/docs/installation/<name>/`. */
  name: string;
  /** What people call it: `Next.js`. */
  title: string;
  /** What to install, unless it is the usual three packages. */
  install?: string;
  installNote?: string;
  /** Each piece of code begins with the name of its file. */
  styles: string | readonly [string, ...string[]];
  stylesNote?: string;
  script: string | readonly [string, ...string[]];
  scriptNote?: string;
  /** The first component, as this framework writes it. `where` is the file it goes into. */
  check: (tabs: string) => string;
  where: string;
  /** What only this framework has. */
  samples?: readonly Sample[];
  /** Another style, unless it comes from a stylesheet with `@import`. The last one is the `html` element. */
  look?: readonly [string, ...string[]];
  /** How a new app begins. */
  app?: string;
  /** Without it, a word about Tailwind. */
  tailwind?: GuideRow;
  points: readonly string[];
}

/** What starts the behaviors, the same everywhere. */
export const imports = `import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";`;

export const start = `${imports}

[[autoInit(createScope());]]`;

const tabs = `<div class="tabs">
  <div class="tabs-list" role="tablist" aria-label="Orders">
    <button class="tab" role="tab" id="today" aria-controls="today-panel" aria-selected="true">Today</button>
    <button class="tab" role="tab" id="week" aria-controls="week-panel" aria-selected="false">This week</button>
  </div>
  <div class="tabs-panel" role="tabpanel" id="today-panel" aria-labelledby="today">Three orders are ready.</div>
  <div class="tabs-panel" role="tabpanel" id="week-panel" aria-labelledby="week" hidden>Nineteen orders, two of them large.</div>
</div>
<button class="btn btn-primary">New order</button>`;

/** Markup inside something else. */
export const indent = (text: string, by: number) => text.replace(/^(?=.)/gm, " ".repeat(by)).trimStart();

/** Markup as React writes it. */
export const jsx = (html: string) => html.replaceAll(" class=", " className=");

const withTailwind: GuideRow = {
  title: "With Tailwind",
  text: "Install @abgin/tailwind in the place of @abgin/css, and write this line under the one of Tailwind.",
  code: `@import "tailwindcss";
@plugin "[[@abgin/tailwind]]";`,
};

const pieces = (code: string | readonly [string, ...string[]]) => {
  if (typeof code === "string") return { code };
  const [first, ...next] = code;
  return { code: first, next };
};

export function setupPage({
  since,
  name,
  title,
  lead,
  source,
  install = "npm install [[@abgin/css @abgin/core @abgin/ui]]",
  installNote,
  styles,
  stylesNote,
  script,
  scriptNote = "Most components need none. Tabs, menus and a few more do.",
  check,
  where,
  samples = [],
  look = ["npm install [[@abgin/styles]]", `@import "[[@abgin/styles/clay.css]]";`, `<html [[data-style="clay"]]>`],
  app,
  tailwind = withTailwind,
  points,
}: SetupPage): Page {
  return {
    since,
    title: `Abgin with ${title}`,
    route: `/docs/installation/${name}/`,
    ...(source && { source }),
    lead,
    samples: [
      { title: "Install", codeOnly: true, code: install, ...(installNote && { note: installNote }) },
      { title: "Add the styles", codeOnly: true, ...pieces(styles), ...(stylesNote && { note: stylesNote }) },
      { title: "Start the script", note: scriptNote, codeOnly: true, ...pieces(script) },
      {
        title: "See that it works",
        note: `Put this into ${where}. It looks like this, and the arrow keys move between the tabs.`,
        code: check(tabs),
        live: tabs,
        wide: true,
      },
      ...samples,
      {
        title: "Choose a look",
        note: "Light and dark follow the device. A style is one more line.",
        codeOnly: true,
        ...pieces(look),
        more: ["Styles and themes", "/docs/styling/styles/"],
      },
    ],
    rows: [...(app ? [{ title: "You have no app yet", code: app }] : []), tailwind, { title: "Good to know", points }],
  };
}
