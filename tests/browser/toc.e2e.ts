// The contents list (docs/components/toc.md): it writes itself from the titles, marks the part that is read, and follows an
// article that changes.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const text = `<p style="block-size: 900px">Text</p>`;
const start = async (page: Page, dir = "ltr") => {
  await open(
    page,
    [CSS.all, "/packages/css/dist/components/toc.css", "/packages/css/dist/prose.css"],
    `<div dir="${dir}" style="display: grid; grid-template-columns: minmax(0, 1fr) 14rem">
      <article class="prose" id="story">
        <h2 id="ferry">The ferry</h2>${text}
        <h2>What to bring</h2><h3>Something warm</h3>${text}
        <h3>کتاب خوب</h3>${text}
        <div class="prose-exclude"><h2>A card</h2></div>
        <h2>What to bring</h2><p>The end.</p>
      </article>
      <nav class="toc toc-sticky" data-toc="story" aria-label="On this page"></nav>
    </div>`,
  );
  await page.evaluate(async () => {
    const { toc } = await import("@abgin/ui/toc");
    toc.mount(document.querySelector<HTMLElement>(".toc")!);
  });
};
const links = (page: Page) =>
  page
    .locator(".toc-part")
    .evaluateAll((all) =>
      all.map((a) => [a.textContent, decodeURIComponent((a as HTMLAnchorElement).hash), a.closest("ol ol") ? 2 : 1]),
    );

test("it writes itself from the titles, and again when they change", async ({ page }) => {
  const errors = pageErrors(page);
  await start(page);
  expect(await links(page)).toEqual([
    ["The ferry", "#ferry", 1],
    ["What to bring", "#what-to-bring", 1],
    ["Something warm", "#something-warm", 2],
    ["کتاب خوب", "#کتاب-خوب", 2],
    ["What to bring", "#what-to-bring-2", 1],
  ]);
  await page.locator("#ferry").evaluate((title) => {
    title.textContent = "The night ferry";
  });
  await expect(page.locator(".toc-part").first()).toHaveText("The night ferry");
  expect(errors).toEqual([]);
});

for (const dir of ["ltr", "rtl"])
  test(`the part that is read is marked, and the list stays in view (${dir})`, async ({ page }) => {
    await start(page, dir);
    const now = page.locator('.toc-part[aria-current="location"]');
    await expect(now).toHaveText("The ferry");
    await page.locator(".toc-part", { hasText: "کتاب خوب" }).click();
    await expect(now).toHaveText("کتاب خوب");
    await expect(now).toBeInViewport();
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await expect(now).toHaveText("What to bring");
    await expect(now).toHaveAttribute("href", "#what-to-bring-2");
  });
