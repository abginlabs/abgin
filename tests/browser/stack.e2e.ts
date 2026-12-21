// Stack (docs/components/stack.md): things in a column, a row, or on top of each other, with even space between them.
// A spacer takes the room that is left. No script.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/stack.css"];
const boxes = (page: Page, selector: string): Promise<{ x: number; y: number; width: number; height: number }[]> =>
  page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );

test("a column puts things one under the other, 16 px apart (the group gap), as wide as the stack", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<div class="stack" id="stack" style="inline-size: 300px"><span>One</span><span>Two</span><span>Three</span></div>`,
  );
  const [one, two, three] = await boxes(page, "#stack > span");
  expect(two!.y - (one!.y + one!.height)).toBeCloseTo(16, 0);
  expect(three!.y - (two!.y + two!.height)).toBeCloseTo(16, 0);
  expect(one!.width).toBeCloseTo(300, 0);
  expect(errors).toEqual([]);
});

test("a row puts things side by side, centered on the line, and wraps when there isn't room", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="stack stack-horizontal" id="stack" style="inline-size: 300px">
      <span style="display: block; inline-size: 120px; block-size: 40px"></span>
      <span style="display: block; inline-size: 120px; block-size: 20px"></span>
      <span style="display: block; inline-size: 120px; block-size: 20px"></span>
    </div>`,
  );
  const [tall, short, wrapped] = await boxes(page, "#stack > span");
  expect(short!.x - (tall!.x + tall!.width)).toBeCloseTo(16, 0);
  // Centered on the line: the short one sits 10 px down from the top of the tall one.
  expect(short!.y - tall!.y).toBeCloseTo(10, 0);
  // The third doesn't fit, so it starts the next line.
  expect(wrapped!.x).toBeCloseTo(tall!.x, 0);
  expect(wrapped!.y).toBeGreaterThan(tall!.y + tall!.height);
});

test("a spacer takes the room that is left and pushes what follows to the far end", async ({ page }) => {
  for (const dir of ["ltr", "rtl"]) {
    await open(
      page,
      SHEETS,
      `<div dir="${dir}"><div class="stack stack-horizontal" id="stack" style="inline-size: 400px">
        <button type="button">Cancel</button><span class="stack-spacer"></span><button type="button" id="save">Save</button>
      </div></div>`,
    );
    const stack = (await page.locator("#stack").boundingBox())!;
    const save = (await page.locator("#save").boundingBox())!;
    if (dir === "ltr") expect(save.x + save.width).toBeCloseTo(stack.x + stack.width, 0);
    else expect(save.x).toBeCloseTo(stack.x, 0);
  }
});

test("layers put every child in the same place, the last one on top", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="stack stack-layered" id="stack" style="inline-size: 300px">
      <div id="picture" style="block-size: 160px; background: teal"></div>
      <p id="caption" style="margin: 0; align-self: end; background: white">Caption</p>
    </div>`,
  );
  const stack = (await page.locator("#stack").boundingBox())!;
  const picture = (await page.locator("#picture").boundingBox())!;
  const caption = (await page.locator("#caption").boundingBox())!;
  expect(stack.height).toBeCloseTo(160, 0);
  expect(picture.y).toBeCloseTo(stack.y, 0);
  expect(caption.y + caption.height).toBeCloseTo(stack.y + stack.height, 0);
  // The caption is on top where they overlap.
  const top = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.id,
    [caption.x + 10, caption.y + caption.height / 2],
  );
  expect(top).toBe("caption");
});

test("start, center, and end line things up across the stack", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["start", "center", "end"]
      .map(
        (where) =>
          `<div class="stack stack-${where}" id="${where}" style="inline-size: 300px"><span style="inline-size: 100px; display: block">x</span></div>`,
      )
      .join(""),
  );
  const x = async (id: string): Promise<number> => (await page.locator(`#${id} > span`).boundingBox())!.x;
  const left = (await page.locator("#start").boundingBox())!.x;
  expect((await x("start")) - left).toBeCloseTo(0, 0);
  expect((await x("center")) - left).toBeCloseTo(100, 0);
  expect((await x("end")) - left).toBeCloseTo(200, 0);
});

test("the sizes are the five named gaps, from 6 px to 64 px", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["xs", "sm", "md", "lg", "xl"]
      .map((size) => `<div class="stack stack-${size}"><span>x</span><span>y</span></div>`)
      .join(""),
  );
  const gaps = await page
    .locator(".stack")
    .evaluateAll((stacks) => stacks.map((stack) => parseFloat(getComputedStyle(stack).rowGap)));
  expect(gaps).toEqual([6, 8, 16, 32, 64]);
});

test("stacks meet automated accessibility checks", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<main><div class="stack"><h2>Plan</h2><div class="stack stack-horizontal"><button type="button">Cancel</button>
      <span class="stack-spacer"></span><button type="button">Save</button></div></div></main>`,
  );
  const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
  expect(results.violations).toEqual([]);
});
