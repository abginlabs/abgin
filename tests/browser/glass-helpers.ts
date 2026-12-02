import type { Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

/** A stage with a declared image source and a glass button over its left half. */
export const IMAGE_STAGE = `
  <div id="stage" style="position: relative; width: 600px; height: 300px; margin: 20px">
    <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px; object-fit: cover">
    <div id="region" data-appearance="glass" style="position: absolute; left: 40px; top: 40px">
      <button type="button" class="btn" id="s1">Glass</button>
    </div>
  </div>`;

/** Opens the fixture page with Abgin CSS and the given markup, and installs the harness counters. */
export async function glassPage(page: Page, body: string, css: readonly string[] = [CSS.all]): Promise<void> {
  await open(page, css, body);
  await page.evaluate(async () => {
    const harness = await import("glass-harness");
    harness.instrument();
  });
}
