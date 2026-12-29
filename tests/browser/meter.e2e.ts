// Meter (docs/components/meter.md): how much of something there is, on a bar or a ring. The bar turns amber and red in
// the fair and poor regions the browser finds from low, high, and optimum. The ring reads its value in CSS where the
// browser can, and from @abgin/ui/meter where it can't.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/meter.css"];
const STILL = "*, ::before, ::after { transition: none !important; animation: none !important }";

/** How full the ring is, as the stylesheet sees it. */
const turn = (page: Page, selector: string): Promise<number> =>
  page
    .locator(selector)
    .evaluate((ring) => Number.parseFloat(getComputedStyle(ring).getPropertyValue("--ab-meter-value")));

/** The color of the bar in a region: a screenshot of a pixel inside the filled part. */
async function barColor(page: Page, selector: string): Promise<string> {
  const box = (await page.locator(selector).boundingBox())!;
  const shot = await page.screenshot({ clip: { x: box.x + 2, y: box.y + box.height / 2, width: 1, height: 1 } });
  return shot.toString("base64");
}

test("a bar takes the color in the good region, and turns amber and red in the fair and poor ones", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<div style="inline-size: 300px; display: grid; gap: 12px">
      <meter class="meter" id="good" value="2" min="0" max="10" low="6" high="9" optimum="2" aria-label="a"></meter>
      <meter class="meter" id="fair" value="7.8" min="0" max="10" low="6" high="9" optimum="2" aria-label="b"></meter>
      <meter class="meter" id="poor" value="9.5" min="0" max="10" low="6" high="9" optimum="2" aria-label="c"></meter>
    </div>`,
  );
  await page.addStyleTag({ content: STILL });
  const [good, fair, poor] = [
    await barColor(page, "#good"),
    await barColor(page, "#fair"),
    await barColor(page, "#poor"),
  ];
  expect(new Set([good, fair, poor]).size).toBe(3);
  // The bar is as tall as the meter (8 px) and as wide as its box.
  const box = (await page.locator("#good").boundingBox())!;
  expect(box.height).toBeCloseTo(8, 0);
  expect(box.width).toBeCloseTo(300, 0);
  expect(errors).toEqual([]);
});

/** How many colors a line across the middle of a bar has, from a little in from its start: one where it is plain. */
async function colorsAcross(page: Page, selector: string): Promise<number> {
  const box = (await page.locator(selector).boundingBox())!;
  const shot = await page.screenshot({ clip: { x: box.x + 6, y: box.y + box.height / 2, width: 48, height: 1 } });
  return page.evaluate(async (png) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${png}`;
    await picture.decode();
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [picture.width, picture.height];
    const context = canvas.getContext("2d")!;
    context.drawImage(picture, 0, 0);
    const { data } = context.getImageData(0, 0, picture.width, picture.height);
    // A gradient of one color is dithered: a step more or less is the same color.
    const colors: number[][] = [];
    for (let i = 0; i < data.length; i += 4) {
      const color = [...data.subarray(i, i + 3)];
      if (!colors.some((seen) => seen.every((value, c) => Math.abs(value - color[c]!) < 3))) colors.push(color);
    }
    return colors.length;
  }, shot.toString("base64"));
}

test("the fair and the poor part carry stripes, so the color is not the only sign", async ({ page }) => {
  for (const forced of [false, true]) {
    await page.emulateMedia({ forcedColors: forced ? "active" : "none" });
    await open(
      page,
      SHEETS,
      `<div style="inline-size: 300px; display: grid; gap: 12px">
        <meter class="meter" id="good" value="2" min="0" max="10" low="6" high="9" optimum="2" aria-label="a"></meter>
        <meter class="meter" id="fair" value="7.8" min="0" max="10" low="6" high="9" optimum="2" aria-label="b"></meter>
        <meter class="meter" id="poor" value="9.5" min="0" max="10" low="6" high="9" optimum="2" aria-label="c"></meter>
      </div>`,
    );
    await page.addStyleTag({ content: STILL });
    const forcedNote = forced ? " in forced colors" : "";
    expect(await colorsAcross(page, "#good"), `good${forcedNote}`).toBe(1);
    expect(await colorsAcross(page, "#fair"), `fair${forcedNote}`).toBeGreaterThan(1);
    expect(await colorsAcross(page, "#poor"), `poor${forcedNote}`).toBeGreaterThan(1);
  }
});

test("a ring in forced colors is one band of the system's color", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(
    page,
    SHEETS,
    `<meter class="meter meter-circle" id="ring" value="0.2" style="--ab-meter-value: 1; --ab-meter-ring: 8rem; --ab-meter-thickness: 4rem" aria-label="Storage"></meter>`,
  );
  // The browser's own bar would lie across the band as a second shade.
  expect(await colorsAcross(page, "#ring")).toBe(1);
});

test("a ring reads its value from the attributes, and follows a change", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<meter class="meter meter-circle" id="ring" value="7.5" min="0" max="10" aria-label="Storage"></meter>
     <progress class="meter meter-circle" id="download" value="40" max="100" aria-label="Downloading"></progress>`,
  );
  await page.addStyleTag({ content: STILL });
  await page.evaluate(async () => {
    const { meter } = await import("@abgin/ui/meter");
    for (const ring of document.querySelectorAll<HTMLElement>(".meter-circle")) meter.mount(ring);
  });
  expect(await turn(page, "#ring")).toBeCloseTo(0.75, 3);
  expect(await turn(page, "#download")).toBeCloseTo(0.4, 3);
  await page.locator("#ring").evaluate((ring) => {
    (ring as HTMLMeterElement).value = 2.5;
  });
  await expect.poll(() => turn(page, "#ring")).toBeCloseTo(0.25, 3);
  // A ring is round, 40 px, with its band cut out of the middle.
  const box = (await page.locator("#ring").boundingBox())!;
  expect(box.width).toBeCloseTo(40, 0);
  expect(box.height).toBeCloseTo(40, 0);
  expect(await page.locator("#ring").evaluate((ring) => getComputedStyle(ring).maskImage)).toContain("radial-gradient");
});

test("where the browser can't read the value in CSS, @abgin/ui/meter passes it on, and takes it back when unmounted", async ({
  page,
}) => {
  await page.addInitScript(() => {
    // Here CSS is the stylesheet list from the helpers, so the browser's own CSS goes by globalThis.
    const css = globalThis.CSS;
    const supports = css.supports.bind(css);
    css.supports = (...args: [string, string?]) =>
      args.join(" ").includes("attr(") ? false : supports(...(args as [string, string]));
  });
  await open(
    page,
    SHEETS,
    `<meter class="meter meter-circle" id="ring" value="0.3" aria-label="Goal"></meter>
     <progress class="meter meter-circle" id="waiting" aria-label="Waiting"></progress>`,
  );
  await page.evaluate(async () => {
    const { meter } = await import("@abgin/ui/meter");
    for (const ring of document.querySelectorAll<HTMLElement>(".meter-circle")) meter.mount(ring);
  });
  const inline = (selector: string): Promise<string> =>
    page.locator(selector).evaluate((ring) => (ring as HTMLElement).style.getPropertyValue("--ab-meter-value"));
  expect(await inline("#ring")).toBe("0.3");
  // A progress bar without a value spins on its own, so it gets nothing.
  expect(await inline("#waiting")).toBe("");
  await page.locator("#ring").evaluate((ring) => {
    ring.setAttribute("value", "0.9");
  });
  await expect.poll(() => inline("#ring")).toBe("0.9");
  await page.evaluate(async () => {
    const { meter } = await import("@abgin/ui/meter");
    meter.unmount(document.getElementById("ring")!);
  });
  expect(await inline("#ring")).toBe("");
});

test("a progress ring without a value turns, and holds still with reduced motion", async ({ page }) => {
  await open(page, SHEETS, `<progress class="meter meter-circle" id="waiting" aria-label="Waiting"></progress>`);
  const name = await page.locator("#waiting").evaluate((ring) => getComputedStyle(ring).animationName);
  expect(name).toBe("ab-meter-spin");
  expect(await turn(page, "#waiting")).toBeCloseTo(0.25, 3);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(() => page.locator("#waiting").evaluate((ring) => getComputedStyle(ring).animationDuration))
    .toBe("0s");
});

test("the sizes grow from xs to xl, for a bar and for a ring", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["xs", "sm", "md", "lg", "xl"]
      .map(
        (size) =>
          `<meter class="meter meter-${size}" value="0.5" aria-label="${size}"></meter>
           <meter class="meter meter-circle meter-${size}" value="0.5" aria-label="${size} ring"></meter>`,
      )
      .join(""),
  );
  const sizes = await page
    .locator("meter")
    .evaluateAll((meters) => meters.map((meter) => meter.getBoundingClientRect().height));
  const bars = sizes.filter((_, i) => i % 2 === 0);
  const rings = sizes.filter((_, i) => i % 2 === 1);
  for (let i = 1; i < 5; i++) {
    expect(bars[i]).toBeGreaterThan(bars[i - 1]!);
    expect(rings[i]).toBeGreaterThan(rings[i - 1]!);
  }
});

test("right to left, a bar fills from the right", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div dir="rtl" style="inline-size: 200px"><meter class="meter meter-xl" id="bar" value="0.25" aria-label="x"></meter></div>`,
  );
  await page.addStyleTag({ content: STILL });
  const box = (await page.locator("#bar").boundingBox())!;
  const pixel = async (x: number): Promise<string> =>
    (await page.screenshot({ clip: { x, y: box.y + box.height / 2, width: 1, height: 1 } })).toString("base64");
  // The right end is filled, the left end is the track.
  expect(await pixel(box.x + box.width - 6)).not.toBe(await pixel(box.x + 6));
  expect(await pixel(box.x + box.width / 2 + 10)).toBe(await pixel(box.x + 6));
});

test("meters meet automated accessibility checks", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<main><label for="storage">7.8 GB of 10 GB used</label>
      <meter class="meter" id="storage" value="7.8" min="0" max="10" low="6" high="9" optimum="2"></meter>
      <meter class="meter meter-circle" value="0.72" aria-label="Move goal"></meter>
      <progress class="meter meter-circle" value="40" max="100" aria-label="Downloading"></progress></main>`,
  );
  const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
  expect(results.violations).toEqual([]);
});

test("meter-span goes from one value to another on the scale around it, also from right to left", async ({ page }) => {
  const bar = (id: string, low: number, high: number, more = ""): string =>
    `<span class="meter meter-span" id="${id}" role="img" aria-label="${id}" style="--ab-meter-low: ${low}; --ab-meter-high: ${high}${more}"></span>`;
  await open(
    page,
    SHEETS,
    `<div style="inline-size: 200px; display: grid; gap: 12px; --ab-meter-min: 10; --ab-meter-max: 30">
      ${bar("day", 15, 20)}${bar("one", 20, 20)}${bar("now", 15, 25, "; --ab-meter-mark: 18")}
      <div dir="rtl">${bar("rtl", 15, 20)}</div></div>`,
  );
  /** Where the filled part and the dot lie in the bar, in px from its left. */
  const parts = (id: string) =>
    page.locator(`#${id}`).evaluate((bar) =>
      ["::before", "::after"].map((part) => {
        const style = getComputedStyle(bar, part);
        return [style.left, style.width].map((value) => Math.round(Number.parseFloat(value)));
      }),
    );
  expect((await parts("day"))[0]).toEqual([50, 50]);
  expect((await parts("rtl"))[0]).toEqual([100, 50]);
  // One value shows as a dot, and a mark only where there is one.
  expect((await parts("one"))[0]).toEqual([100, 8]);
  expect((await parts("day"))[1]?.[1]).toBe(0);
  expect((await parts("now"))[1]).toEqual([74, 12]);
});
