// Timeline (docs/components/timeline.md): events in order, each a dot on a line. aria-current="time" marks now; the
// events after it get hollow dots and a dashed line. A .timeline-icon takes the place of a dot. No script.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/timeline.css"];
const RELEASE = (extra = "", current = 3): string =>
  `<ol class="timeline ${extra}" id="timeline" aria-label="Release">${[
    ["July 1", "Notes written"],
    ["July 2", "Preview shared"],
    ["July 3", "In review"],
    ["July 8", "Publish"],
  ]
    .map(
      ([time, name], i) =>
        `<li${i + 1 === current ? ' aria-current="time"' : ""}><strong>${name}</strong><time>${time}</time><p>Words</p></li>`,
    )
    .join("")}</ol>`;

interface Event {
  dot: string;
  ring: string;
  line: string;
  lineImage: string;
}
const read = (page: Page): Promise<Event[]> =>
  page.locator("#timeline > li").evaluateAll((items) =>
    items.map((item) => {
      const dot = getComputedStyle(item, "::before");
      const line = getComputedStyle(item, "::after");
      return {
        dot: dot.backgroundColor,
        ring: dot.boxShadow,
        line: line.backgroundColor,
        lineImage: line.backgroundImage,
      };
    }),
  );

test("past events have full dots and a solid line, now has a ring, and what is to come is hollow and dashed", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, RELEASE());
  const [written, shared, review, publish] = await read(page);
  expect(written!.dot).toBe(shared!.dot);
  expect(written!.lineImage).toBe("none");
  expect(written!.ring).toBe("none");
  expect(review!.ring).not.toBe("none");
  // The line from now to what is still to come is dashed.
  expect(review!.lineImage).toContain("repeating-linear-gradient");
  expect(publish!.dot).not.toBe(review!.dot);
  // The last event has no line after it.
  expect(
    await page
      .locator("#timeline > li")
      .last()
      .evaluate((item) => getComputedStyle(item, "::after").content),
  ).toBe("none");
  expect(errors).toEqual([]);
});

test("the time shows first and small, the name in bold, and the words quiet", async ({ page }) => {
  await open(page, SHEETS, RELEASE());
  const first = page.locator("#timeline > li").first();
  const time = (await first.locator("time").boundingBox())!;
  const name = (await first.locator("strong").boundingBox())!;
  // The <time> is written after the name, but it shows above it.
  expect(time.y).toBeLessThan(name.y);
  expect(parseFloat(await first.locator("time").evaluate((t) => getComputedStyle(t).fontSize))).toBeLessThan(16);
  await expect(first.locator("strong")).toHaveCSS("font-weight", "600");
  const muted = await first.locator("time").evaluate((t) => getComputedStyle(t).color);
  await expect(first.locator("p")).toHaveCSS("color", muted);
  await expect(first.locator("p")).toHaveCSS("margin-block-end", "0px");
});

test("each dot sits on the first line, and the line runs down to the next dot", async ({ page }) => {
  await open(page, SHEETS, `<div style="inline-size: 360px">${RELEASE("timeline-success")}</div>`);
  const shape = await page.locator("#timeline > li").evaluateAll((items) =>
    items.slice(0, 2).map((item) => {
      const box = item.getBoundingClientRect();
      const dot = getComputedStyle(item, "::before");
      const line = getComputedStyle(item, "::after");
      const top = box.top + parseFloat(dot.insetBlockStart);
      return {
        dotTop: top,
        dotBottom: top + parseFloat(dot.height),
        dotCenter: box.left + parseFloat(dot.insetInlineStart) + parseFloat(dot.width) / 2,
        lineCenter: box.left + parseFloat(line.insetInlineStart) + parseFloat(line.width) / 2,
        lineTop: box.top + parseFloat(line.insetBlockStart),
        lineBottom: box.bottom - parseFloat(line.insetBlockEnd),
        firstLine: parseFloat(getComputedStyle(item).lineHeight),
        itemTop: box.top,
      };
    }),
  );
  const [one, two] = shape;
  // A 12 px dot in the middle of a 24 px first line.
  expect(one!.dotTop - one!.itemTop).toBeCloseTo((one!.firstLine - 12) / 2, 0);
  expect(one!.lineCenter).toBeCloseTo(one!.dotCenter, 0);
  // The line starts just under one dot and stops just above the next.
  expect(one!.lineTop).toBeGreaterThan(one!.dotBottom);
  expect(one!.lineBottom).toBeLessThan(two!.dotTop);
  expect(two!.dotTop - one!.lineBottom).toBeLessThan(10);
});

test("a color on the list colors every dot, and a color on one item only that one", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<ol class="timeline" id="timeline" aria-label="x"><li>One</li><li class="timeline-error">Two</li><li>Three</li></ol>
     <ol class="timeline timeline-success" id="colored" aria-label="y"><li>One</li></ol>`,
  );
  const [plain, error, after] = await read(page);
  expect(error!.dot).not.toBe(plain!.dot);
  expect(after!.dot).toBe(plain!.dot);
  const success = await page
    .locator("#colored > li")
    .evaluate((item) => getComputedStyle(item, "::before").backgroundColor);
  expect(success).not.toBe(plain!.dot);
  expect(success).not.toBe(error!.dot);
});

test("an icon takes the place of the dot, in the same column", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<ol class="timeline" id="timeline" aria-label="x">
      <li>One</li>
      <li class="timeline-success"><span class="timeline-icon" aria-hidden="true"><svg viewBox="0 0 24 24"></svg></span>Two</li>
    </ol>`,
  );
  const items = page.locator("#timeline > li");
  expect(await items.nth(1).evaluate((item) => getComputedStyle(item, "::before").content)).toBe("none");
  const icon = (await items.nth(1).locator(".timeline-icon").boundingBox())!;
  const dot = await items.nth(0).evaluate((item) => {
    const box = item.getBoundingClientRect();
    const before = getComputedStyle(item, "::before");
    return box.left + parseFloat(before.insetInlineStart) + parseFloat(before.width) / 2;
  });
  expect(icon.width).toBeCloseTo(28, 0);
  expect(icon.x + icon.width / 2).toBeCloseTo(dot, 0);
});

test("the sizes grow from xs to xl", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["xs", "sm", "md", "lg", "xl"]
      .map((size) => `<ol class="timeline timeline-${size}" aria-label="${size}"><li>One</li><li>Two</li></ol>`)
      .join(""),
  );
  const heights = await page
    .locator("ol")
    .evaluateAll((lists) => lists.map((list) => list.getBoundingClientRect().height));
  for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1]!);
});

test("right to left, the dots are on the right", async ({ page }) => {
  await open(page, SHEETS, `<div dir="rtl" style="inline-size: 360px">${RELEASE()}</div>`);
  const first = page.locator("#timeline > li").first();
  const item = (await first.boundingBox())!;
  const text = (await first.locator("strong").boundingBox())!;
  const dot = await first.evaluate((li) => {
    const box = li.getBoundingClientRect();
    const before = getComputedStyle(li, "::before");
    return box.right - parseFloat(before.insetInlineStart) - parseFloat(before.width) / 2;
  });
  expect(dot).toBeGreaterThan(item.x + item.width - 30);
  expect(text.x + text.width).toBeLessThan(dot);
});

test("the timeline meets automated accessibility checks", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<main>${RELEASE()}${RELEASE("timeline-error timeline-lg", 2).replace('id="timeline" aria-label="Release"', 'aria-label="Incident"')}</main>`,
  );
  const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
  expect(results.violations).toEqual([]);
});
