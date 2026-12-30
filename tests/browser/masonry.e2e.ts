// Masonry (docs/components/masonry.md): each item is close under the one above it, in the same place where a browser with
// grid lanes would put it; items that come, go or are hidden make the others glide.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors, settled } from "./helpers.ts";

const SHEETS = [CSS.standard, "/packages/css/dist/components/masonry.css"];
const HEIGHTS = [60, 244, 118, 102, 206, 167, 126, 210, 90];
const item = (height: number, i: number, cls = ""): string =>
  `<li id="i${String(i)}" class="${cls}" style="block-size: ${String(height)}px">${String(i)}</li>`;

async function show(page: Page, items: string, cls = "", width = 632): Promise<void> {
  await open(
    page,
    SHEETS,
    `<ul class="masonry ${cls}" id="wall" style="--ab-masonry-size: 200px; --ab-masonry-gap: 16px; inline-size: ${String(width)}px">${items}</ul>`,
  );
  await page.evaluate(async () => {
    const { masonry } = await import("@abgin/ui/masonry");
    masonry.mount(document.querySelector<HTMLElement>("#wall") as HTMLElement);
  });
  // It measures in the next frame, and that can take a while on a busy computer. What changes before that doesn't glide.
  await expect(page.locator("#wall")).toHaveAttribute("style", /--ab-private-masonry-two/);
  await settled(page);
}
/** Every item that can be seen: its name, its distance from the side where the text starts, and from the top. */
const places = (page: Page): Promise<string[]> =>
  page.locator("#wall").evaluate((wall) => {
    const box = wall.getBoundingClientRect();
    const rtl = getComputedStyle(wall).direction === "rtl";
    return [...wall.children].flatMap((each) => {
      const { left, right, top, width } = each.getBoundingClientRect();
      const x = rtl ? box.right - right : left - box.left;
      return width ? [`${each.id} ${String(Math.round(x))} ${String(Math.round(top - box.top))}`] : [];
    });
  });

test("each item goes to the column with the most room, and nearly equal ones are taken in turn", async ({ page }) => {
  const errors = pageErrors(page);
  await show(page, HEIGHTS.map((height, i) => item(height, i)).join(""));
  const three = ["i0 0 0", "i1 216 0", "i2 432 0", "i3 0 76", "i4 432 134", "i5 0 194", "i6 216 260", "i7 432 356"];
  await expect.poll(() => places(page)).toEqual([...three, "i8 0 377"]);
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  await expect.poll(() => places(page), "the first one is at the right").toEqual([...three, "i8 0 377"]);

  // Two columns, then one, and nothing lies on anything else.
  await page.locator("#wall").evaluate((wall) => (wall.style.inlineSize = "420px"));
  await expect.poll(async () => (await places(page))[2]).toBe("i2 0 76");
  await page.locator("#wall").evaluate((wall) => (wall.style.inlineSize = "300px"));
  await expect.poll(async () => (await places(page))[2]).toBe("i2 0 336");
  await page.locator("#wall").evaluate((wall) => {
    wall.style.inlineSize = "632px";
    wall.classList.add("masonry-ordered");
  });
  await expect
    .poll(async () => (await places(page)).slice(3, 6), "strictly in turn")
    .toEqual(["i3 0 76", "i4 216 260", "i5 432 134"]);
  expect(errors).toEqual([]);
});

test("a wide item takes two columns or all of them, and one where there is only one", async ({ page }) => {
  await show(
    page,
    [item(60, 0), item(100, 1), item(80, 2, "masonry-two"), item(50, 3), item(40, 4, "masonry-full"), item(30, 5)].join(
      "",
    ),
  );
  await expect.poll(() => places(page)).toEqual(["i0 0 0", "i1 216 0", "i2 0 116", "i3 432 0", "i4 0 212", "i5 0 268"]);
  const width = (id: string): Promise<number> => page.locator(id).evaluate((each) => (each as HTMLElement).offsetWidth);
  expect([await width("#i2"), await width("#i4")]).toEqual([416, 632]);
  await page.locator("#wall").evaluate((wall) => (wall.style.inlineSize = "300px"));
  await expect.poll(() => places(page)).toEqual(["i0 0 0", "i1 0 76", "i2 0 192", "i3 0 288", "i4 0 354", "i5 0 410"]);
  expect(await width("#i2")).toBe(300);
});

test("items that come, go or are hidden make room, and the places survive a new drawing", async ({ page }) => {
  await show(page, HEIGHTS.map((height, i) => item(height, i)).join(""));
  const before = await places(page);
  // Counted as they begin: on a busy computer a glide can be over before the next look at the page.
  await page.locator("#wall").evaluate((wall) => {
    for (const item of wall.children) {
      const animate = item.animate.bind(item);
      item.animate = (...options) => {
        wall.setAttribute("data-glides", "");
        return animate(...options);
      };
    }
    for (const id of ["i1", "i4"]) wall.querySelector<HTMLElement>(`#${id}`)?.toggleAttribute("hidden", true);
  });
  await expect(page.locator("#wall"), "what stays glides").toHaveAttribute("data-glides");
  await settled(page);
  expect((await places(page)).slice(0, 4)).toEqual(["i0 0 0", "i2 216 0", "i3 432 0", "i5 0 76"]);

  // As it was, and then a framework that draws the page anew takes the styles of the script off.
  await page.locator("#wall").evaluate((wall) => {
    for (const each of wall.children) each.removeAttribute("hidden");
  });
  await expect.poll(async () => (await settled(page), places(page))).toEqual(before);
  await page.locator("#wall").evaluate((wall) => {
    for (const each of wall.children)
      each.setAttribute("style", `block-size: ${(each as HTMLElement).style.blockSize}`);
    wall.insertAdjacentHTML("beforeend", '<li id="new" style="block-size: 40px">new</li>');
  });
  await expect.poll(async () => (await settled(page), places(page))).toEqual([...before, "new 216 402"]);
});
