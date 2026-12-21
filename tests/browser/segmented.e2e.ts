// Segmented control (docs/components/segmented.md): the segments share the width equally while every label fits; where
// the browser places by anchors, a long label takes the room it needs, and the thumb still covers the checked segment
// exactly, in both directions.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/segmented.css"];
const control = (labels: readonly string[], checked: number, width: string, dir = "ltr"): string =>
  `<div dir="${dir}" style="padding:16px"><fieldset class="segmented" id="s" style="inline-size:${width}">
     <legend class="sr-only">View</legend>
     ${labels.map((l, i) => `<label class="segmented-item"><input type="radio" name="v" ${i === checked ? "checked" : ""}><span>${l}</span></label>`).join("")}
   </fieldset></div>`;

interface Layout {
  /** Width of each segment. */
  readonly widths: number[];
  /** Whether a label is cut off. */
  readonly cut: boolean;
  /** Start and end of the thumb and of the checked segment, from the fieldset's inline start. */
  readonly thumb: [number, number];
  readonly segment: [number, number];
}

const layout = (page: Page): Promise<Layout> =>
  page.locator("#s").evaluate((fieldset) => {
    const rtl = getComputedStyle(fieldset).direction === "rtl";
    const box = fieldset.getBoundingClientRect();
    const border = Number.parseFloat(getComputedStyle(fieldset).borderInlineStartWidth);
    const from = (r: DOMRect): [number, number] =>
      rtl
        ? [box.right - border - r.right, box.right - border - r.left]
        : [r.left - box.left - border, r.right - box.left - border];
    const items = [...fieldset.querySelectorAll<HTMLElement>(".segmented-item")];
    const checked = items.find((item) => item.querySelector("input")?.checked) as HTMLElement;
    const thumb = getComputedStyle(fieldset, "::before");
    const inner = fieldset.clientWidth;
    const start = Number.parseFloat(thumb.insetInlineStart);
    const end = inner - Number.parseFloat(thumb.insetInlineEnd);
    return {
      widths: items.map((item) => item.getBoundingClientRect().width),
      cut: items.some((item) => {
        const label = item.querySelector("span") as HTMLElement;
        return (
          label.scrollWidth > label.clientWidth + 1 ||
          label.getBoundingClientRect().width > item.getBoundingClientRect().width + 1
        );
      }),
      thumb: [start, end],
      segment: from(checked.getBoundingClientRect()),
    };
  });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("short labels share the width equally", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, control(["Day", "Week", "Month"], 1, "360px"));
  const { widths, cut } = await layout(page);
  expect(cut).toBe(false);
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

for (const dir of ["ltr", "rtl"])
  test(`a long label takes the room it needs, and the thumb covers the checked segment, ${dir}`, async ({ page }) => {
    const supported = await page.evaluate(
      () => window.CSS.supports("anchor-scope: all") && window.CSS.supports("inline-size: abs(1px)"),
    );
    test.skip(!supported, "this browser doesn't place by anchors: the segments stay equal");
    // Wide enough for the long label and three of the widest short one, with a little to share: the fonts of machines
    // differ, so the width comes from the labels as this one draws them.
    const labels = ["Standard", "Glass", "Neumorphism", "Clay"];
    await open(page, SHEETS, control(labels, 0, "min-content", dir));
    const tight = await layout(page);
    const short = Math.max(tight.widths[0]!, tight.widths[1]!, tight.widths[3]!);
    const room = await page.locator("#s").evaluate((s) => s.getBoundingClientRect().width);
    const width = room - tight.widths.reduce((a, b) => a + b, 0) + tight.widths[2]! + 3 * short + 12;
    for (const checked of [2, 3, 0]) {
      await open(page, SHEETS, control(labels, checked, `${String(width)}px`, dir));
      const { widths, cut, thumb, segment } = await layout(page);
      expect(cut, `checked ${String(checked)}`).toBe(false);
      // The long label's segment is the widest; the short ones share what is left equally.
      expect(widths[2]).toBeGreaterThan(widths[1] as number);
      expect(Math.abs((widths[1] as number) - (widths[3] as number))).toBeLessThan(1);
      expect(thumb[0], `thumb start, checked ${String(checked)}`).toBeCloseTo(segment[0], 0);
      expect(thumb[1], `thumb end, checked ${String(checked)}`).toBeCloseTo(segment[1], 0);
    }
  });

test("the thumb follows a click to a segment of another width", async ({ page }) => {
  const supported = await page.evaluate(() => window.CSS.supports("anchor-scope: all"));
  test.skip(!supported, "this browser doesn't place by anchors");
  await open(page, SHEETS, control(["Standard", "Glass", "Neumorphism", "Clay"], 1, "360px"));
  await page.locator(".segmented-item", { hasText: "Neumorphism" }).click();
  await expect
    .poll(async () => {
      const { thumb, segment } = await layout(page);
      return Math.max(Math.abs(thumb[0] - segment[0]), Math.abs(thumb[1] - segment[1])) < 1;
    })
    .toBe(true);
});
