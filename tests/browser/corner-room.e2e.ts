// Room at the corners (COMPONENT_STANDARD.md 2.11, rule 8). A round corner cuts into the padding of a box, so what
// stands in it comes closer to the edge there than along the sides. A roomy container pads more as it gets rounder, a
// dense one gets less round, and none goes past --ab-corner-max. This measures the painted curve in every style, from
// square themes to very round ones: the words, icons and buttons stay clear of it.

import { readdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import surfaces from "../../packages/css/dist/surfaces.json" with { type: "json" };
import { inStyle, STYLES } from "./readable.ts";

const SIZES = ["xs", "sm", "md", "lg", "xl"] as const;
/** At the nearest point of the curve, at least this share of the room along the sides is left. */
const LEFT = 0.7;
const WIDGETS = "/packages/widgets/dist";
const SHEETS = [
  ...["list", "stat", "sheet", "context-menu", "combobox", "command", "tour", "tile"].map(
    (name) => `/packages/css/dist/components/${name}.css`,
  ),
  `${WIDGETS}/base.css`,
  ...["glass", "clay", "jelly", "skeuo", "neumorphism"].map((name) => `${WIDGETS}/materials/${name}.css`),
];

const icon = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 12h16"/></svg>`;
const rows = ["Copy", "Share", "Delete"];
const each = (part: (size: string) => string): string => SIZES.map(part).join("");
const menu = `<ul class="menu" role="menu">${rows
  .map((row) => `<li role="none"><button type="button" class="menu-item" role="menuitem">${row}</button></li>`)
  .join("")}</ul>`;

/** The containers people put things in, with something in each corner. */
const BOXES = `
  <style>
    body { display: flex; flex-wrap: wrap; align-items: start; gap: 1rem; padding: 1rem; }
    body > * { flex: none; }
    *, *::before, *::after { transition: none !important; animation: none !important; }
    .sheet, .command, .drawer { position: static; display: block; inline-size: 20rem; margin: 0; }
    .tour { position: relative; inline-size: 20rem; }
    .modal-box, .list, .accordion, .alert, .toast, .table-scroll { inline-size: 20rem; }
    .widget { inline-size: 9.75rem; }
  </style>
  ${each((size) => `<article class="card card-${size}" data-box><div class="card-body"><h3 class="card-title">Orders</h3><p>Four are new.</p></div></article>`)}
  ${each((size) => `<dl class="stat stat-${size}" data-box><div><dt>Orders</dt><dd>128</dd><dd>Four are new</dd></div></dl>`)}
  ${each((size) => `<div class="popover popover-${size}" data-box><p>Everyone with the link can see it.</p><button type="button" class="btn btn-sm">Copy</button></div>`)}
  ${each((size) => `<ul class="list list-${size}" data-box>${rows.map((row) => `<li><a class="list-row" href="#${row}"><span class="list-leading">${icon}</span><span class="list-content"><span class="list-title">${row}</span></span><span class="list-trailing">On</span></a></li>`).join("")}</ul>`)}
  <ul class="list" data-box>${rows.map((row) => `<li><a class="list-row" href="#${row}"><span class="list-content"><span class="list-title">${row}</span></span></a></li>`).join("")}</ul>
  <div class="modal-box" data-box><h2 class="modal-title">Edit profile</h2><div class="modal-body"><p>Your name is public.</p></div><div class="modal-actions"><button type="button" class="btn">Save</button></div></div>
  <div class="modal-alert"><div class="modal-box" data-box><h2 class="modal-title">Leave without saving?</h2><p>Your changes will be lost.</p><div class="modal-actions"><button type="button" class="btn">Stay</button><button type="button" class="btn">Leave</button></div></div></div>
  <div class="sheet" data-box><div class="sheet-header"><button type="button" class="btn btn-circle" aria-label="Close">${icon}</button><h2 class="sheet-title">Share</h2></div><div class="sheet-body"><p>Everyone with the link can see it.</p></div></div>
  <div class="sheet sheet-actions" data-box><div class="sheet-body"><p>Delete this photo?</p><button type="button" class="btn">Delete</button><button type="button" class="btn" value="cancel">Cancel</button></div></div>
  <div class="drawer" data-box><h2>Filters</h2><p>Only new orders.</p></div>
  <div class="tour" data-box><button type="button" class="btn btn-sm btn-ghost btn-circle tour-close" aria-label="End"></button><div><h3>Find anything</h3><p>Orders, people and places.</p></div><div class="tour-foot"><span class="tour-count">1 of 3</span><button type="button" class="btn btn-sm btn-primary">Next</button></div></div>
  <div class="dropdown-menu" data-box>${menu}</div>
  <div class="context-menu" data-box>${menu}</div>
  <ul class="combobox-list" role="listbox" data-box>${rows.map((row) => `<li class="combobox-option" role="option">${row}</li>`).join("")}</ul>
  <div class="command" data-box><div class="command-list"><ul class="command-group">${rows.map((row) => `<li><button type="button" class="command-item">${row}</button></li>`).join("")}</ul></div></div>
  ${each((size) => `<div class="accordion accordion-${size}" data-box><details class="accordion-item"><summary>Delivery</summary><p>Two days.</p></details><details class="accordion-item"><summary>Returns</summary><p>Two weeks.</p></details></div>`)}
  ${each((size) => `<div class="alert alert-${size}" data-box>${icon}<span>Your changes are saved.</span></div>`)}
  ${each((size) => `<div class="toast toast-${size}" data-box><div class="toast-body"><strong>Saved</strong><p>The draft is saved.</p></div></div>`)}
  ${each((size) => `<div class="table-scroll" data-box><table class="table table-${size}"><thead><tr><th>Name</th><th>City</th></tr></thead><tbody><tr><td>Sara</td><td>Tehran</td></tr></tbody></table></div>`)}
  <a class="tile" href="#music" data-box><span class="tile-media" aria-hidden="true">${icon}</span><span class="tile-label">Music</span></a>
  <article class="card widget widget-s" data-box><div class="widget-body"><h3 class="widget-title">Tehran</h3><p class="widget-value">21°</p><p style="margin-block-start: auto">Sunny</p></div></article>`;

interface Corner {
  box: string;
  corner: string;
  radius: number;
  side: number;
  left: number;
}

/** Every corner of every box that something stands in: the room along the sides, and what the curve leaves of it. */
const corners = (page: Page): Promise<Corner[]> =>
  page.locator("[data-box]").evaluateAll((boxes) => {
    type Rect = [left: number, top: number, right: number, bottom: number, radius: number];
    const found: Corner[] = [];
    for (const box of boxes) {
      const outer = box.getBoundingClientRect();
      const style = getComputedStyle(box);
      const things: Rect[] = [];
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        if (!node.data.trim() || !node.parentElement?.checkVisibility()) continue;
        const words = document.createRange();
        words.selectNodeContents(node);
        const capital = parseFloat(getComputedStyle(node.parentElement).fontSize) * 0.72;
        for (const line of words.getClientRects()) {
          const above = (line.height - capital) / 2;
          things.push([line.left, line.top + above, line.right, line.bottom - above, 0]);
        }
      }
      for (const part of box.querySelectorAll(".btn, .list-leading, svg")) {
        const { left, top, right, bottom, width, height } = part.getBoundingClientRect();
        const round = parseFloat(getComputedStyle(part).borderTopLeftRadius) || 0;
        if (width) things.push([left, top, right, bottom, Math.min(round, width / 2, height / 2)]);
      }
      // A circle is a superellipse with an exponent of 2, a squircle one with an exponent of 4.
      const power = /squircle|superellipse\(2\)/.test(style.getPropertyValue("corner-shape")) ? 4 : 2;
      const all = [
        ["top left", style.borderTopLeftRadius, 1, 1],
        ["top right", style.borderTopRightRadius, -1, 1],
        ["bottom left", style.borderBottomLeftRadius, 1, -1],
        ["bottom right", style.borderBottomRightRadius, -1, -1],
      ] as const;
      for (const [corner, value, x, y] of all) {
        const radius = Math.min(parseFloat(value), outer.width / 2, outer.height / 2);
        for (const [left, top, right, bottom, round] of things) {
          const across = x > 0 ? left - outer.left : outer.right - right;
          const down = y > 0 ? top - outer.top : outer.bottom - bottom;
          const side = Math.min(across, down);
          if (Math.max(across, down) >= radius) continue;
          // The nearest point of the curve to the thing, whose own corner may be round.
          let nearest = Infinity;
          for (let step = 0; step <= 90; step += 1) {
            const angle = (step / 180) * Math.PI;
            const px = radius - radius * Math.cos(angle) ** (2 / power);
            const py = radius - radius * Math.sin(angle) ** (2 / power);
            const dx = Math.max(across + round - px, 0);
            const dy = Math.max(down + round - py, 0);
            const inside = across + round < px && down + round < py;
            nearest = Math.min(nearest, inside ? -1 : Math.hypot(dx, dy) - round);
          }
          found.push({ box: box.classList.value, corner, radius, side, left: nearest });
        }
      }
    }
    return found;
  });

/** Containers this file leaves out, and why. */
const ELSEWHERE: Readonly<Record<string, string>> = {
  ".input": "a field keeps its own room (rule 6, grouping.e2e.ts)",
  ".select": "a field",
  ".textarea": "a field",
  ".badge": "a word in the middle of a small box",
  ".tooltip": "a line of text centered in a small box",
  ".sortable-lift": "the row or card in the hand, which keeps its own corners and room",
  ".date-field-panel": "a script builds it, and its days are round",
};

test("every container and panel is measured here, or says why not", () => {
  const classes = new Set([...BOXES.matchAll(/class="([^"]+)"/g)].flatMap(([, names]) => names!.split(" ")));
  const missing = surfaces.surfaces
    .filter(({ role }) => role === "container" || role === "overlay")
    .map(({ selector }) => selector)
    .filter((selector) => !classes.has(selector.slice(1)) && !(selector in ELSEWHERE));
  expect(missing).toEqual([]);
});

const THEMES = [
  ["a square theme", "0rem", 1],
  ["the built-in theme", null, 1],
  ["a round theme", "2rem", 1],
] as const;

for (const style of STYLES)
  test(`${style}: what stands in a corner keeps clear of its curve`, async ({ page }) => {
    await inStyle(page, style, "light", SHEETS, BOXES);
    for (const [theme, radius] of THEMES)
      for (const direction of ["ltr", "rtl"]) {
        await page.evaluate(
          ([radius, direction]) => {
            document.documentElement.dir = direction!;
            document.documentElement.style.setProperty("--ab-theme-radius-box", radius);
          },
          [radius, direction] as const,
        );
        const all = await corners(page);
        expect(
          all
            .filter(({ side, left }) => left < side * LEFT - 0.5)
            .map(
              (c) =>
                `${c.box}, ${c.corner}: ${c.left.toFixed(1)} of ${c.side.toFixed(1)}px, radius ${c.radius.toFixed(1)}`,
            ),
          `${theme}, ${direction}`,
        ).toEqual([]);
        // At most 40px, or 48px where Clay draws squircles, which look less round.
        expect(Math.max(0, ...all.map((c) => c.radius)), theme).toBeLessThanOrEqual(style === "clay" ? 48 : 40);
      }
  });

test("the room and the limit are settings, and a padding you set yourself wins", async ({ page }) => {
  await inStyle(
    page,
    "jelly",
    "light",
    SHEETS,
    `<article class="card" data-box><div class="card-body">Orders</div></article><ul class="list"><li><span class="list-row">Copy</span></li></ul>`,
  );
  const look = (): Promise<string[]> =>
    page.evaluate(() => {
      const list = document.querySelector(".list")!;
      return [
        getComputedStyle(document.querySelector(".card-body")!).paddingTop,
        getComputedStyle(list).borderTopLeftRadius,
        getComputedStyle(list.querySelector(".list-row")!).paddingLeft,
      ];
    });
  const set = (selector: string, name: string, value: string): Promise<void> =>
    page.locator(selector).evaluate(
      (element, [name, value]) => {
        (element as HTMLElement).style.setProperty(name!, value!);
      },
      [name, value],
    );
  expect(await look()).toEqual(["20px", "40px", "26px"]);
  await set("html", "--ab-corner-max", "1.5rem");
  expect(await look()).toEqual(["20px", "24px", "16px"]);
  await set("html", "--ab-corner-room", "1");
  expect(await look()).toEqual(["24px", "24px", "24px"]);
  await set(".card", "--ab-card-padding", "4px");
  expect((await look())[0]).toBe("4px");
});

test("a list has as much more room over its first row as at its sides", async ({ page }) => {
  const row = `<li><a class="list-row" href="#row"><span class="list-leading">${icon}</span>Copy</a></li>`;
  const room = (): Promise<number[]> =>
    page.evaluate(() => {
      const list = document.querySelector(".list")!.getBoundingClientRect();
      const tiles = [...document.querySelectorAll(".list-leading")].map((tile) => tile.getBoundingClientRect());
      return [tiles[0]!.top - list.top, list.bottom - tiles.at(-1)!.bottom, tiles[0]!.left - list.left];
    });
  for (const style of STYLES) {
    await inStyle(page, style, "light", SHEETS, `<ul class="list" style="inline-size: 20rem">${row.repeat(3)}</ul>`);
    const [over, under, side] = await room();
    expect(over, style).toBeCloseTo(under!, 0);
    expect(over! / side!, style).toBeGreaterThan(0.55);
  }
});

test("no color of a Jelly list leaves sRGB, or Chrome paints yellow dots at its corners", async ({ page }) => {
  await inStyle(
    page,
    "jelly",
    "light",
    SHEETS,
    `<ul class="list"><li><a class="list-row" href="#row">Copy</a></li></ul>`,
  );
  const names = readdirSync("packages/css/dist/themes").flatMap((file) => /^(\w+)\.css$/.exec(file)?.[1] ?? []);
  for (const name of names) await page.addStyleTag({ url: `/packages/css/dist/themes/${name}.css` });
  const over = await page.evaluate((names) => {
    const list = document.querySelector(".list")!;
    const probe = document.body.appendChild(document.createElement("i"));
    return ["light", ...names].flatMap((name) => {
      document.documentElement.dataset["theme"] = name;
      const { boxShadow, backgroundColor, backgroundImage } = getComputedStyle(list);
      return (`${boxShadow} ${backgroundColor} ${backgroundImage}`.match(/\w+\([\d. /-]+\)/g) ?? []).flatMap(
        (color) => {
          probe.style.color = `color(from ${color} srgb r g b)`;
          const parts = getComputedStyle(probe)
            .color.match(/[\d.]+(?= |\))/g)!
            .map(Number);
          return Math.max(...parts) > 1.002 ? [`${name}: ${color}`] : [];
        },
      );
    });
  }, names);
  expect(over).toEqual([]);
});
