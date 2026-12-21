// Color well (docs/components/color-well.md): a color input drawn as a round well, with a rainbow ring around the color
// picked in it and a clear gap between the two; and radio buttons drawn as swatches, the chosen one with a ring in its
// own color. No script.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/color-well.css"];
const SWATCHES = (extra = ""): string =>
  `<fieldset class="color-well-group ${extra}" id="group"><legend>Tag color</legend>
    <input class="color-well color-well-primary" type="radio" name="tag" value="blue" aria-label="Blue" checked>
    <input class="color-well" type="radio" name="tag" value="rose" aria-label="Rose" style="--ab-color-well-color: rgb(229, 72, 77)">
    <input class="color-well" type="radio" name="tag" value="gray" aria-label="Gray">
  </fieldset>`;

type Pixel = [number, number, number];

/** The colors of the screen at the given points of an element, one screen pixel for each CSS pixel. */
async function pixels(page: Page, selector: string, points: readonly [number, number][]): Promise<Pixel[]> {
  const box = (await page.locator(selector).boundingBox())!;
  const png = await page.screenshot({ clip: box, animations: "disabled", scale: "css" });
  return page.evaluate(
    async ([base64, points]) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
      // Playwright's WebKit on Windows has no OffscreenCanvas.
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      return points.map(([x, y]) => Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3)) as Pixel);
    },
    [png.toString("base64"), points] as const,
  );
}

const near = (a: Pixel, b: Pixel, by = 12): boolean => a.every((v, i) => Math.abs(v - b[i]!) <= by);

/** Playwright's WebKit on Windows has no color input at all: it makes a text field instead. Safari has one. */
const colorInputs = (page: Page): Promise<boolean> =>
  page.evaluate(() => Object.assign(document.createElement("input"), { type: "color" }).type === "color");

test("a well shows the picked color inside a rainbow ring, with a clear gap between them", async ({
  page,
  browserName,
}) => {
  const errors = pageErrors(page);
  await open(page, SHEETS);
  test.skip(!(await colorInputs(page)), "This browser has no color input");
  // A 48 px well: a ring of 4.8 px, then a gap of 3 px. The page is magenta; the surface token, which only Firefox
  // paints in the gap, is cyan.
  await open(
    page,
    SHEETS,
    `<div style="padding: 1rem; background: rgb(255, 0, 255)">
       <input class="color-well color-well-xl" type="color" value="#ffcc00" aria-label="Highlight color" id="well"
         style="--ab-color-well-surface: rgb(0, 255, 255)">
     </div>`,
  );
  const [center, top, right, bottom, left, gap] = await pixels(page, "#well", [
    [24, 24],
    [24, 2],
    [46, 24],
    [24, 46],
    [2, 24],
    [24, 6],
  ]);
  expect(near(center!, [255, 204, 0])).toBe(true);
  // The ring goes through the hues: its four sides differ from each other and from the page.
  const sides = [top!, right!, bottom!, left!];
  for (const side of sides) expect(near(side, [255, 0, 255], 40)).toBe(false);
  for (let i = 0; i < sides.length; i++)
    for (let j = i + 1; j < sides.length; j++) expect(near(sides[i]!, sides[j]!, 30)).toBe(false);
  // Firefox has no inner box to cut a gap from, so it paints the gap in the surface color instead.
  expect(near(gap!, browserName === "firefox" ? [0, 255, 255] : [255, 0, 255], 20)).toBe(true);

  // A new value fills the middle.
  await page.locator("#well").evaluate((input: HTMLInputElement) => {
    input.value = "#0000ff";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const [blue] = await pixels(page, "#well", [[24, 24]]);
  expect(near(blue!, [0, 0, 255])).toBe(true);
  expect(errors).toEqual([]);
});

test("the chosen swatch has a ring in its own color, and arrow keys move the choice", async ({ page }) => {
  await open(page, SHEETS, SWATCHES());
  const read = (): Promise<{ ring: string; fill: string; ringColor: string }[]> =>
    page.locator("#group input").evaluateAll((inputs) =>
      inputs.map((input) => {
        const ring = getComputedStyle(input, "::before");
        return {
          ring: ring.opacity,
          ringColor: ring.borderTopColor,
          fill: getComputedStyle(input, "::after").backgroundColor,
        };
      }),
    );
  await expect.poll(async () => (await read()).map((s) => s.ring)).toEqual(["1", "0", "0"]);
  const [blue, rose, gray] = await read();
  const primary = await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "var(--ab-color-primary)";
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
  expect(blue!.fill).toBe(primary);
  expect(rose!.fill).toBe("rgb(229, 72, 77)");
  // Without a color, a swatch is gray: not the color of either of the others.
  expect(gray!.fill).not.toBe(blue!.fill);
  expect(gray!.fill).not.toBe(rose!.fill);

  await page.locator("#group input").first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#group input").nth(1)).toBeChecked();
  await expect.poll(async () => (await read()).map((s) => s.ring)).toEqual(["0", "1", "0"]);
  // The ring takes the color of the swatch it is around.
  const [, chosen] = await read();
  expect(chosen!.ringColor).not.toBe(blue!.ringColor);
});

test("a small well reaches further than it is drawn, and takes only its own size on the page", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<button type="button" id="before">Before</button>
     <div style="display: flex; padding: 2rem">
       <input class="color-well" type="color" aria-label="One" id="one" style="--ab-color-well-target: 44px">
       <input class="color-well" type="color" aria-label="Two" id="two" style="--ab-color-well-target: 44px">
       <input class="color-well color-well-xs" type="color" aria-label="Three" id="three">
     </div>`,
  );
  const one = (await page.locator("#one").boundingBox())!;
  const two = (await page.locator("#two").boundingBox())!;
  const three = (await page.locator("#three").boundingBox())!;
  // 32 px wells with a 44 px target, end to end: each box reaches 6 px past the well, and the next well starts 32 px on.
  expect(one.width).toBeCloseTo(44, 0);
  expect(two.x + 6 - (one.x + 6)).toBeCloseTo(32, 0);
  // A 20 px well still has the 24 px target of a pointer.
  expect(three.width).toBeCloseTo(24, 0);
  // A point 4 px outside the drawn circle of the first well still lands on it.
  const hit = await page.evaluate(([x, y]) => (document.elementFromPoint(x, y) as HTMLElement | null)?.id, [
    one.x + one.width / 2,
    one.y + 2,
  ] as const);
  expect(hit).toBe("one");
  // The focus ring keeps its usual distance from the circle, not from the edge of the target. The focus comes from a
  // keyboard focus on the button before, not by Tab: WebKit on Linux does not Tab to a color input.
  await page.locator("#before").focus();
  await page.keyboard.press("Shift");
  await page.locator("#one").focus();
  await expect(page.locator("#one")).toBeFocused();
  // After the ring has faded in.
  await expect.poll(() => page.locator("#one").evaluate((el) => getComputedStyle(el).outlineOffset)).toBe("-4px");
});

test("forced colors keep the colors, and the chosen swatch is ringed in the highlight color", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Playwright emulates forced colors in Chromium");
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, SHEETS, SWATCHES());
  const rose = await page
    .locator("#group input")
    .nth(1)
    .evaluate((input) => getComputedStyle(input, "::after").backgroundColor);
  expect(rose).toBe("rgb(229, 72, 77)");
  const ring = await page
    .locator("#group input")
    .first()
    .evaluate((input) => {
      const probe = document.createElement("i");
      probe.style.color = "Highlight";
      document.body.append(probe);
      const highlight = getComputedStyle(probe).color;
      probe.remove();
      return { ring: getComputedStyle(input, "::before").borderTopColor, highlight };
    });
  expect(ring.ring).toBe(ring.highlight);
});

test("right to left, a row of swatches starts on the right", async ({ page }) => {
  await open(page, SHEETS, `<div dir="rtl">${SWATCHES()}</div>`);
  const inputs = page.locator("#group input");
  expect((await inputs.nth(0).boundingBox())!.x).toBeGreaterThan((await inputs.nth(2).boundingBox())!.x);
});

for (const design of ["standard", "glass"] as const)
  for (const theme of ["light", "dark"] as const)
    test(`wells and swatches meet automated accessibility checks (${design}, ${theme})`, async ({ page }) => {
      await open(page, SHEETS);
      await page.evaluate(
        ([design, theme]) => {
          Object.assign(document.documentElement.dataset, { design, theme });
        },
        [design, theme] as const,
      );
      await page.evaluate(
        (html) => {
          document.body.innerHTML = html;
        },
        `<main style="padding: 1rem">
           <label for="highlight">Highlight color</label>
           <input class="color-well" type="color" id="highlight" value="#0a84ff">
           ${SWATCHES("color-well-lg")}
         </main>`,
      );
      const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
      expect(results.violations).toEqual([]);
    });
