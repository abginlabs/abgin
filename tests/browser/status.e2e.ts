// Status dot (docs/components/status.md): online, busy, away, or offline, each with its own color and its own shape, so
// it reads without color too. A dot of its own takes the size of the text around it; in an indicator, the indicator's
// item draws it, on the edge of the picture.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { STYLES } from "./readable.ts";

const SHEETS = [
  CSS.all,
  "/packages/css/dist/components/status.css",
  "/packages/css/dist/components/indicator.css",
  "/packages/css/dist/components/avatar.css",
];
const KINDS = ["online", "busy", "away", "offline"] as const;

const DOTS = `<p style="font-size: 16px">${KINDS.map(
  (kind) => `<span class="status status-${kind}" id="${kind}" aria-hidden="true"></span> ${kind}`,
).join(" ")}</p>
<span class="status status-away" id="alone" role="img" aria-label="Away"></span>
<span class="indicator indicator-circle indicator-bottom" id="on-avatar">
  <span class="avatar" role="img" aria-label="Arash Karimi, busy">AK</span>
  <span class="indicator-item status status-busy" id="item" aria-hidden="true"></span>
</span>`;

/** The dot and the part cut out of it, as the browser has them. */
const shape = (page: Page, id: string) =>
  page.locator(`#${id}`).evaluate((el) => {
    // An item of an indicator pops in: measure it once it is there.
    for (const animation of el.getAnimations()) animation.finish();
    const dot = getComputedStyle(el);
    const cut = getComputedStyle(el, "::after");
    const box = el.getBoundingClientRect();
    return {
      fill: dot.backgroundColor,
      width: box.width,
      height: box.height,
      display: dot.display,
      position: dot.position,
      cut: cut.content === "none" ? null : [cut.top, cut.right, cut.bottom, cut.left].join(" "),
      hole: cut.backgroundColor,
    };
  });

test.describe("status dot", () => {
  test("each status has its own color and its own shape", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, SHEETS, DOTS);
    const shapes = await Promise.all(KINDS.map((kind) => shape(page, kind)));
    expect(new Set(shapes.map((s) => s.fill)).size).toBe(4);
    // Online is a full dot; busy, away and offline each cut a different part out of it.
    expect(shapes[0]?.cut).toBeNull();
    expect(new Set(shapes.slice(1).map((s) => s.cut)).size).toBe(3);
    expect(shapes.slice(1).every((s) => s.cut !== null)).toBe(true);
    expect(errors).toEqual([]);
  });

  test("a dot of its own takes the size of the text; in an indicator the item draws it", async ({ page }) => {
    await open(page, SHEETS, DOTS);
    const own = await shape(page, "online");
    expect(own.display).toBe("inline-block");
    expect(own.width).toBeCloseTo(10, 0);
    expect(own.height).toBeCloseTo(10, 0);
    await page.locator("p").evaluate((p) => {
      p.style.fontSize = "32px";
    });
    expect((await shape(page, "online")).width).toBeCloseTo(20, 0);

    const item = await shape(page, "item");
    expect(item.position).toBe("absolute");
    // A little bigger than a plain dot of an indicator, so its shape shows: 0.7 of a 20 px count.
    expect(item.width).toBeCloseTo(14, 0);
    // The same color as a busy dot of its own, which the light theme does not need to darken: compared as pixels, since
    // the dot of its own is mixed toward the text (by nothing here) and so written in another color space.
    const pixel = (color: string): Promise<number[]> =>
      page.evaluate((c) => {
        const ctx = document.createElement("canvas").getContext("2d");
        if (!ctx) return [];
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      }, color);
    const busy = await page.locator("#busy").evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await pixel(item.fill)).toEqual(await pixel(busy));
    // It sits on the edge of the picture, at the bottom.
    const avatar = await page.locator(".avatar").boundingBox();
    const dot = await page.locator("#item").boundingBox();
    expect((dot?.y ?? 0) + (dot?.height ?? 0)).toBeGreaterThan((avatar?.y ?? 0) + (avatar?.height ?? 0) * 0.8);
  });

  test("a screen reader hears the word or the name, never the dot by itself", async ({ page }) => {
    await open(page, SHEETS, DOTS);
    await expect(page.getByRole("img", { name: "Away", exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: "Arash Karimi, busy" })).toBeVisible();
    for (const kind of KINDS) await expect(page.locator(`#${kind}`)).toHaveAttribute("aria-hidden", "true");
  });

  test("the crescent of away bites at the top start, so it turns with the direction", async ({ page }) => {
    await open(page, SHEETS, DOTS);
    const bite = () =>
      page.locator("#away").evaluate((el) => {
        const cut = getComputedStyle(el, "::after");
        return [parseFloat(cut.left), parseFloat(cut.right)];
      });
    const [left = 0, right = 0] = await bite();
    expect(left).toBeLessThan(right);
    await page.locator("p").evaluate((p) => {
      p.setAttribute("dir", "rtl");
    });
    const [rtlLeft = 0, rtlRight = 0] = await bite();
    expect(rtlRight).toBeLessThan(rtlLeft);
  });

  test("in forced colors the shapes still show: the dot in the text color, the cut in the page color", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await open(page, SHEETS, DOTS);
    const busy = await shape(page, "busy");
    expect(busy.fill).not.toBe(busy.hole);
    expect(busy.cut).not.toBeNull();
  });

  test("on an avatar it pops in, and with reduced motion it is there at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, SHEETS, DOTS);
    await expect(page.locator("#item")).toHaveCSS("transition-duration", "0s");
  });

  for (const style of STYLES)
    test(`every status keeps its own color and its cut in ${style}, light and dark`, async ({ page }) => {
      const own = style === "standard" || style === "glass" ? [] : [`/packages/styles/dist/${style}.css`];
      await open(page, [...SHEETS, ...own]);
      for (const theme of ["light", "dark"]) {
        await page.evaluate(
          ([look, scheme, html]) => {
            document.documentElement.dataset["style"] = look;
            document.documentElement.dataset["theme"] = scheme;
            document.body.innerHTML = html;
          },
          [style, theme, DOTS] as const,
        );
        const shapes = await Promise.all(KINDS.map((kind) => shape(page, kind)));
        expect(new Set(shapes.map((s) => s.fill)).size, theme).toBe(4);
        expect(
          shapes.filter((s) => s.cut !== null),
          theme,
        ).toHaveLength(3);
        // What shows through the cut is not the dot's own color, so the shape reads.
        for (const s of shapes.slice(1)) expect(s.hole, theme).not.toBe(s.fill);
      }
    });
});
