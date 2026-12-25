// Icons, checks and big letters in a color can be seen on the page: at least 3:1 (WCAG 1.4.11 and 1.4.3), in every style,
// light and dark. A light amber and a gray as light as the page take some of the page's ink for it (--ab-style-mark-ink).
// And small places where words broke in two or stood too close to an edge.

import { expect, test } from "@playwright/test";
import { CSS, open } from "./helpers.ts";
import { STYLES, THEMES, inStyle, wordContrast } from "./readable.ts";

const COLORS = ["primary", "secondary", "accent", "info", "success", "warning", "error", "neutral"];
const own = (...names: string[]): string[] => names.map((name) => `/packages/css/dist/components/${name}.css`);

const MARKS = `<main style="display: grid; gap: 1.5rem; padding: 2rem">
  <p>${COLORS.map((c) => `<svg class="icon icon-xl icon-${c} mark" data-name="icon ${c}" viewBox="0 0 24 24"></svg>`).join(" ")}</p>
  <p>${COLORS.map((c) => `<span class="display-text display-text-xs display-text-${c} mark" data-name="text ${c}">9</span>`).join(" ")}</p>
  <ol class="timeline">${COLORS.map((c) => `<li class="timeline-${c}"><span class="timeline-icon"><svg class="icon mark" data-name="timeline ${c}" viewBox="0 0 24 24"></svg></span>${c}</li>`).join("")}</ol>
  <ul class="list"><li><label class="list-item"><span class="list-content">Dark</span><input class="list-check mark" data-name="list check" type="radio" checked></label></li></ul>
</main>`;

for (const style of STYLES)
  test(`${style}: colored icons, checks and big letters can be seen`, async ({ page }) => {
    for (const theme of THEMES) {
      await inStyle(page, style, theme, own("icon", "display-text", "timeline", "list"), MARKS);
      const low = Object.entries(await wordContrast(page, ".mark")).filter(([, contrast]) => contrast < 3);
      expect(low, theme).toEqual([]);
    }
  });

test("a button beside a field keeps its words on one line", async ({ page }) => {
  const line = (words: string): string => `<button class="btn join-item">${words}</button>`;
  for (const style of STYLES) {
    await inStyle(
      page,
      style,
      "light",
      [],
      `<main style="padding: 2rem"><div style="inline-size: 17rem"><div class="join"><input class="input join-item" aria-label="Email">${line("Send me the code")}</div></div>
       ${line("Send me the code").replace(" join-item", "")}</main>`,
    );
    const [joined, alone] = await page
      .locator(".btn")
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().height));
    expect(joined, style).toBeCloseTo(alone!, 0);
    const [group, field] = await page
      .locator(".join, .input")
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().width));
    expect(group, style).toBeLessThanOrEqual(272.5);
    expect(field, style).toBeGreaterThan(60);
  }
});

test("short words stay beside their control in a row, and long ones break beside it", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<main style="padding: 1rem; inline-size: 20rem"><div style="display: flex; gap: 1rem">
      <label class="field-inline"><input type="checkbox" class="checkbox"><span class="field-label">Mail</span></label>
      <label class="field-inline"><input type="radio" class="radio"><span class="field-label">Push</span></label></div>
      <label class="field-inline"><input type="checkbox" class="checkbox"><span class="field-label">A sentence that needs more than one line beside its box</span></label></main>`,
  );
  const beside = await page.locator(".field-inline").evaluateAll((all) =>
    all.map((el) => {
      const [control, words] = [...el.children].map((child) => child.getBoundingClientRect());
      return words!.left >= control!.right && words!.top < control!.bottom;
    }),
  );
  expect(beside).toEqual([true, true, true]);
});

test("a row of filters starts where the text around it does", async ({ page }) => {
  await open(
    page,
    [CSS.all, ...own("chip")],
    `<main style="padding: 1rem"><p>Show</p><div class="chip-filter"><label class="chip"><input type="radio" name="f" checked>All</label></div></main>`,
  );
  const [words, chip] = await page
    .locator("p, .chip")
    .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().left));
  expect(chip).toBeCloseTo(words!, 1);
});

test("a code of eight characters fits on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await open(
    page,
    [CSS.all, ...own("code-entry")],
    `<main style="padding: 1rem"><div class="code-entry"><input maxlength="8" value="123" aria-label="Code"></div></main>`,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("a form in a dropdown keeps clear of the edge, and a shortcut in a menu stands at the end", async ({ page }) => {
  await open(
    page,
    [CSS.all, ...own("kbd")],
    `<main style="padding: 2rem"><div class="dropdown-menu" id="form"><form><input class="input" aria-label="Name"></form></div>
     <ul class="menu" style="inline-size: 15rem"><li><button class="menu-item">Copy <kbd class="kbd">C</kbd></button></li></ul></main>`,
  );
  const room = await page.evaluate(() => {
    const at = (selector: string): DOMRect => document.querySelector(selector)!.getBoundingClientRect();
    const item = document.querySelector(".menu-item")!;
    return {
      form: at(".input").left - at("#form").left,
      key: at(".menu-item").right - at(".kbd").right - Number.parseFloat(getComputedStyle(item).paddingInlineEnd),
    };
  });
  expect(room.form).toBeGreaterThanOrEqual(16);
  expect(room.key).toBeCloseTo(0, 0);
});
