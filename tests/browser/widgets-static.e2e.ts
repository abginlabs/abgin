// The widgets that only show something (docs/widgets/README.md, @abgin/widgets): number, goal, list, agenda, service
// status and weather. Each fits its three sizes, shows whole rows only, says its meaning in words too, and stays
// readable in every style and color. The clock and the parent are in widgets.e2e.ts.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { SPECIMENS, type Look, type WidgetName } from "../../apps/playground/src/widget-specimens.ts";
import { CSS, open } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const DIST = "/packages/widgets/dist";
const NAMES = Object.keys(SPECIMENS) as WidgetName[];
const SHEETS = [
  ...["avatar", "badge", "list", "meter", "status"].map((name) => `/packages/css/dist/components/${name}.css`),
  `${DIST}/base.css`,
  ...["glass", "clay", "jelly", "skeuo", "neumorphism"].map((name) => `${DIST}/materials/${name}.css`),
  ...NAMES.map((name) => `${DIST}/${name}.css`),
];
const SIZES = ["s", "m", "l"] as const;
const WIDTH = { s: "10.25rem", m: "22rem", l: "22rem" } as const;
const placed = (name: WidgetName, look: Look): string =>
  `<div style="inline-size: ${WIDTH[look.size]}">${SPECIMENS[name](look)}</div>`;
const every = (look: Omit<Look, "size"> = {}): string =>
  `<main style="display: flex; flex-wrap: wrap; gap: 1rem">${NAMES.flatMap((name) => SIZES.map((size) => placed(name, { size, ...look }))).join("")}</main>`;

/** The rows a reader sees: all of a row inside the widget's own room for rows, or nothing of it. */
const rows = (widget: Locator): Promise<{ whole: number; cut: number }> =>
  widget.locator(".widget-rows").evaluate((list) => {
    const room = list.getBoundingClientRect();
    const count = { whole: 0, cut: 0 };
    for (const row of list.children) {
      const box = row.getBoundingClientRect();
      const across = Math.min(box.right, room.right) - Math.max(box.left, room.left);
      const down = Math.min(box.bottom, room.bottom) - Math.max(box.top, room.top);
      if (across < 1 || down < 1) continue;
      count[across > box.width - 1 && down > box.height - 1 ? "whole" : "cut"] += 1;
    }
    return count;
  });
const openAll = (page: Page, html: string): Promise<void> => open(page, [CSS.all, ...SHEETS], html);

test("fit their three sizes, in both directions", async ({ page }) => {
  await openAll(page, every());
  for (const direction of ["ltr", "rtl"]) {
    await page.evaluate((dir) => {
      document.documentElement.dir = dir;
    }, direction);
    const over = await page
      .locator(".widget-body")
      .evaluateAll((all) =>
        all
          .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
          .map((el) => el.parentElement!.className),
      );
    expect(over, direction).toEqual([]);
  }
});

test("show whole rows only, and more of them in a bigger widget", async ({ page }) => {
  await openAll(page, every());
  for (const name of ["number", "list", "agenda", "service-status", "weather"] as const) {
    const seen: number[] = [];
    for (const size of SIZES) {
      const widget = page.locator(`.widget-${name}.widget-${size}`);
      const { whole, cut } = await rows(widget);
      expect(cut, `${name} ${size}`).toBe(0);
      seen.push(whole);
    }
    // Large has the most. Medium can have fewer than small: its rows say more.
    expect(seen[2], name).toBeGreaterThan(Math.max(seen[0]!, seen[1]!));
  }
  // Small keeps what matters most: the next event, and no row for the ones with one value.
  expect(await rows(page.locator(".widget-agenda.widget-s"))).toEqual({ whole: 1, cut: 0 });
  expect(await rows(page.locator(".widget-number.widget-s"))).toEqual({ whole: 0, cut: 0 });
});

test("bring a row without room into view when the keyboard reaches it", async ({ page }) => {
  await openAll(page, placed("number", { size: "m" }));
  await page.locator(".widget-rows > li > span").evaluateAll((all) => {
    for (const name of all) name.innerHTML = `<a href="#x">${name.textContent}</a>`;
  });
  const widget = page.locator(".widget");
  const inside = (link: Locator): Promise<boolean> =>
    link.evaluate((el) => {
      const [box, room] = [el, el.closest(".widget-rows")!].map((part) => part.getBoundingClientRect());
      return box!.left >= room!.left - 1 && box!.right <= room!.right + 1 && box!.bottom <= room!.bottom + 1;
    });
  const last = widget.getByRole("link", { name: "Partners" });
  expect(await inside(last)).toBe(false);
  await last.focus();
  expect(await inside(last)).toBe(true);
});

test("the goal's ring follows the widget, or the size you give it", async ({ page }) => {
  await openAll(page, SIZES.map((size) => placed("goal", { size })).join(""));
  const width = async (size: string): Promise<number> =>
    (await page.locator(`.widget-${size} .meter`).boundingBox())!.width;
  expect(await width("m")).toBeGreaterThan(await width("s"));
  expect(await width("l")).toBeGreaterThan(await width("m"));
  await page.locator(".widget-l").evaluate((el) => {
    el.style.setProperty("--ab-goal-ring", "100px");
  });
  expect(await width("l")).toBeCloseTo(100, 0);
});

test("the weather takes the color of the sky, and yours wins", async ({ page }) => {
  const sky = (more: string): string => placed("weather", { size: "s", attributes: `data-theme="tint" ${more}` });
  await openAll(
    page,
    sky('data-sky="night"') +
      sky('data-sky="snow"') +
      sky('data-sky="night" style="--ab-widget-color: oklch(60% 0.2 20)"'),
  );
  const colors = await page
    .locator(".widget")
    .evaluateAll((all) => all.map((el) => getComputedStyle(el).getPropertyValue("--ab-widget-color")));
  expect(new Set(colors).size).toBe(3);
  expect(colors[2]).toMatch(/\.2 20\)$/);
});

test("your own color for a badge wins on a colored widget", async ({ page }) => {
  await openAll(
    page,
    `<style>.mine { color: oklch(20% 0 0); background-color: oklch(95% 0 0) }</style>${placed("number", { size: "m", color: "oklch(52% 0.18 262)" })}`,
  );
  const badge = page.locator(".badge");
  const look = (): Promise<string[]> =>
    badge.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  const ours = await look();
  await badge.evaluate((el) => {
    el.classList.add("mine");
  });
  expect(await look()).toEqual(["oklch(0.2 0 0)", "oklch(0.95 0 0)"]);
  expect(ours).not.toContain("oklch(0.2 0 0)");
});

test("show their shape while they load", async ({ page }) => {
  await openAll(page, every({ attributes: 'data-state="loading" aria-busy="true"' }));
  // No word but the title is seen.
  const words = await page.locator(".widget-body :is(p, b, time, span, small)").evaluateAll((all) =>
    all
      .filter((el) => el.children.length === 0 && el.textContent.trim() !== "" && el.checkVisibility())
      .filter((el) => {
        const { color } = getComputedStyle(el);
        const paint = document.createElement("canvas").getContext("2d")!;
        paint.fillStyle = color;
        paint.fillRect(0, 0, 1, 1);
        return paint.getImageData(0, 0, 1, 1).data[3] !== 0 && el.checkVisibility({ visibilityProperty: true });
      })
      .map((el) => el.textContent),
  );
  expect(words).toEqual([]);
  for (const title of await page.locator(".widget-title").all()) await expect(title).toBeVisible();
});

test("have no accessibility problems", async ({ page }) => {
  await openAll(page, every());
  const results = await new AxeBuilder({ page }).include("main").analyze();
  expect(results.violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
});

/** The page's look, and six colors around the circle, deep and light, plain and in both gradients. */
const LOOKS: readonly Look[] = [
  { size: "m" },
  ...[20, 85, 150, 210, 262, 320].map((hue, i): Look => {
    const color = `oklch(${String([52, 84, 60, 30][i % 4])}% 0.16 ${String(hue)})`;
    return { size: "m", color, turn: 60, ...(i % 3 ? { gradient: i % 3 === 1 ? "sweep" : "glow" } : {}) };
  }),
];
for (const style of STYLES)
  for (const theme of THEMES)
    test(`read in ${style}, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1500, height: 3400 });
      // Every widget once in its large size, each in another color.
      const cells = NAMES.flatMap((name, n) =>
        LOOKS.map((look, i) => placed(name, i === 1 + n ? { ...look, size: "l" } : look)),
      );
      const grid = "display: grid; grid-template-columns: repeat(4, 22rem); gap: 1rem; grid-auto-flow: dense";
      await inStyle(page, style, theme, SHEETS, `<div style="${grid}; align-items: start">${cells.join("")}</div>`);
      // The words that are seen: a row that found no room is out of the widget's rows.
      await page.locator(".widget").evaluateAll((all, count) => {
        all.forEach((widget, i) => {
          for (const el of widget.querySelectorAll<HTMLElement>("h3, p, b, time, span")) {
            const box = el.getBoundingClientRect();
            const room = (el.closest(".widget-rows") ?? widget).getBoundingClientRect();
            const seen = box.right < room.right + 1 && box.left > room.left - 1 && box.bottom < room.bottom + 1;
            if (el.children.length || !el.textContent.trim() || !box.width || !seen) continue;
            el.dataset["name"] =
              `${String(widget.classList.item(widget.classList.length - 1))} ${String(i % count)} ${el.textContent}`;
          }
        });
      }, LOOKS.length);
      const contrast = await wordContrast(page, ".widget [data-name]");
      expect(Object.keys(contrast).length).toBeGreaterThan(300);
      expect(Object.entries(contrast).filter(([, ratio]) => ratio < 4.5)).toEqual([]);
    });
