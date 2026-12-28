import { expect, type Locator, type Page } from "@playwright/test";

/** Stylesheets on the test server (built by `pnpm run build`; Standard with Glass, and that prefixed, by the global
    setup). */
export const CSS = {
  all: "/tests/browser/.generated/abgin.css",
  standard: "/packages/css/dist/standard.css",
  prefixed: "/tests/browser/.generated/abgin.ab.css",
} as const;

export type Rgba = [number, number, number, number];

export interface Probe {
  rgba(color: string): Rgba;
  over(top: Rgba, bottom: readonly number[]): number[];
  ratio(a: readonly number[], b: readonly number[]): number;
  /** Relative luminance of sRGB bytes. */
  luminance(rgb: readonly number[]): number;
  textContrast(element: Element): { alpha: number; black: number; white: number };
}

declare global {
  interface Window {
    probe: Probe;
  }
}

/** Opens the blank fixture with the given stylesheets and optional body markup. */
export async function open(page: Page, css: readonly string[], body = ""): Promise<void> {
  await page.goto(`/tests/browser/fixtures/blank.html?css=${css.join(",")}`);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  expect(await page.locator("html").getAttribute("data-css-error")).toBeNull();
  if (body) {
    await page.evaluate((html) => {
      document.body.innerHTML = html;
    }, body);
  }
}

/** Attribute name for a configuration dimension with an optional prefix (mirrors `attributeName`). */
export function attr(dimension: string, prefix = ""): string {
  return `data-${prefix}${dimension}`;
}

/** Whether two sRGB colors match within a tolerance per channel (canvas conversions round to 8 bits). */
export function near(a: readonly number[], b: readonly number[], tolerance = 1): boolean {
  return a.every((value, i) => Math.abs(value - (b[i] ?? Number.NaN)) <= (i === 3 ? tolerance / 255 : tolerance));
}

/** Uncaught errors of the page, collected from now on. */
export function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

/**
 * Lays a clear pane over the whole page and puts the pointer on it, for a test that reads how parts look at rest. The
 * pointer stays where the last test in the same browser left it (Firefox does), so it could hover a part and change
 * how it looks; on the pane it hovers nothing that is read.
 */
/**
 * Waits until every animation and transition on the page that comes to an end has ended, so a check reads the colors
 * and places things come to rest at, not ones on the way: an audit of contrast, or a press with `force`, which skips
 * Playwright's own wait for a part to keep still. One that runs forever, such as a spinner, is left running, and so is
 * one that follows a scroll position instead of the clock.
 */
export async function settled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let cut = true; cut;) {
      cut = false;
      await Promise.all(
        document
          .getAnimations()
          .filter(({ timeline }) => timeline === document.timeline)
          .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
          // One that was cut off may have made way for another, so the page is asked again.
          .map((animation) => animation.finished.catch(() => (cut = true))),
      );
    }
  });
}

export async function pointerAway(page: Page): Promise<void> {
  await page.evaluate(() => {
    const pane = document.createElement("div");
    pane.style.cssText = "position: fixed; inset: 0; z-index: 2147483647";
    document.body.append(pane);
  });
  await page.mouse.move(1, 1);
}

/**
 * Where a chevron points on the screen, in degrees: 0 to the right, 90 down, 180 to the left, 270 up. The picture points
 * right (shared/chevron.css), and its rotate, scale and transform turn it, in the order CSS applies them.
 */
export function pointsTo(target: Locator, pseudo = "::before"): Promise<number> {
  return target.evaluate((element, pseudo) => {
    const style = getComputedStyle(element, pseudo);
    const turn = style.rotate === "none" ? 0 : Number.parseFloat(style.rotate);
    const [sx = 1, sy = sx] = style.scale === "none" ? [] : style.scale.split(" ").map(Number);
    const matrix = new DOMMatrix()
      .rotate(turn)
      .scale(sx, sy)
      .multiply(new DOMMatrix(style.transform === "none" ? undefined : style.transform));
    return (Math.round((Math.atan2(matrix.b, matrix.a) * 180) / Math.PI) + 360) % 360;
  }, pseudo);
}

/**
 * Chooses the next option of the focused select with the arrow key. Where the page draws the open list
 * (docs/components/select.md), Enter opens it and chooses; elsewhere one press of the arrow key changes the choice.
 */
export async function chooseNext(page: Page): Promise<void> {
  const drawn = await page.evaluate(
    () => getComputedStyle(document.activeElement!).getPropertyValue("appearance") === "base-select",
  );
  if (drawn) await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  if (drawn) await page.keyboard.press("Enter");
}
