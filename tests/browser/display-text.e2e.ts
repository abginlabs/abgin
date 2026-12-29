// Display text: large letters that turn into glass, like the clock of a lock screen. In Standard, and wherever glass is off, they
// are solid text in their color. In Glass the page behind is cut to the shape of the letters, blurred and brightened,
// under a light in the tint of the color, with a rim. Where a browser cannot cut a backdrop to text (Firefox), the
// letters brighten what is behind them instead. It is always real text.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [CSS.all, `${DIST}/components/display-text.css`, `/packages/styles/dist/glass/display-text.css`];

const scene = (design: string, cls = "display-text display-text-xl", attributes = ""): string => `
  <div id="scene" data-style="${design}" ${attributes}
    style="padding: 2rem; color: rgb(20, 30, 40); background: linear-gradient(120deg, #f97316, #06b6d4 50%, #db2777)">
    <time id="t" class="${cls}" datetime="09:41">9:41</time>
  </div>`;

interface Look {
  color: string;
  backdrop: string;
  mask: string;
  stroke: string;
  background: string;
  blend: string;
  size: number;
}
const look = (p: Page): Promise<Look> =>
  p.evaluate(() => {
    const s = getComputedStyle(document.getElementById("t")!);
    const mask = s.getPropertyValue("-webkit-mask-image") || s.maskImage;
    // As it is drawn: a mixed color is written in another way in each browser.
    const paint = document.createElement("canvas").getContext("2d")!;
    paint.fillStyle = s.color;
    paint.fillRect(0, 0, 1, 1);
    return {
      color: `rgba(${[...paint.getImageData(0, 0, 1, 1).data].join(", ")})`,
      backdrop: s.backdropFilter || s.getPropertyValue("-webkit-backdrop-filter"),
      mask,
      stroke: s.getPropertyValue("-webkit-text-stroke-width"),
      background: s.backgroundImage,
      blend: s.mixBlendMode,
      size: Number.parseFloat(s.fontSize),
    };
  });

/** Whether this browser cuts a backdrop to the shape of text; else the letters brighten what is behind them. */
const cuts = (p: Page): Promise<boolean> =>
  p.evaluate(
    () =>
      window.CSS.supports("-webkit-mask-clip", "text") &&
      (window.CSS.supports("backdrop-filter", "blur(1px)") ||
        window.CSS.supports("-webkit-backdrop-filter", "blur(1px)")),
  );

const solid = (l: Look, color = "rgba(20, 30, 40, 255)"): void => {
  expect(l.color).toBe(color);
  expect(l.backdrop).toMatch(/^(none|)$/);
  expect(l.mask).toMatch(/^(none|)$/);
  expect(Number.parseFloat(l.stroke || "0")).toBe(0);
  expect(l.background).toBe("none");
  expect(l.blend).toBe("normal");
};

test("solid text in Standard, glass letters in Glass, and real text in both", async ({ page }) => {
  await open(page, SHEETS, scene("standard"));
  solid(await look(page));
  await expect(page.locator("#t")).toHaveText("9:41");
  // An inline block, also on a <time>: Safari spreads the glass of plain inline text past its letters.
  expect(await page.locator("#t").evaluate((el) => getComputedStyle(el).display)).toBe("inline-block");

  await open(page, SHEETS, scene("glass"));
  const glass = await look(page);
  // No drawn rim by default: a stroke draws the overlapping outlines inside the letters of a variable font.
  expect(Number.parseFloat(glass.stroke || "0")).toBe(0);
  if (await cuts(page)) {
    expect(glass.color).toBe("rgba(0, 0, 0, 0)");
    expect(glass.backdrop).toContain("blur(");
    expect(glass.mask).toContain("linear-gradient");
    expect(glass.background).toContain("linear-gradient");
  } else {
    expect(glass.blend).toBe("plus-lighter");
    expect(glass.color).not.toBe("rgba(20, 30, 40, 255)");
  }
  await expect(page.locator("#t")).toHaveText("9:41");
  expect(await page.locator("#t").evaluate((el) => el.closest("[aria-hidden]"))).toBeNull();
});

test("the glass draws inside the letters only, and shows the page behind them", async ({ page }) => {
  await open(page, SHEETS, scene("glass"));
  test.skip(!(await cuts(page)), "This browser brightens instead of cutting the backdrop.");
  const box = (await page.locator("#t").boundingBox())!;
  const shot = (clip: { x: number; y: number; width: number; height: number }): Promise<Buffer> =>
    page.screenshot({ clip, animations: "disabled" });
  const corner = { x: Math.round(box.x) + 1, y: Math.round(box.y) + 1, width: 3, height: 3 };
  const whole = {
    x: Math.round(box.x),
    y: Math.round(box.y),
    width: Math.round(box.width),
    height: Math.round(box.height),
  };
  // The largest difference in any color channel between two screenshots of the same size.
  const difference = (a: Buffer, b: Buffer): Promise<number> =>
    page.evaluate(
      async (urls) => {
        const pixels = await Promise.all(
          urls.map(async (url) => {
            const image = new Image();
            image.src = url;
            await image.decode();
            const canvas = document.createElement("canvas");
            canvas.width = image.width;
            canvas.height = image.height;
            const context = canvas.getContext("2d")!;
            context.drawImage(image, 0, 0);
            return context.getImageData(0, 0, canvas.width, canvas.height).data;
          }),
        );
        const [first, second] = pixels as [Uint8ClampedArray, Uint8ClampedArray];
        return first.reduce((most, value, i) => Math.max(most, Math.abs(value - (second[i] ?? 0))), 0);
      },
      [a, b].map((buffer) => `data:image/png;base64,${buffer.toString("base64")}`),
    );
  const before = { corner: await shot(corner), whole: await shot(whole) };
  await page.locator("#t").evaluate((el) => {
    el.style.visibility = "hidden";
  });
  // Without the letters the corner looks the same (nothing is drawn outside them), the whole box does not.
  // Chrome 159 dithers the gradient behind afresh on each paint, so a pixel can move by 1; allow 2.
  expect(await difference(await shot(corner), before.corner)).toBeLessThanOrEqual(2);
  expect(await difference(await shot(whole), before.whole)).toBeGreaterThan(20);
});

test("a color tints the glass, and colors the solid text in Standard", async ({ page }) => {
  await open(page, SHEETS, scene("glass"));
  const plain = await look(page);
  await open(page, SHEETS, scene("glass", "display-text display-text-xl display-text-primary"));
  const tinted = await look(page);
  if (await cuts(page)) expect(tinted.background).not.toBe(plain.background);
  else expect(tinted.color).not.toBe(plain.color);

  await open(page, SHEETS, scene("standard", "display-text display-text-primary"));
  const primary = await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "var(--ab-color-primary)";
    document.body.append(probe);
    const paint = document.createElement("canvas").getContext("2d")!;
    paint.fillStyle = getComputedStyle(probe).color;
    paint.fillRect(0, 0, 1, 1);
    return `rgba(${[...paint.getImageData(0, 0, 1, 1).data].join(", ")})`;
  });
  expect((await look(page)).color).toBe(primary);
});

test("the sizes grow from a large title to a lock screen clock", async ({ page }) => {
  const sizes: number[] = [];
  for (const size of ["xs", "sm", "md", "lg", "xl"]) {
    await open(page, SHEETS, scene("glass", `display-text display-text-${size}`));
    sizes.push((await look(page)).size);
  }
  expect(sizes).toEqual([34, 48, 72, 104, 152]);
  await open(page, SHEETS, scene("glass", "display-text"));
  expect((await look(page)).size).toBe(72);
});

test("reduced transparency, more contrast, and forced colors turn it into solid text", async ({ page }) => {
  await open(page, SHEETS, scene("glass", "display-text", 'data-transparency="reduced"'));
  solid(await look(page));

  await page.emulateMedia({ contrast: "more" });
  await open(page, SHEETS, scene("glass"));
  solid(await look(page));

  await page.emulateMedia({ contrast: "no-preference", forcedColors: "active" });
  await open(page, SHEETS, scene("glass"));
  const forced = await look(page);
  expect(forced.backdrop).toMatch(/^(none|)$/);
  expect(forced.mask).toMatch(/^(none|)$/);
  expect(forced.color).not.toBe("rgba(0, 0, 0, 0)");
});
