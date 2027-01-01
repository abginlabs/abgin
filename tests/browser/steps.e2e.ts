// Steps (docs/components/steps.md): where you are in a task of a few parts. aria-current="step" marks the current step;
// every step before it is done and shows a check, and the line to the next one fills. No classes on the items, no script.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/steps.css"];
const CHECKOUT = (extra = "", current = 3): string =>
  `<ol class="steps ${extra}" id="steps" aria-label="Checkout">${["Cart", "Shipping", "Payment", "Review"]
    .map((name, i) => `<li${i + 1 === current ? ' aria-current="step"' : ""}>${name}</li>`)
    .join("")}</ol>`;

interface Step {
  fill: string;
  mask: string;
  number: string;
  line: string;
}
const read = (page: Page): Promise<Step[]> =>
  page.locator("#steps > li").evaluateAll((items) =>
    items.map((item) => {
      const marker = getComputedStyle(item, "::before");
      return {
        fill: marker.backgroundColor,
        mask: marker.maskImage,
        number: marker.content,
        line: getComputedStyle(item, "::after").backgroundColor,
      };
    }),
  );

test("steps before the current one show a check, the current one its color, and the rest wait in gray", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, CHECKOUT());
  await page.addStyleTag({ content: "*, ::before, ::after { transition: none !important }" });
  const [cart, shipping, payment, review] = await read(page);
  // Done: a filled circle with a check cut out of it, and a filled line to the next step.
  expect(cart!.mask).toContain("svg");
  expect(shipping!.mask).toContain("svg");
  expect(cart!.fill).toBe(payment!.fill);
  expect(cart!.line).toBe(payment!.fill);
  // Current: the color, with its number.
  expect(payment!.mask).toBe("none");
  expect(payment!.number).toBe("counter(ab-step)");
  expect(payment!.line).not.toBe(payment!.fill);
  // To come: no fill of the color, no check.
  expect(review!.fill).not.toBe(payment!.fill);
  expect(review!.mask).toBe("none");
  await expect(page.locator("#steps > li").nth(2)).toHaveCSS("font-weight", "600");
  expect(errors).toEqual([]);
});

test("moving aria-current moves the steps along", async ({ page }) => {
  await open(page, SHEETS, CHECKOUT("", 1));
  await page.addStyleTag({ content: "*, ::before, ::after { transition: none !important }" });
  expect((await read(page))[1]!.mask).toBe("none");
  await page.locator("#steps > li").evaluateAll((items) => {
    items[0]!.removeAttribute("aria-current");
    items[2]!.setAttribute("aria-current", "step");
  });
  const steps = await read(page);
  expect(steps[0]!.mask).toContain("svg");
  expect(steps[1]!.mask).toContain("svg");
  expect(steps[2]!.mask).toBe("none");
});

test("side by side, each line runs from one circle to the next", async ({ page }) => {
  await open(page, SHEETS, `<div style="inline-size: 400px">${CHECKOUT()}</div>`);
  const lines = await page.locator("#steps > li").evaluateAll((items) =>
    items.map((item) => {
      const box = item.getBoundingClientRect();
      const line = getComputedStyle(item, "::after");
      return {
        center: box.left + box.width / 2,
        width: box.width,
        start: parseFloat(line.insetInlineStart),
        content: line.content,
      };
    }),
  );
  // Four equal columns; the line starts past the circle (14 px) and a small gap.
  for (const step of lines) expect(step.width).toBeCloseTo(100, 0);
  expect(lines[0]!.start).toBeCloseTo(50 + 14 + 6, 0);
  expect(lines[3]!.content).toBe("none");
});

test("stacked, the circles line up on the start side and the line goes down", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<ol class="steps steps-vertical" id="steps" aria-label="Order">
      <li>Ordered<small>Dec 2</small></li><li aria-current="step">On its way<small>Arrives Friday</small></li><li>Delivered</li></ol>`,
  );
  const items = page.locator("#steps > li");
  const first = (await items.nth(0).boundingBox())!;
  const second = (await items.nth(1).boundingBox())!;
  expect(second.y).toBeGreaterThan(first.y + first.height - 1);
  expect(second.x).toBeCloseTo(first.x, 0);
  const line = await items.nth(0).evaluate((item) => {
    const after = getComputedStyle(item, "::after");
    return { width: parseFloat(after.width), height: parseFloat(after.height) };
  });
  expect(line.width).toBe(2);
  expect(line.height).toBeGreaterThan(10);
  // The note sits under the name, in a smaller, muted size.
  await expect(items.nth(0).locator("small")).toHaveCSS("display", "block");
});

test("a link or a button covers the whole step, circle included", async ({ page, browserName }) => {
  await open(
    page,
    SHEETS,
    `<ol class="steps" id="steps" aria-label="Setup"><li><a href="#account">Account</a></li><li><button type="button" onclick="this.ariaPressed = 'true'">Address</button></li><li aria-current="step">Profile</li></ol>`,
  );
  // Safari leaves links out of the Tab order, so there the link takes the focus from script.
  if (browserName === "webkit") await page.getByRole("link", { name: "Account" }).focus();
  else await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Account" })).toBeFocused();
  await expect(page.getByRole("link", { name: "Account" })).toHaveCSS("outline-style", "solid");
  const step = (await page.locator("#steps > li").first().boundingBox())!;
  // The top of the step is the circle, above the name.
  await page.mouse.click(step.x + step.width / 2, step.y + 8);
  await expect(page).toHaveURL(/#account$/);
  // A button does the same, and looks like the link.
  const button = page.getByRole("button", { name: "Address" });
  const second = (await page.locator("#steps > li").nth(1).boundingBox())!;
  await page.mouse.click(second.x + second.width / 2, second.y + 8);
  await expect(button).toHaveAttribute("aria-pressed", "true");
  for (const [name, value] of Object.entries({ "border-width": "0px", padding: "0px", "text-align": "center" }))
    await expect(button).toHaveCSS(name, value);
});

test("the sizes grow from xs to xl", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["xs", "sm", "md", "lg", "xl"]
      .map((size) => `<ol class="steps steps-${size}" aria-label="${size}"><li>One</li><li>Two</li></ol>`)
      .join(""),
  );
  const heights = await page
    .locator("ol")
    .evaluateAll((lists) => lists.map((list) => list.getBoundingClientRect().height));
  for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1]!);
});

test("right to left, the first step is on the right", async ({ page }) => {
  await open(page, SHEETS, `<div dir="rtl">${CHECKOUT()}</div>`);
  const items = page.locator("#steps > li");
  expect((await items.nth(0).boundingBox())!.x).toBeGreaterThan((await items.nth(1).boundingBox())!.x);
});

test("the steps meet automated accessibility checks", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<main>${CHECKOUT()}${CHECKOUT("steps-vertical steps-success", 2).replace('id="steps"', "")}</main>`,
  );
  const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
  expect(results.violations).toEqual([]);
});
