// What several widgets share (docs/widgets/README.md, stack.md and tiny.md, @abgin/widgets): a link that covers a whole
// widget, whatever is drawn in it, several widgets in the place of one, and the tiny ones.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ABOUTS } from "../../packages/widgets/about/index.ts";
import { CIRCLES, linked, stack, STRIPS, TINY_COLORS } from "../../apps/playground/src/widget-extras.ts";
import { specimen, WIDGETS } from "../../apps/playground/src/widget-specimens.ts";
import { CSS, open, pageErrors } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const DIST = "/packages/widgets/dist";
const PARTS = [...new Set([...WIDGETS.flatMap((name) => ABOUTS[name].needs), "avatar", "carousel", "page-control"])];
const SHEETS = [
  ...PARTS.map((name) => `/packages/css/dist/components/${name}.css`),
  ...["base", "stack", "tiny"].map((name) => `${DIST}/${name}.css`),
  ...["glass", "clay", "jelly", "skeuo", "neumorphism"].map((name) => `${DIST}/materials/${name}.css`),
  ...WIDGETS.map((name) => `${DIST}/${name}.css`),
];

test("a link in the title covers the whole widget, and what people press in it stays theirs", async ({ page }) => {
  // Made of things to press from edge to edge: the days of a month, tiles, switches.
  const names = WIDGETS.filter((name) => !["month", "quick-actions", "switches"].includes(name));
  await open(
    page,
    [CSS.all, ...SHEETS],
    `<main style="display: flex; flex-wrap: wrap; gap: 1rem">${names.map((name) => `<div data-of="${name}" style="inline-size: 22rem">${linked(specimen(name, { size: "m" }))}</div>`).join("")}</main>`,
  );
  const missed = await page.locator("[data-of]").evaluateAll((all) =>
    all.flatMap((frame) => {
      const widget = frame.querySelector<HTMLElement>(".widget")!;
      widget.scrollIntoView({ block: "center", behavior: "instant" });
      const { left, top, width, height } = widget.getBoundingClientRect();
      const out: string[] = [];
      for (let x = 1; x < 10; x += 1)
        for (let y = 1; y < 10; y += 1) {
          const hit = document.elementFromPoint(left + (width * x) / 10, top + (height * y) / 10);
          if (!hit?.closest(".widget-title > a, button, input, label, select, a:not(.widget-title > a)"))
            out.push(`${frame.dataset["of"]!}: ${hit?.className.toString() ?? ""}`);
        }
      return [...new Set(out)];
    }),
  );
  expect(missed).toEqual([]);
});

/** A stack of three, as an app has it, with its two scripts. */
async function openStack(page: Page, dir: "ltr" | "rtl"): Promise<void> {
  const widgets = (["goal", "agenda", "weather"] as const).map((name) => linked(specimen(name, { size: "s" })));
  await open(
    page,
    [CSS.all, ...SHEETS],
    `<div dir="${dir}" style="inline-size: 12rem; margin: 6rem auto">${stack("day", "The day", "s", widgets)}</div>`,
  );
  await page.evaluate(async () => {
    const { pageControl } = await import("@abgin/ui/page-control");
    for (const dots of document.querySelectorAll<HTMLElement>(".page-control")) pageControl.mount(dots);
    const { start } = await import("@abgin/widgets");
    const { stack: pull } = await import("@abgin/widgets/stack");
    start(pull);
  });
}
/** The widget people see: the one in the middle of the stack. */
const shown = (page: Page): Promise<string | undefined> =>
  page.locator(".widget-stack").evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, top + height / 2)?.closest(".carousel-item")?.id;
  });

for (const dir of ["ltr", "rtl"] as const)
  test(`a stack goes on by its dots, its keys and a pull of the mouse (${dir})`, async ({ page }) => {
    const errors = pageErrors(page);
    await openStack(page, dir);
    const track = page.locator(".carousel-track");
    const lit = page.locator(".page-control-dot[aria-current]");
    const at = async (place: number): Promise<void> => {
      await expect.poll(() => shown(page)).toBe(`day-${String(place)}`);
      await expect(lit).toHaveAttribute("href", `#day-${String(place)}`);
      // It stands still, so the next step starts from here.
      await expect(page.locator(".widget-stack")).not.toHaveAttribute("data-pulled");
    };
    await at(1);
    // Nothing takes room below the widgets, such as a scroll bar.
    expect(await track.evaluate((el) => (el as HTMLElement).offsetHeight - el.clientHeight)).toBe(0);

    await page.locator(".page-control-dot").nth(2).click();
    await at(3);
    await page.locator(".page-control-dot").nth(0).click();
    await at(1);

    const onward = dir === "ltr" ? -1 : 1;
    const box = (await page.locator(".widget-stack").boundingBox())!;
    const pull = async (way: number): Promise<void> => {
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + way * box.width * 0.8, y, { steps: 8 });
      await page.mouse.up();
    };
    await pull(onward);
    await at(2);
    await pull(-onward);
    await at(1);
    // At the first one there is nothing before it.
    await pull(-onward);
    await at(1);
    // A pull is no press on the link under it.
    expect(new URL(page.url()).hash).not.toBe("#open");

    await track.focus();
    await page.keyboard.press(dir === "ltr" ? "ArrowRight" : "ArrowLeft");
    await at(2);
    expect(errors).toEqual([]);
  });

test("the tiny widgets hold their words, and they read in every style and color", async ({ page }) => {
  const all = [CIRCLES, STRIPS].flatMap((group) =>
    Object.entries(group).flatMap(([name, show]) =>
      [undefined, ...TINY_COLORS].map((color, i) =>
        show({ color }).replace("<article ", `<article id="${name}-${String(i)}" `),
      ),
    ),
  );
  const html = `<main style="display: flex; flex-wrap: wrap; gap: 1rem; padding: 1rem">${all.join("")}</main>`;
  for (const style of STYLES)
    for (const theme of THEMES) {
      await inStyle(page, style, theme, SHEETS, html);
      const cut = await page.locator(".widget").evaluateAll((widgets) =>
        widgets.flatMap((widget) => {
          const { left, right, top, bottom } = widget.getBoundingClientRect();
          return [...widget.querySelectorAll(".widget-strip .widget-title, .widget-value, .widget-note")].flatMap(
            (part) => {
              const words = document.createRange();
              words.selectNodeContents(part);
              const box = words.getBoundingClientRect();
              const fits =
                box.left >= left + 6 && box.right <= right - 6 && box.top >= top + 4 && box.bottom <= bottom - 4;
              return fits && part.scrollWidth <= part.clientWidth + 1 ? [] : [`${widget.id}: ${part.textContent}`];
            },
          );
        }),
      );
      expect(cut, `${style} ${theme}`).toEqual([]);
      const read = await wordContrast(
        page,
        ".widget-strip .widget-title, :is(.widget-circle, .widget-strip) :is(.widget-value, .widget-note)",
      );
      for (const [words, contrast] of Object.entries(read))
        expect(contrast, `${style} ${theme}: ${words}`).toBeGreaterThanOrEqual(4.5);
    }
  const { violations } = await new AxeBuilder({ page }).include("main").analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
});
