// Words on a photo (docs/THEMES.md): `data-theme-behind` takes the light or the dark theme by the piece of a photo, or the
// colored section, that lies behind its words, and follows when that changes.

import { expect, test } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

/** White above, nearly black below. */
const PHOTO = (top: string, bottom: string): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><path fill="${top}" d="M0 0h200v100H0z"/><path fill="${bottom}" d="M0 100h200v100H0z"/></svg>`)}`;
const [LIGHT, DARK] = ["oklch(95% 0.02 240)", "oklch(25% 0.05 260)"];

test("words take the theme that reads on the photo or the section behind them, and give it back", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    [CSS.standard],
    `<div style="position: relative; block-size: 400px; inline-size: 400px">
       <img id="photo" alt="" src="${PHOTO(LIGHT, DARK)}" style="position: absolute; inset: 0; inline-size: 400px; block-size: 400px">
       <h2 id="top" data-theme-behind style="position: absolute; inset: 20px auto auto 20px; margin: 0">Lake</h2>
       <h2 id="low" data-theme-behind style="position: absolute; inset: auto auto 20px 20px; margin: 0">Lake</h2>
     </div>
     <header id="bar" data-theme-behind data-theme="ocean-light" style="position: fixed; inset: 0 0 auto 420px">Bar</header>
     <section style="block-size: 600px; background: ${LIGHT}; margin-inline-start: 420px; margin-block-start: -400px"></section>
     <section style="block-size: 1400px; background: ${DARK}"></section>`,
  );
  await page.evaluate(async () => {
    const { themeBehind } = await import("@abgin/ui/theme-behind");
    const off = [...document.querySelectorAll<HTMLElement>("[data-theme-behind]")].map((el) => {
      themeBehind.mount(el);
    });
    Object.assign(window, { off, themeBehind });
  });
  const theme = (id: string) => page.locator(`#${id}`);
  await expect(theme("top")).toHaveAttribute("data-theme", "light");
  await expect(theme("low")).toHaveAttribute("data-theme", "dark");
  await expect(theme("bar")).toHaveAttribute("data-theme", "ocean-light");

  // Another photo, and a page that scrolls.
  await page.locator("#photo").evaluate(
    (el, src) => {
      (el as HTMLImageElement).src = src;
    },
    PHOTO(DARK, LIGHT),
  );
  await expect(theme("top")).toHaveAttribute("data-theme", "dark");
  await expect(theme("low")).toHaveAttribute("data-theme", "light");
  await page.evaluate(() => {
    scrollTo(0, 900);
  });
  await expect(theme("bar")).toHaveAttribute("data-theme", "ocean-dark");

  await page.evaluate(async () => {
    const { themeBehind } = await import("@abgin/ui/theme-behind");
    for (const el of document.querySelectorAll<HTMLElement>("[data-theme-behind]")) themeBehind.unmount(el);
  });
  await expect(theme("top")).not.toHaveAttribute("data-theme");
  await expect(theme("bar")).toHaveAttribute("data-theme", "ocean-light");
  expect(errors).toEqual([]);
});
