// Disabled (COMPONENT_STANDARD.md section 2.5): every component you can use has a disabled look, through the `disabled`
// attribute or aria-disabled="true", never a class. It fades by --ab-state-disabled-opacity (text fields stay legible
// instead), and it no longer answers the pointer: no hover, no press, no glass. A new interactive component fails here until
// it has one, or until it is listed as content with a reason.

import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

interface Published {
  name: string;
  css: string;
  glass: string | null;
  optional?: true;
}
const components = (
  JSON.parse(readFileSync(new URL("../../packages/css/dist/components.json", import.meta.url), "utf8")) as {
    components: Published[];
  }
).components;
const DIST = "/packages/css/dist";

const ICON =
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor"/></svg>';

interface Case {
  /** The component whose disabled look this is. */
  component: string;
  /** The markup; `#p` is the part that fades, `{off}` the attribute that disables it. */
  html: string;
  off: "disabled" | 'aria-disabled="true"';
  /** Text, or a text field: it keeps its contrast and turns muted, or loses its field, instead of fading. */
  legible?: true;
}

const CASES: Case[] = [
  {
    component: "button",
    html: '<button type="button" class="btn btn-primary" id="p" {off}>Save</button>',
    off: "disabled",
  },
  {
    component: "button",
    html: '<button type="button" class="btn btn-primary" id="p" {off}>Save</button>',
    off: 'aria-disabled="true"',
  },
  { component: "link", html: '<a class="link" href="#x" id="p" {off}>Read more</a>', off: 'aria-disabled="true"' },
  {
    component: "checkbox",
    html: '<input class="checkbox" type="checkbox" checked aria-label="x" id="p" {off}>',
    off: "disabled",
  },
  {
    component: "radio",
    html: '<input class="radio" type="radio" checked aria-label="x" id="p" {off}>',
    off: "disabled",
  },
  {
    component: "toggle",
    html: '<input class="toggle" type="checkbox" role="switch" switch checked aria-label="x" id="p" {off}>',
    off: "disabled",
  },
  { component: "range", html: '<input class="range" type="range" aria-label="x" id="p" {off}>', off: "disabled" },
  {
    component: "knob",
    html: '<div class="knob" data-abgin-knob style="--ab-knob-value: 0.5" id="p"><input class="knob-input" type="range" aria-label="x" {off}></div>',
    off: "disabled",
  },
  {
    // Its slider is never seen; the handle, which the script adds, shows that it is off.
    component: "compare",
    html: '<div class="compare" style="width: 200px"><div class="compare-item" style="height: 90px"></div><div class="compare-item"></div><input class="compare-range" type="range" aria-label="x" {off}><span class="btn btn-circle compare-handle" aria-hidden="true" id="p"></span></div>',
    off: "disabled",
  },
  {
    component: "app-icon",
    html: '<button type="button" class="app-icon" {off}><span class="app-icon-face" id="p">M</span><span class="app-icon-label">Mail</span></button>',
    off: "disabled",
  },
  {
    component: "file-tabs",
    html: '<div class="tabs file-tabs"><div class="tabs-list" role="tablist" aria-label="x"><button type="button" class="tab" role="tab" aria-selected="false" id="p" {off}>x</button></div></div>',
    off: "disabled",
  },
  {
    component: "menubar",
    html: '<div class="menubar" role="menubar"><button type="button" class="btn btn-ghost" role="menuitem" id="p" {off}>x</button></div>',
    off: "disabled",
  },
  {
    component: "window-bar",
    html: '<header class="window-bar"><h2 class="window-bar-title">x</h2><div class="window-bar-buttons"><button type="button" class="btn btn-circle window-bar-close" id="p" aria-label="x" {off}></button></div></header>',
    off: "disabled",
  },
  {
    component: "tile",
    html: '<button type="button" class="tile tile-primary" id="p" {off}><span class="tile-label">Music</span></button>',
    off: "disabled",
  },
  {
    component: "tile",
    html: '<label class="tile" id="p"><input type="radio" name="t" checked {off}><span class="tile-label">Easy</span></label>',
    off: "disabled",
  },
  {
    component: "tile",
    html: '<a class="tile" href="#x" id="p" {off}><span class="tile-label">Garden</span></a>',
    off: 'aria-disabled="true"',
  },
  {
    component: "input",
    html: '<input class="input" aria-label="x" value="x" id="p" {off}>',
    off: "disabled",
    legible: true,
  },
  {
    component: "file-input",
    html: '<input type="file" class="file-input" aria-label="x" id="p" {off}>',
    off: "disabled",
    legible: true,
  },
  {
    component: "date-field",
    html: '<div class="date-field"><input class="input" type="date" value="2026-12-21" aria-label="x" id="p" {off}></div>',
    off: "disabled",
    legible: true,
  },
  {
    component: "color-field",
    html: '<fieldset {off} style="border: 0; margin: 0; padding: 0"><div class="color-field" id="p"><input class="color-field-swatch" type="color" value="#0a84ff" aria-label="x"><input class="color-field-code" value="#0A84FF" aria-label="x"></div></fieldset>',
    off: "disabled",
  },
  {
    component: "select",
    html: '<select class="select" aria-label="x" id="p" {off}><option>x</option></select>',
    off: "disabled",
    legible: true,
  },
  {
    component: "textarea",
    html: '<textarea class="textarea" aria-label="x" id="p" {off}>x</textarea>',
    off: "disabled",
    legible: true,
  },
  {
    component: "field",
    html: '<label class="field-inline"><input class="checkbox" type="checkbox" {off}><span class="field-label" id="p">Mail me</span></label>',
    off: "disabled",
    legible: true,
  },
  {
    component: "chip",
    html: '<label class="chip" id="p"><input type="checkbox" checked {off}> Unread</label>',
    off: "disabled",
  },
  {
    component: "chip",
    html: '<button type="button" class="chip" aria-pressed="true" id="p" {off}>Unread</button>',
    off: 'aria-disabled="true"',
  },
  {
    // A choice of the look switcher is a chip in a fieldset; it fades as a chip does.
    component: "look-switch",
    html: `<form class="look-switch"><fieldset><legend>Style</legend>
      <label class="chip"><input type="radio" name="style" checked> Standard</label>
      <label class="chip" id="p"><input type="radio" name="style" {off}> Glass</label></fieldset></form>`,
    off: "disabled",
  },
  {
    component: "segmented",
    html: `<fieldset class="segmented"><legend class="visually-hidden">View</legend>
      <label class="segmented-item"><input type="radio" name="s" checked>Day</label>
      <label class="segmented-item" id="p"><input type="radio" name="s" {off}>Week</label></fieldset>`,
    off: "disabled",
  },
  {
    component: "tabs",
    html: `<div class="tabs"><div class="tabs-list" role="tablist" aria-label="x">
      <button type="button" class="tab" role="tab" aria-selected="true">One</button>
      <button type="button" class="tab" role="tab" aria-selected="false" id="p" {off}>Two</button></div></div>`,
    off: "disabled",
  },
  {
    component: "menu",
    html: '<ul class="menu" role="menu" aria-label="x"><li role="none"><button type="button" class="menu-item" role="menuitem" id="p" {off}>Print</button></li></ul>',
    off: 'aria-disabled="true"',
  },
  {
    component: "command",
    html: '<div class="command-list"><button type="button" class="command-item" id="p" {off}>Export to PDF</button></div>',
    off: "disabled",
  },
  {
    component: "tree",
    html: '<ul class="tree" aria-label="x"><li><a class="tree-item" href="#x" id="p" {off}>notes.md</a></li></ul>',
    off: 'aria-disabled="true"',
  },
  {
    component: "pagination",
    html: '<nav class="pagination" aria-label="x"><ul><li><a href="#x" id="p" {off}>Previous</a></li><li><a href="#x" aria-current="page">1</a></li></ul></nav>',
    off: 'aria-disabled="true"',
  },
  {
    component: "accordion",
    html: '<div class="accordion"><details class="accordion-item"><summary id="p" {off}>Can I cancel?</summary><p>At any time.</p></details></div>',
    off: 'aria-disabled="true"',
  },
  {
    component: "appbar",
    html: `<header class="appbar"><h1 class="appbar-title">Notes</h1><div class="appbar-trailing">
      <button type="button" class="btn btn-soft btn-circle" aria-label="Share" id="p" {off}>${ICON}</button></div></header>`,
    off: "disabled",
  },
  {
    component: "sidebar",
    html: `<nav class="sidebar" aria-label="x"><ul class="sidebar-menu"><li><a class="sidebar-item" href="#x" id="p" {off}>${ICON}<span class="sidebar-label">Reports</span></a></li></ul></nav>`,
    off: 'aria-disabled="true"',
  },
  {
    component: "list",
    html: '<ul class="list"><li><button type="button" class="list-row" id="p" {off}><span class="list-content"><span class="list-title">Wi-Fi</span></span></button></li></ul>',
    off: "disabled",
  },
  {
    component: "search",
    html: '<form class="search" role="search" id="p"><input class="search-input" type="search" aria-label="Search" value="x" {off}></form>',
    off: "disabled",
  },
  {
    component: "tabbar",
    html: `<div class="tabbar-dock"><nav class="tabbar" aria-label="x">
      <a class="tabbar-item" href="#x" aria-current="page">${ICON}<span class="tabbar-label">Home</span></a>
      <a class="tabbar-item" href="#x" id="p" {off}>${ICON}<span class="tabbar-label">Library</span></a></nav></div>`,
    off: 'aria-disabled="true"',
  },
  {
    component: "tabbar",
    html: `<div class="tabbar-dock"><nav class="tabbar" aria-label="x"><a class="tabbar-item" href="#x" aria-current="page">${ICON}<span class="tabbar-label">Home</span></a></nav>
      <button type="button" class="tabbar-search" aria-label="Search" id="p" {off}>${ICON}</button></div>`,
    off: "disabled",
  },
  {
    component: "picker",
    html: `<fieldset class="picker" id="p" {off}><legend class="visually-hidden">Hour</legend>
      <div class="picker-wheel" role="radiogroup" aria-label="Hour">
      <label class="picker-item"><input type="radio" name="h" value="1" checked><span>1</span></label>
      <label class="picker-item"><input type="radio" name="h" value="2"><span>2</span></label></div></fieldset>`,
    off: "disabled",
  },
  {
    // A day the month does not have: it stays readable, in gray, and the wheel moves past it.
    component: "picker",
    html: `<fieldset class="picker"><legend class="visually-hidden">Day</legend>
      <div class="picker-wheel" role="radiogroup" aria-label="Day">
      <label class="picker-item"><input type="radio" name="d" value="28" checked><span>28</span></label>
      <label class="picker-item" id="p"><input type="radio" name="d" value="31" {off}><span>31</span></label></div></fieldset>`,
    off: "disabled",
    legible: true,
  },
  {
    component: "rating",
    html: `<fieldset class="rating" id="p" {off}><legend class="visually-hidden">Stay</legend>
      <input type="radio" name="r" value="1" aria-label="1 star"><input type="radio" name="r" value="2" aria-label="2 stars" checked></fieldset>`,
    off: "disabled",
  },
  {
    // One star of a rating.
    component: "rating",
    html: `<fieldset class="rating"><legend class="visually-hidden">Stay</legend>
      <input type="radio" name="r" value="1" aria-label="1 star" checked><input type="radio" name="r" value="2" aria-label="2 stars" id="p" {off}></fieldset>`,
    off: "disabled",
  },
  {
    component: "code-entry",
    html: '<div class="code-entry" id="p"><input maxlength="6" aria-label="Code" value="12" {off}></div>',
    off: "disabled",
  },
  {
    component: "color-well",
    html: '<input class="color-well" type="color" value="#0a84ff" aria-label="Color" id="p" {off}>',
    off: "disabled",
  },
  {
    // One swatch of a row.
    component: "color-well",
    html: `<fieldset class="color-well-group"><legend class="visually-hidden">Tag</legend>
      <input class="color-well color-well-primary" type="radio" name="c" aria-label="Blue" checked>
      <input class="color-well color-well-error" type="radio" name="c" aria-label="Red" id="p" {off}></fieldset>`,
    off: "disabled",
  },
  {
    // The whole calendar, when its input is disabled. The days are what @abgin/ui/calendar draws.
    component: "calendar",
    html: `<div class="calendar" id="p" data-abgin-calendar><input type="date" value="2026-12-02" aria-label="Day" {off}>
      <div class="calendar-header"><span class="calendar-title">December 2026</span><span>
      <button type="button" class="calendar-button btn btn-ghost btn-circle" aria-label="last month"></button></span></div>
      <div class="calendar-grid" role="grid"><div class="calendar-weeks" role="rowgroup"><div class="calendar-week" role="row">
      <span role="gridcell" aria-selected="false"><button type="button" class="calendar-day">1</button></span>
      <span role="gridcell" aria-selected="true"><button type="button" class="calendar-day">2</button></span></div></div></div></div>`,
    off: "disabled",
  },
  {
    // A day before min or after max stays readable, in gray, and does nothing.
    component: "calendar",
    html: `<div class="calendar" data-abgin-calendar><input type="date" value="2026-12-02" aria-label="Day">
      <div class="calendar-grid" role="grid"><div class="calendar-weeks" role="rowgroup"><div class="calendar-week" role="row">
      <span role="gridcell" aria-selected="false"><button type="button" class="calendar-day" id="p" {off}>1</button></span>
      <span role="gridcell" aria-selected="true"><button type="button" class="calendar-day">2</button></span></div></div></div></div>`,
    off: 'aria-disabled="true"',
    legible: true,
  },
  {
    // The arrow to a month past min or max.
    component: "calendar",
    html: `<div class="calendar" data-abgin-calendar><input type="date" value="2026-12-02" aria-label="Day">
      <div class="calendar-header"><span class="calendar-title">December 2026</span><span>
      <button type="button" class="calendar-button btn btn-ghost btn-circle" aria-label="last month" id="p" {off}></button></span></div></div>`,
    off: 'aria-disabled="true"',
  },
  {
    component: "stepper",
    html: `<div class="stepper"><button type="button" class="stepper-button" aria-label="Less">−</button>
      <input class="stepper-input" type="number" value="2" min="1" aria-label="Tickets">
      <button type="button" class="stepper-button" id="p" aria-label="More" {off}>+</button></div>`,
    off: 'aria-disabled="true"',
  },
  {
    component: "stepper",
    html: `<div class="stepper" id="p"><button type="button" class="stepper-button" aria-label="Less">−</button>
      <input class="stepper-input" type="number" value="2" aria-label="Tickets" {off}>
      <button type="button" class="stepper-button" aria-label="More">+</button></div>`,
    off: "disabled",
  },
  {
    component: "sheet",
    html: `<div class="sheet-header"><button type="submit" class="btn btn-primary btn-pill" id="p" {off}>Done</button></div>`,
    off: "disabled",
  },
];

/** Components with nothing to disable of their own, and why. */
const CONTENT: Record<string, string> = {
  alert: "content; its actions are buttons",
  fog: "content; a photo and what stands in front of it",
  handwriting: "content; words",
  beads: "content; what hangs there are buttons, links and pictures",
  voice: "its parts are a button and a range, which are off by themselves",
  avatar: "content; an avatar you can press is inside a link or a button",
  badge: "content",
  breadcrumbs: "links to where you are; there is nothing to disable",
  card: "content; its actions are buttons and links",
  chart: "content; it shows numbers and has nothing to press",
  chat: "content; a conversation of bubbles, with nothing to press",
  carousel: "a row of your own items; at either end the script turns off the button that can go no further",
  code: "content; its copy button is a button",
  combobox: "a wrapper; its field is an input, which has its own disabled look and then shows no list",
  "context-menu": "a container; its items are menu items",
  countdown: "content; it shows the time left and has nothing to press",
  cutout: "content; a picture cut to a shape",
  divider: "content",
  "data-table": "content; its buttons, fields, and checkboxes have their own",
  "display-text": "content; large text, not a control",
  drawer: "a container; its controls are buttons and menu items",
  dock: "its icons are buttons, which have their own",
  dropdown: "a container; its trigger is a button and its items are menu items",
  "empty-state": "content; its button has its own disabled look",
  footer: "content; leave out a link to a page people can't open",
  hero: "layout; it only places a title, words, and buttons, and each button keeps its own disabled look",
  icon: "content",
  "input-group": "a wrapper; it takes the look of the disabled control inside, which input-group.e2e.ts checks",
  join: "groups buttons and fields, which have their own",
  indicator: "content; it marks something else, which has its own disabled look",
  kbd: "content",
  meter: "content; it shows a value and has nothing to press",
  fab: "it is a button, and a disabled one takes the look of a disabled button",
  stack: "layout; it only places what is inside it, and each thing keeps its own disabled look",
  stat: "content; it shows figures and has nothing to press",
  status: "content; a dot that says whether someone is online",
  swap: "pieces inside a control, which has its own disabled look; a disabled control can't change, so the swap stays",
  timeline: "content; it shows events in order and has nothing to press",
  modal: "a container; its controls are buttons",
  navbar: "site navigation: hide a page you can't open instead of showing it disabled",
  "navbar-mega": "site navigation, as in the navbar: hide a group of pages people can't open",
  "page-control": "dots for the pages of a row: leave out a page you can't open",
  popover: "a container",
  gallery: "photos that are links; one that must not open has data-gallery-ignore",
  composer: "a form around an input group, a button and a file field, which are off by themselves",
  masonry: "a layout; what is in it has its own state",
  cropper: "a tool on a page or in a dialog; the file field that opens it has the disabled look of a file input",
  split: "a layout; a line that must not move is a split-handle with aria-disabled",
  "icon-grid": "a layout; the icons in it are app icons",
  sortable: "a list; an item people can't move is data-sort-locked",
  tour: "a panel; its buttons are buttons",
  mockup: "content; a picture of a device, and what is in it has its own disabled look",
  progress: "content",
  refresh: "a gesture and a spinner over content; where nothing can update, leave the script off",
  screen: "a whole screen of an app; its links and buttons have their own disabled look",
  shell: "a layout",
  skeleton: "content; a placeholder has nothing to press",
  spinner: "content",
  steps: "content; a step people can't open yet is plain text instead of a link",
  swipe: "a row that slides; its actions are buttons",
  table: "content",
  loader: "a cover with a logo; there is nothing to press",
  "to-top": "it holds a link to a place on the page, which is always there to go to",
  toc: "links to the parts of the page, which are always there to go to",
  toast: "content; its actions are buttons",
  "button-extra": "parts inside a button, which has its own",
  "fab-openings": "other ways a speed dial opens; its buttons are buttons, which have their own",
  "spinner-kinds": "other shapes of a spinner, which is content",
  "status-motion": "how a status dot moves, which is content",
  toolbar: "groups buttons, which have their own",
  tooltip: "content",
};

test("every component is either covered here or listed as content", () => {
  const covered = new Set(CASES.map((c) => c.component));
  const missing = components.map((c) => c.name).filter((name) => !covered.has(name) && !(name in CONTENT));
  expect(missing).toEqual([]);
  const stale = Object.keys(CONTENT).filter((name) => !components.some((c) => c.name === name) || covered.has(name));
  expect(stale).toEqual([]);
});

interface Look {
  opacity: string;
  cursor: string;
  pointer: string;
  background: string;
  color: string;
  scale: string;
  transform: string;
  knob: string;
}

const look = (page: Page, id: string): Promise<Look> =>
  page.evaluate((id) => {
    const el = document.getElementById(id)!;
    const s = getComputedStyle(el);
    const knob = getComputedStyle(el, "::before");
    return {
      opacity: s.opacity,
      cursor: s.cursor,
      pointer: s.pointerEvents,
      background: s.backgroundColor,
      color: s.color,
      scale: s.scale,
      transform: s.transform,
      knob: `${knob.scale} ${knob.boxShadow} ${knob.backgroundColor}`,
    };
  }, id);

for (const design of ["standard", "glass"] as const)
  test(`disabled components fade and stop answering the pointer (${design})`, async ({ page }) => {
    const optional = components.filter((c) => c.optional);
    const sheets = [
      design === "standard" ? CSS.standard : CSS.all,
      ...optional.flatMap((c) => [
        `${DIST}/${c.css}`,
        ...(design === "glass" && c.glass ? [`${DIST}/${c.glass}`] : []),
      ]),
    ];
    await open(page, sheets, "");
    const token = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--ab-state-disabled-opacity").trim(),
    );
    expect(Number(token)).toBe(0.5);

    const problems: string[] = [];
    for (const [i, c] of CASES.entries()) {
      const name = `${c.component} (${c.off})`;
      await page.evaluate(
        ([on, off, design]) => {
          document.body.innerHTML = `<style>*, *::before, *::after { transition: none !important; animation: none !important }</style>
            <div data-style="${design}" style="padding: 2rem; inline-size: 30rem">
              <div id="on">${on}</div><div id="off">${off}</div></div>`;
          document.querySelector("#on #p")!.id = "enabled";
          document.querySelector("#off #p")!.id = "disabled";
        },
        [c.html.replace(" {off}", ""), c.html.replace("{off}", c.off), design] as const,
      );
      const enabled = await look(page, "enabled");
      const rest = await look(page, "disabled");

      if (c.legible) {
        if (rest.opacity !== "1") problems.push(`${name}: a text field should stay legible, not fade`);
        if (rest.background === enabled.background && rest.color === enabled.color)
          problems.push(`${name}: it should look disabled`);
      } else if (Number(rest.opacity) !== 0.5 || enabled.opacity !== "1")
        problems.push(`${name}: opacity ${rest.opacity} (enabled ${enabled.opacity}), expected 0.5`);
      if (rest.cursor !== "not-allowed" && rest.pointer !== "none")
        problems.push(`${name}: neither a not-allowed cursor nor out of the pointer's reach`);

      // Hover, then press: nothing changes. Elements out of the pointer's reach are hovered through their box.
      const box = await page.locator("#disabled").boundingBox();
      if (!box) {
        problems.push(`${name}: not drawn`);
        continue;
      }
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      const hovered = await look(page, "disabled");
      await page.mouse.down();
      const pressed = await look(page, "disabled");
      await page.mouse.up();
      await page.mouse.move(0, 0);
      for (const [moment, now] of [
        ["hover", hovered],
        ["press", pressed],
      ] as const) {
        const changed = (Object.keys(rest) as (keyof Look)[]).filter((k) => now[k] !== rest[k]);
        if (changed.length) problems.push(`${name}: ${moment} changes ${changed.join(", ")}`);
      }
      expect(i).toBeLessThan(CASES.length);
    }
    expect(problems).toEqual([]);
  });

test("an unavailable link or summary does nothing from the keyboard either, with @abgin/ui/auto", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<a class="link" href="#moved" id="a" aria-disabled="true">Read more</a>
     <div class="accordion"><details class="accordion-item" id="d"><summary id="s" aria-disabled="true">Can I cancel?</summary><p>At any time.</p></details></div>
     <a class="link" href="#works" id="b">Works</a>`,
  );
  await page.evaluate(async () => {
    const { createScope } = await import("@abgin/core/lifecycle");
    const { autoInit } = await import("@abgin/ui/auto");
    await autoInit(createScope()).ready;
  });
  await page.locator("#a").focus();
  await page.keyboard.press("Enter");
  await page.locator("#s").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  expect(await page.evaluate(() => [location.hash, (document.getElementById("d") as HTMLDetailsElement).open])).toEqual(
    ["", false],
  );
  // Everything else still works.
  await page.locator("#b").focus();
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => location.hash)).toBe("#works");
});
