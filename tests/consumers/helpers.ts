// What the smoke tests of the installed examples share.

import { expect, type Page } from "@playwright/test";

export const STATIC = "http://127.0.0.1:4320";

/** Console errors and uncaught exceptions of the page, from now on. */
export function problems(page: Page): string[] {
  const list: string[] = [];
  page.on("console", (message) => {
    // Chromium asks every page for a favicon; the examples have none.
    if (message.type() === "error" && !message.location().url.endsWith("/favicon.ico")) list.push(message.text());
  });
  page.on("pageerror", (error) => list.push(error.message));
  return list;
}

/** Paths of the scripts and style sheets the page requests, from now on. */
export function requests(page: Page): string[] {
  const list: string[] = [];
  page.on("request", (request) => {
    if (["script", "stylesheet"].includes(request.resourceType())) list.push(new URL(request.url()).pathname);
  });
  return list;
}

/** A component is drawn by Abgin: it has Abgin's corner radius and one of Abgin's custom properties. */
export async function styled(page: Page, selector: string): Promise<void> {
  const style = await page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const s = getComputedStyle(el);
      return { radius: s.borderTopLeftRadius, token: s.getPropertyValue("--ab-radius-control").trim() };
    });
  expect(style.token, `${selector} sees Abgin's tokens`).not.toBe("");
  expect(style.radius, `${selector} has Abgin's corner radius`).not.toBe("0px");
}

/** Tabs work: one mark, a click selects, the arrow keys move. */
export async function tabsWork(page: Page, root: string, first: string, second: string): Promise<void> {
  await expect(page.locator(`${root} .tabs-indicator`)).toHaveCount(1);
  await page.locator(second).click();
  await expect(page.locator(second)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(first)).toBeFocused();
  await expect(page.locator(first)).toHaveAttribute("aria-selected", "true");
}

/** A menu of a dropdown opens from the keyboard, closes with Escape, and gives focus back. */
export async function dropdownWorks(page: Page, button: string): Promise<void> {
  await page.locator(button).focus();
  await page.keyboard.press("Enter");
  const menu = page.locator(".dropdown-menu:popover-open");
  await expect(menu).toHaveCount(1);
  await expect(page.locator(button)).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.locator(button)).toBeFocused();
}

/** A modal opens, traps nothing it should not, closes with Escape, and gives focus back to what opened it. */
export async function modalWorks(page: Page, opener: string, dialog: string): Promise<void> {
  await page.locator(opener).click();
  await expect(page.locator(dialog)).toHaveJSProperty("open", true);
  await page.keyboard.press("Escape");
  await expect(page.locator(dialog)).toHaveJSProperty("open", false);
  await expect(page.locator(opener)).toBeFocused();
}

/**
 * Glass rules in built CSS, as tools/size.ts finds them. Standard components read the backdrop slot of the design
 * contract (`backdrop-filter: var(--ab-surface-bar-backdrop, )`), which is empty without a design pack.
 */
export const GLASS_RULES =
  /backdrop-filter(?!:\s*var\(--ab-surface-[a-z]+-backdrop,\s*\))|--ab-private-glass|--ab-private-in-glass|data-material/;

/** In right-to-left pages the menu aligns with the inline end of its button, which is on the left. */
export async function mirrored(page: Page, button: string): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.locator(button).click();
  const menu = page.locator(".dropdown-menu:popover-open");
  await expect(menu).toHaveCount(1);
  // The menu grows out of its button on a spring; measure where it comes to rest.
  await menu.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  const [b, m] = await Promise.all([page.locator(button).boundingBox(), menu.boundingBox()]);
  expect(Math.abs((m?.x ?? 0) - (b?.x ?? 1)), "menu and button share their left edge").toBeLessThan(2);
  await page.keyboard.press("Escape");
}

/** A screenshot for local diagnosis, kept with the generated Playwright artifacts. */
export async function shot(page: Page, project: string, name: string): Promise<void> {
  if (project !== "chromium") return;
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.screenshot({
    path: `test-results/consumer-screenshots/${name}.png`,
    fullPage: true,
    animations: "disabled",
  });
}
