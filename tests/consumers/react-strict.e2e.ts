import { expect, test } from "@playwright/test";
import { problems, STATIC, tabsWork } from "./helpers.ts";

declare global {
  interface Window {
    abginStrictEffects: { starts: number; stops: number };
  }
}

test("React development Strict Mode replays the effect and leaves one working observer", async ({ page }) => {
  const errors = problems(page);
  await page.addInitScript(() => {
    const effects = (window.abginStrictEffects = { starts: 0, stops: 0 });
    const NativeObserver = window.MutationObserver;
    window.MutationObserver = class extends NativeObserver {
      #document = false;

      override observe(target: Node, options?: MutationObserverInit): void {
        if (target === document && options?.attributeFilter?.includes("class")) {
          this.#document = true;
          effects.starts++;
        }
        super.observe(target, options);
      }

      override disconnect(): void {
        if (this.#document) {
          this.#document = false;
          effects.stops++;
        }
        super.disconnect();
      }
    };
  });
  await page.goto(`${STATIC}/react/dist-strict/index.html`);
  await expect.poll(() => page.evaluate(() => window.abginStrictEffects)).toEqual({ starts: 2, stops: 1 });
  await tabsWork(page, "#reports", "#tab-week", "#tab-month");
  expect(errors).toEqual([]);
});
