// Image shapes (docs/components/cutout.md): a picture cut to a shape. It keeps the width it is given, the shape sets its
// height, the picture fills the shape, and what is outside the shape shows the page. Nothing moves, every style shows
// the picture as it is, and a screen reader still hears its alt.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { STYLES } from "./readable.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/cutout.css"];
const SHAPES = ["circle", "squircle", "hexagon", "diamond", "flower", "blob", "arch"] as const;
/** A picture of one color, wider than tall, so a shape that fills it has to cut its sides. */
const PICTURE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'%3E%3Crect width='160' height='100' fill='%23ff8000'/%3E%3C/svg%3E";
const PAGE = "rgb(0, 255, 255)";

const pictures = (dir = "ltr"): string =>
  `<div dir="${dir}" style="display: flex; align-items: start; gap: 24px; padding: 24px; background: ${PAGE}">${SHAPES.map(
    (shape) =>
      `<img class="cutout cutout-${shape}" id="${shape}" src="${PICTURE}" alt="An orange field, ${shape}" width="100" />`,
  ).join("")}</div>`;

/** The color at points of a picture, in parts of its box, read from a screenshot of the page. */
async function colors(page: Page, id: string, points: readonly (readonly [number, number])[]): Promise<string[]> {
  const box = (await page.locator(`#${id}`).boundingBox())!;
  const shot = (await page.screenshot({ animations: "disabled", scale: "css" })).toString("base64");
  return page.evaluate(
    async ([data, at]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const paint = canvas.getContext("2d")!;
      paint.drawImage(image, 0, 0);
      return at.map(([x = 0, y = 0]) => {
        const [r, g, b] = paint.getImageData(x, y, 1, 1).data;
        return r! > 200 && g! > 100 && g! < 160 && b! < 60
          ? "picture"
          : g! > 200 && b! > 200 && r! < 60
            ? "page"
            : "edge";
      });
    },
    [shot, points.map(([x, y]) => [Math.round(box.x + box.width * x), Math.round(box.y + box.height * y)])] as const,
  );
}

test.describe("image shapes", () => {
  test("keep the width they are given; the shape sets the height", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, SHEETS, pictures());
    for (const shape of SHAPES) {
      const box = (await page.locator(`#${shape}`).boundingBox())!;
      expect(box.width, shape).toBeCloseTo(100, 0);
      expect(box.height, shape).toBeCloseTo(shape === "arch" ? 133.33 : 100, 0);
      await expect(page.locator(`#${shape}`)).toHaveCSS("object-fit", "cover");
    }
    expect(errors).toEqual([]);
  });

  test("the picture fills its shape, and the page shows in the corners it cuts off", async ({ page }) => {
    await open(page, SHEETS, pictures());
    for (const shape of SHAPES) {
      const [middle, corner] = await colors(page, shape, [
        [0.5, 0.55],
        [0.03, 0.03],
      ]);
      expect(middle, shape).toBe("picture");
      expect(corner, shape).toBe("page");
    }
    // The arch is round at the top and keeps small corners at its foot.
    const [foot] = await colors(page, "arch", [[0.08, 0.92]]);
    expect(foot).toBe("picture");
  });

  test("are never wider than their container", async ({ page }) => {
    await open(page, SHEETS, `<div style="inline-size: 60px">${pictures()}</div>`);
    await page.locator("div[dir]").evaluate((row) => {
      row.style.display = "block";
    });
    for (const shape of SHAPES) expect((await page.locator(`#${shape}`).boundingBox())!.width, shape).toBeLessThan(61);
  });

  test("a screen reader hears the picture's alt", async ({ page }) => {
    await open(page, SHEETS, pictures());
    for (const shape of SHAPES)
      await expect(page.getByRole("img", { name: `An orange field, ${shape}` })).toBeVisible();
  });

  test("are the same from right to left, the arch round side up", async ({ page }) => {
    await open(page, SHEETS, pictures("rtl"));
    const [top, foot] = await colors(page, "arch", [
      [0.03, 0.03],
      [0.08, 0.92],
    ]);
    expect([top, foot]).toEqual(["page", "picture"]);
    for (const shape of SHAPES) expect((await colors(page, shape, [[0.5, 0.55]]))[0], shape).toBe("picture");
  });

  test("nothing moves, with or without reduced motion", async ({ page }) => {
    await open(page, SHEETS, pictures());
    for (const shape of SHAPES)
      expect(await page.locator(`#${shape}`).evaluate((el) => el.getAnimations().length), shape).toBe(0);
    await expect(page.locator("#hexagon")).toHaveCSS("transition-duration", "0s");
  });

  for (const style of STYLES)
    test(`${style} shows the picture as it is: no shadow, no face of its own`, async ({ page }) => {
      const own = style === "standard" || style === "glass" ? [] : [`/packages/styles/dist/${style}.css`];
      await open(page, [...SHEETS, ...own]);
      for (const theme of ["light", "dark"]) {
        await page.evaluate(
          ([look, scheme, html]) => {
            document.documentElement.dataset["style"] = look;
            document.documentElement.dataset["theme"] = scheme;
            document.body.innerHTML = html;
          },
          [style, theme, pictures()] as const,
        );
        for (const shape of SHAPES) {
          const look = await page.locator(`#${shape}`).evaluate((el) => {
            const s = getComputedStyle(el);
            return [s.boxShadow, s.backgroundImage, s.filter];
          });
          expect(look, `${shape}, ${theme}`).toEqual(["none", "none", "none"]);
        }
      }
    });
});
