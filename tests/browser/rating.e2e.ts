// Rating (docs/components/rating.md): stars to pick from, a fieldset of radio buttons, or stars that show a score, a
// meter. Picking needs no script: the chosen star and the ones before it fill, and a form sends the value.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/rating.css"];
const STARS = (attributes = "", checked = 0): string =>
  `<fieldset class="rating" id="rating" ${attributes}><legend>How was your stay?</legend>${[1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<input type="radio" name="stay" value="${n}" aria-label="${n} star${n > 1 ? "s" : ""}"${n === checked ? " checked" : ""}>`,
    )
    .join("")}</fieldset>`;

/** The fill of each star, from its ::before. */
const fills = (page: Page): Promise<string[]> =>
  page
    .locator("#rating input")
    .evaluateAll((stars) => stars.map((star) => getComputedStyle(star, "::before").backgroundColor));
const TRANSPARENT = "rgba(0, 0, 0, 0)";

test("a click fills that star and every star before it, and a form sends the value", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, `<form id="form">${STARS()}</form><p id="away">away</p>`);
  await page.addStyleTag({ content: "*, ::before, ::after { transition: none !important }" });
  expect(await fills(page)).toEqual(Array(5).fill(TRANSPARENT));

  await page.getByRole("radio", { name: "3 stars" }).click();
  // Over the legend, no star lights up.
  await page.getByText("How was your stay?").hover();
  await expect(page.getByRole("radio", { name: "3 stars" })).toBeChecked();
  const after = await fills(page);
  expect(after.slice(0, 3).every((fill) => fill !== TRANSPARENT)).toBe(true);
  expect(after.slice(3)).toEqual([TRANSPARENT, TRANSPARENT]);

  const sent = await page.locator("#form").evaluate((form) => [...new FormData(form as HTMLFormElement).entries()]);
  expect(sent).toEqual([["stay", "3"]]);
  expect(errors).toEqual([]);
});

test("gold by default, the color of a color class otherwise", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `${STARS("", 1)}
     <fieldset class="rating rating-warning" id="warning"><input type="radio" name="w" aria-label="1" checked></fieldset>
     <fieldset class="rating rating-primary" id="primary"><input type="radio" name="p" aria-label="1" checked></fieldset>`,
  );
  await page.addStyleTag({ content: "*, ::before, ::after { transition: none !important }" });
  const star = (selector: string): Promise<string> =>
    page.locator(`${selector} input:checked`).evaluate((star) => getComputedStyle(star, "::before").backgroundColor);
  expect(await star("#rating")).toBe(await star("#warning"));
  expect(await star("#rating")).not.toBe(await star("#primary"));
});

test("with a mouse, the stars up to the pointer light up before the click", async ({ page }) => {
  await open(page, SHEETS, STARS("", 1));
  await page.addStyleTag({ content: "*, ::before, ::after { transition: none !important }" });
  await page.getByRole("radio", { name: "4 stars" }).hover();
  const lit = await fills(page);
  expect(lit.slice(0, 4).every((fill) => fill !== TRANSPARENT)).toBe(true);
  expect(lit[4]).toBe(TRANSPARENT);
});

test("the arrow keys move along the stars and choose, and the ring goes around the star", async ({ page }) => {
  await open(page, SHEETS, STARS("", 2));
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "2 stars" })).toBeFocused();
  await expect(page.getByRole("radio", { name: "2 stars" })).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "3 stars" })).toBeChecked();
});

test("a star is wide enough to hit without gaps, and tall enough for a finger on a touch screen", async ({ page }) => {
  await open(page, SHEETS, STARS());
  const boxes = await page
    .locator("#rating input")
    .evaluateAll((stars) => stars.map((star) => star.getBoundingClientRect().toJSON() as DOMRect));
  for (const [i, box] of boxes.entries()) {
    expect(box.width).toBeCloseTo(28, 0);
    expect(box.height).toBeGreaterThanOrEqual(24);
    if (i) expect(box.left).toBeCloseTo(boxes[i - 1]!.right, 0);
  }
});

test("the sizes grow from xs to xl", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["xs", "sm", "md", "lg", "xl"]
      .map(
        (size) => `<fieldset class="rating rating-${size}" id="${size}"><input type="radio" aria-label="1"></fieldset>`,
      )
      .join(""),
  );
  const widths = await page
    .locator("fieldset")
    .evaluateAll((sets) => sets.map((set) => set.getBoundingClientRect().width));
  for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeGreaterThan(widths[i - 1]!);
});

test("right to left, the first star is on the right", async ({ page }) => {
  await open(page, SHEETS, `<div dir="rtl">${STARS("", 2)}</div>`);
  const one = await page.getByRole("radio", { name: "1 star", exact: true }).boundingBox();
  const two = await page.getByRole("radio", { name: "2 stars" }).boundingBox();
  expect(one!.x).toBeGreaterThan(two!.x);
});

test("a disabled rating fades and can't be picked", async ({ page }) => {
  await open(page, SHEETS, STARS("disabled", 2));
  await expect(page.locator("#rating")).toHaveCSS("opacity", /^0\.\d+$/);
  await page.getByRole("radio", { name: "4 stars" }).click({ force: true });
  await expect(page.getByRole("radio", { name: "2 stars" })).toBeChecked();
});

test("a meter shows a score as a row of stars and keeps its value for screen readers", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<meter class="rating" id="score" value="4.5" max="5" aria-label="Average rating">4.5 out of 5</meter>
     <meter class="rating rating-lg" id="large" value="1" max="5" aria-label="Score">1 out of 5</meter>`,
  );
  const score = page.locator("#score");
  await expect(score).toHaveAttribute("value", "4.5");
  expect(await score.evaluate((meter) => getComputedStyle(meter).maskImage)).toContain("svg");
  const size = await score.boundingBox();
  // Five stars of 24 px, each with 4 px of room, in a row as tall as one star.
  expect(size!.width).toBeCloseTo(140, 0);
  expect(size!.height).toBeCloseTo(24, 0);
  expect((await page.locator("#large").boundingBox())!.width).toBeGreaterThan(size!.width);
});

test("the stars meet automated accessibility checks", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<main>${STARS("", 3)}<meter class="rating" value="4.5" max="5" aria-label="Average rating">4.5 out of 5</meter></main>`,
  );
  const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
  expect(results.violations).toEqual([]);
});
