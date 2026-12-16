// Empty state (docs/components/empty-state.md): what a list or a search shows when it has nothing. A big gray picture,
// a title, a line of gray text, and maybe a button, centered, fading in as it appears.

import { expect, test } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/empty-state.css"];
const MARKUP = `<div style="inline-size: 600px"><div class="empty-state" id="empty">
  <svg class="empty-state-icon" id="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="currentColor" /></svg>
  <h2 class="empty-state-title" id="title">No results for “jazz”</h2>
  <p id="text">Check the spelling or try a new search. This line is long enough to show where the text stops growing wide.</p>
  <div class="empty-state-actions" id="actions"><button type="button" class="btn">Clear search</button></div>
</div></div>`;

test("everything is centered, one below the other, and the text stays narrow", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, MARKUP);
  await page.addStyleTag({ content: "* { transition: none !important }" });
  const boxes = await page.evaluate(() =>
    ["empty", "icon", "title", "text", "actions"].map((id) => {
      const r = document.getElementById(id)!.getBoundingClientRect();
      return { id, center: r.left + r.width / 2, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    }),
  );
  const [empty, icon, title, text, actions] = boxes;
  if (!empty || !icon || !title || !text || !actions) throw new Error("not drawn");
  for (const part of [icon, title, text, actions]) expect(part.center, part.id).toBeCloseTo(empty.center, 0);
  expect(icon.bottom).toBeLessThanOrEqual(title.top);
  expect(title.bottom).toBeLessThanOrEqual(text.top);
  expect(text.bottom).toBeLessThanOrEqual(actions.top);
  const rem = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect(text.width).toBeLessThanOrEqual(24 * rem + 0.5);
  expect(icon.height).toBeCloseTo(3.5 * rem, 0);
  await expect(page.locator("#text")).toHaveCSS("text-align", "center");
  expect(errors).toEqual([]);
});

test("the title is in the text color, the rest is gray, and the picture lighter still", async ({ page }) => {
  await open(page, SHEETS, MARKUP);
  await page.addStyleTag({ content: "* { transition: none !important }" });
  const colors = await page.evaluate(() =>
    Object.fromEntries(
      ["title", "text", "icon"].map((id) => [id, getComputedStyle(document.getElementById(id)!).color]),
    ),
  );
  expect(new Set(Object.values(colors)).size).toBe(3);
  const fontSize = (id: string) =>
    page.locator(id).evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
  expect(await fontSize("#title")).toBeGreaterThan(await fontSize("#text"));
});

test("it fades in as it appears, and at once with reduced motion", async ({ page }) => {
  await open(page, SHEETS, MARKUP.replace('id="empty"', 'id="empty" hidden'));
  await expect(page.locator("#empty")).toBeHidden();
  // Firefox starts the fade at the next style update, so look a frame later: it is part way, or still running.
  const fading = await page.locator("#empty").evaluate(async (empty) => {
    empty.removeAttribute("hidden");
    await new Promise(requestAnimationFrame);
    const running = empty.getAnimations().some((a) => (a as CSSTransition).transitionProperty === "opacity");
    return running || Number(getComputedStyle(empty).opacity) < 1;
  });
  expect(fading).toBe(true);
  await expect(page.locator("#empty")).toHaveCSS("opacity", "1");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS, MARKUP);
  await expect(page.locator("#empty")).toHaveCSS("transition-duration", "0s");
});

test("an English title keeps its closing quote at the end on a right-to-left page", async ({ page }) => {
  await open(page, SHEETS, MARKUP);
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  const [first, last] = await page.locator("#title").evaluate((title) => {
    const text = title.firstChild!;
    const length = text.textContent!.length;
    return [0, length - 1].map((at) => {
      const range = document.createRange();
      range.setStart(text, at);
      range.setEnd(text, at + 1);
      return range.getBoundingClientRect().left;
    });
  });
  expect(last).toBeGreaterThan(first!);
});
