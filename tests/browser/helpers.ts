import { expect, type Page } from "@playwright/test";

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
