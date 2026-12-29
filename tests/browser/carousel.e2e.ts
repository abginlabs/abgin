// Carousel (docs/components/carousel.md): a row of items that scrolls sideways and stops at each one. @abgin/ui/carousel
// shows the previous and next buttons and makes them glide a page at a time.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors, pointsTo } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/carousel.css"];

/** A carousel 600 px wide of `count` items, each 100 px tall. */
const CAROUSEL = (count = 4, extra = "", css = ""): string =>
  `<style>body { margin: 0; padding: 20px } #c { inline-size: 600px; ${css} } .carousel-item { block-size: 100px; background: #ddd }</style>
   <section class="carousel ${extra}" id="c" aria-roledescription="carousel" aria-label="Featured">
     <div class="carousel-track" id="track" tabindex="0">
       ${Array.from({ length: count }, (_, i) => `<div class="carousel-item" id="item-${String(i + 1)}" role="group" aria-roledescription="slide" aria-label="${String(i + 1)} of ${String(count)}">${String(i + 1)}</div>`).join("")}
     </div>
     <button class="btn btn-soft btn-circle carousel-previous" id="previous" type="button" aria-label="Previous"></button>
     <button class="btn btn-soft btn-circle carousel-next" id="next" type="button" aria-label="Next"></button>
   </section>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { carousel } = await import("@abgin/ui/carousel");
    carousel.mount(document.getElementById("c")!);
  });
const scrolled = (page: Page): Promise<number> =>
  page.locator("#track").evaluate((track) => Math.round(track.scrollLeft));
const opacity = (page: Page, id: string): Promise<string> =>
  page.locator(`#${id}`).evaluate((button) => getComputedStyle(button).opacity);

test("each item fills the track and stops at its start, and without the script there are no buttons", async ({
  page,
}) => {
  await open(page, SHEETS, CAROUSEL());
  const track = page.locator("#track");
  expect(await page.locator("#item-1").evaluate((item) => item.getBoundingClientRect().width)).toBe(600);
  expect(await track.evaluate((t) => getComputedStyle(t).scrollSnapType)).toBe("x mandatory");
  expect(await page.locator("#item-1").evaluate((item) => getComputedStyle(item).scrollSnapAlign)).toBe("start");
  await expect(page.locator("#previous")).toBeHidden();
  await expect(page.locator("#next")).toBeHidden();
  // A scroll that ends between two items settles on one of them.
  await track.evaluate((t) => {
    t.scrollLeft = 400;
  });
  await expect.poll(() => scrolled(page)).toBe(616);
});

test("--ab-carousel-size lets the next item peek in, and the inset keeps items off the edge", async ({ page }) => {
  await open(
    page,
    SHEETS,
    CAROUSEL(6, "", "--ab-carousel-size: 50%; --ab-carousel-inset: 20px; --ab-carousel-gap: 10px"),
  );
  const first = await page.locator("#item-1").evaluate((item) => {
    const own = item.getBoundingClientRect();
    const track = item.parentElement!.getBoundingClientRect();
    return { width: own.width, from: own.left - track.left };
  });
  // Half of the track inside its insets.
  expect(first).toEqual({ width: 280, from: 20 });
  // Items stop the inset away from the edge too.
  await page.locator("#track").evaluate((t) => {
    t.scrollLeft = 270;
  });
  await expect.poll(() => scrolled(page)).toBe(290);
});

test("carousel-center stops each item in the middle, with its neighbors showing", async ({ page }) => {
  await open(page, SHEETS, CAROUSEL(4, "carousel-center"));
  expect(await page.locator("#item-1").evaluate((item) => item.getBoundingClientRect().width)).toBe(480);
  await page.locator("#track").evaluate((t) => {
    t.scrollLeft = 420;
  });
  // Item 2 starts at 496 and is 480 wide, so its middle lines up with the middle of the track at 436.
  await expect.poll(() => scrolled(page)).toBe(436);
});

test("next and previous glide a page, and the one that can go no further fades out", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, CAROUSEL(3));
  await mount(page);
  const c = page.locator("#c");
  await expect(c).toHaveAttribute("data-abgin-carousel", "");
  await expect(page.locator("#previous")).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator("#next")).toHaveAttribute("aria-disabled", "false");
  // The buttons show while the pointer is over the carousel.
  expect(await opacity(page, "next")).toBe("0");
  await page.locator("#track").hover();
  await expect.poll(() => opacity(page, "next")).toBe("1");
  expect(await opacity(page, "previous")).toBe("0");

  await page.locator("#next").click();
  await expect.poll(() => scrolled(page)).toBe(616);
  await expect(page.locator("#previous")).toHaveAttribute("aria-disabled", "false");
  await expect.poll(() => opacity(page, "previous")).toBe("1");
  await page.locator("#next").click();
  await expect.poll(() => scrolled(page)).toBe(1232);
  await expect(page.locator("#next")).toHaveAttribute("aria-disabled", "true");
  await expect.poll(() => opacity(page, "next")).toBe("0");
  await page.locator("#previous").click();
  await expect.poll(() => scrolled(page)).toBe(616);
  expect(errors).toEqual([]);
});

test("the row has room for the shadows of its items, and takes no space for it", async ({ page }) => {
  await open(page, SHEETS, `${CAROUSEL(3)}<p id="after">After</p>`);
  await mount(page);
  const box = await page.locator("#track").evaluate((track) => {
    const { top, bottom } = track.getBoundingClientRect();
    const item = track.firstElementChild!.getBoundingClientRect();
    const around = track.parentElement!.getBoundingClientRect();
    return { over: item.top - top, under: bottom - item.bottom, taller: around.height - item.height };
  });
  expect(box.over).toBeCloseTo(12, 0);
  expect(box.under).toBeCloseTo(40, 0);
  expect(box.taller).toBeCloseTo(0, 0);
});

test("buttons beside a title always show, and the one that can go no further dims", async ({ page }) => {
  await open(
    page,
    SHEETS,
    CAROUSEL(3)
      .replace(
        '<div class="carousel-track"',
        '<h2 id="title">Featured <span id="buttons"></span></h2><div class="carousel-track"',
      )
      .replace(/<button[^]*<\/button>\s*<button[^]*<\/button>/, ""),
  );
  await page.locator("#buttons").evaluate((place) => {
    place.innerHTML =
      '<button class="btn btn-soft btn-circle carousel-previous" id="previous" type="button" aria-label="Previous"></button>' +
      '<button class="btn btn-soft btn-circle carousel-next" id="next" type="button" aria-label="Next"></button>';
  });
  await mount(page);
  // No pointer over the carousel, and still they show.
  await expect(page.locator("#next")).toBeVisible();
  expect(await opacity(page, "next")).toBe("1");
  expect(await opacity(page, "previous")).toBe("0.5");
  await page.locator("#next").click();
  await expect.poll(() => scrolled(page)).toBe(616);
  await expect.poll(() => opacity(page, "previous")).toBe("1");
});

test("two quick presses go two pages", async ({ page }) => {
  await open(page, SHEETS, CAROUSEL(4));
  await mount(page);
  await page.locator("#track").hover();
  await page.locator("#next").click();
  await page.locator("#next").click();
  await expect.poll(() => scrolled(page)).toBe(1232);
});

test("next brings the item that peeks in to the start of a shelf, and previous goes back as many as fit", async ({
  page,
}) => {
  // Three items and a half: 160 px wide, 10 px apart, in 600 px.
  await open(page, SHEETS, CAROUSEL(8, "", "--ab-carousel-size: 160px; --ab-carousel-gap: 10px"));
  await mount(page);
  await page.locator("#track").hover();
  await page.locator("#next").click();
  // Item 4 starts at 510.
  await expect.poll(() => scrolled(page)).toBe(510);
  await page.locator("#next").click();
  // Items 4 to 6 showed whole; item 7 starts at 1020, beyond the last offset of 750.
  await expect.poll(() => scrolled(page)).toBe(750);
  await expect(page.locator("#next")).toHaveAttribute("aria-disabled", "true");
  await page.locator("#previous").click();
  // Back from 750, item 6 is the first that shows whole. Items 3 to 5 fit before it, so item 3 comes first.
  await expect.poll(() => scrolled(page)).toBe(340);
});

test("with every item in view there is nowhere to go, so there are no buttons", async ({ page }) => {
  await open(page, SHEETS, CAROUSEL(2, "", "--ab-carousel-size: 200px"));
  await mount(page);
  await expect(page.locator("#c")).toHaveAttribute("data-abgin-carousel", "fits");
  await page.locator("#track").hover();
  await expect(page.locator("#next")).toBeHidden();
  // More items come in: the buttons come back.
  await page.locator("#track").evaluate((track) => {
    for (let i = 0; i < 3; i++) {
      const item = document.createElement("div");
      item.className = "carousel-item";
      track.append(item);
    }
  });
  await expect(page.locator("#c")).toHaveAttribute("data-abgin-carousel", "");
  await expect(page.locator("#next")).toBeVisible();
});

test("the keyboard shows the buttons, and they keep their place in the Tab order at the ends", async ({ page }) => {
  await open(page, SHEETS, `<button id="before">Before</button>${CAROUSEL(2)}`);
  await mount(page);
  await page.locator("#before").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#track")).toBeFocused();
  await expect.poll(() => opacity(page, "next")).toBe("1");
  // The previous button can't go back, but Tab still reaches it, dimmed.
  await page.keyboard.press("Tab");
  await expect(page.locator("#previous")).toBeFocused();
  await expect.poll(() => opacity(page, "previous")).toBe("0.5");
  await page.keyboard.press("Tab");
  await expect(page.locator("#next")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => scrolled(page)).toBe(616);
  await expect(page.locator("#next")).toHaveAttribute("aria-disabled", "true");
  // Pressing it again does nothing, and the focus stays.
  await page.keyboard.press("Enter");
  await expect(page.locator("#next")).toBeFocused();
  expect(await scrolled(page)).toBe(616);
});

test("reduced motion jumps a page at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS, CAROUSEL(3));
  await mount(page);
  await page.locator("#track").hover();
  await page.locator("#next").click();
  expect(await scrolled(page)).toBe(616);
});

test("right to left, the row runs left, the previous button sits at the right, and the chevrons turn", async ({
  page,
}) => {
  await open(page, SHEETS, `<div dir="rtl" lang="fa">${CAROUSEL(3)}</div>`);
  await mount(page);
  await page.locator("#track").hover();
  const previous = (await page.locator("#previous").boundingBox())!;
  const next = (await page.locator("#next").boundingBox())!;
  expect(previous.x).toBeGreaterThan(next.x);
  // Where each chevron points on the screen: the one back to the right, the one on to the left.
  expect(await pointsTo(page.locator("#previous"))).toBe(0);
  expect(await pointsTo(page.locator("#next"))).toBe(180);
  await page.locator("#next").click();
  await expect.poll(() => scrolled(page)).toBe(-616);
  await expect(page.locator("#previous")).toHaveAttribute("aria-disabled", "false");
});

test("unmounting leaves the carousel as it was", async ({ page }) => {
  await open(page, SHEETS, CAROUSEL(3));
  await mount(page);
  await page.evaluate(async () => {
    const { carousel } = await import("@abgin/ui/carousel");
    carousel.unmount(document.getElementById("c")!);
  });
  await expect(page.locator("#c")).not.toHaveAttribute("data-abgin-carousel");
  await expect(page.locator("#next")).not.toHaveAttribute("aria-disabled");
  await expect(page.locator("#next")).toBeHidden();
});

test("the example's page control follows the carousel", async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto("/tests/browser/.generated/navigation.html");
  const carousel = page.locator("#carousel");
  await expect(carousel).toHaveAccessibleName("Highlights");
  await carousel.hover();
  await carousel.getByRole("button", { name: "Next highlight" }).click();
  await expect(page.getByRole("link", { name: "Highlight 2 of 3" })).toHaveAttribute("aria-current", "true");
  expect(errors).toEqual([]);
});

test("forced colors give the buttons an edge", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Playwright emulates forced colors in Chromium");
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, SHEETS, CAROUSEL(3));
  await mount(page);
  expect(await page.locator("#next").evaluate((button) => getComputedStyle(button).borderTopStyle)).toBe("solid");
});

for (const design of ["standard", "glass"] as const)
  for (const theme of ["light", "dark"] as const)
    test(`carousel meets automated accessibility checks (${design}, ${theme})`, async ({ page }) => {
      await open(page, SHEETS);
      await page.evaluate(
        ([design, theme]) => {
          Object.assign(document.documentElement.dataset, { design, theme });
        },
        [design, theme] as const,
      );
      await page.evaluate((html) => {
        document.body.innerHTML = `<main>${html}</main>`;
      }, CAROUSEL(3));
      await mount(page);
      await page.locator("#track").hover();
      await page.locator("#next").click();
      await expect.poll(() => opacity(page, "previous")).toBe("1");
      const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
      expect(results.violations).toEqual([]);
    });
