// Page loader (docs/components/loader.md): when it opens, that it always opens, and that nothing stays behind.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/loader.css"];
const KINDS = ["", "loader-fade", "loader-doors", "loader-iris", "loader-stairs", "loader-wave", "loader-tiles"];
const logo = `<svg width="90" height="90" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" /></svg>`;
const state = (page: Page): Promise<string | undefined> =>
  page.locator(".loader").evaluate((el) => (el as HTMLElement).dataset["loader"]);

/** Opens a page with a loader, and keeps each state it goes through. */
async function show(page: Page, loader: string, body = "<h1>Hello</h1>", mount = true): Promise<void> {
  await open(page, SHEETS, `${loader}<main>${body}</main>`);
  await page.evaluate(async (mount) => {
    const el = document.querySelector<HTMLElement>(".loader") as HTMLElement;
    if (!mount) return;
    const { loader, loaderWait } = await import("@abgin/ui/loader");
    Object.assign(window, { work: new Promise((done) => Object.assign(window, { done })) });
    if (el.hasAttribute("data-test-wait")) loaderWait((window as unknown as { work: Promise<void> }).work);
    loader.mount(el);
  }, mount);
}

test("it waits for the app, shows the percent, and every opening ends with a free page", async ({ page }) => {
  const errors = pageErrors(page);
  await show(
    page,
    `<div class="loader" role="status" data-test-wait>${logo}<span class="loader-percent"></span></div>`,
  );
  await page.waitForTimeout(500);
  expect(await state(page), "the app is not ready").toBeUndefined();
  expect(await page.evaluate(() => document.elementFromPoint(20, 20)?.className)).toBe("loader");
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");
  await page.evaluate(() => {
    (window as unknown as { done: () => void }).done();
  });
  await expect.poll(() => state(page)).toBe("opening");
  await expect.poll(() => state(page)).toBe("open");
  await expect(page.locator(".loader")).toBeHidden();
  expect(
    await page.locator(".loader").evaluate((el) => getComputedStyle(el).getPropertyValue("--ab-loader-value")),
  ).toBe("1");

  for (const kind of [...KINDS, "loader-through"]) {
    const seen = await page.locator(".loader").evaluate(async (el, kind) => {
      const { loaderClose, loaderOpen } = await import("@abgin/ui/loader");
      const cover = el as HTMLElement;
      cover.className = `loader ${kind}`;
      cover.style.setProperty("--ab-loader-time", "0.2s");
      const told: boolean[] = [];
      const listen = (event: Event): void => void told.push((event as CustomEvent<{ open: boolean }>).detail.open);
      document.addEventListener("abgin:loader", listen);
      await loaderClose(cover);
      const closed = document.elementFromPoint(20, 20) === cover;
      await loaderOpen(cover);
      document.removeEventListener("abgin:loader", listen);
      return { closed, told, left: cover.querySelectorAll("[data-piece]").length, state: cover.dataset["loader"] };
    }, kind);
    expect(seen, kind).toEqual({ closed: true, told: [false, true], left: 0, state: "open" });
  }
  expect(errors).toEqual([]);
});

test("it opens at the limit, with its script and without it", async ({ page }) => {
  const never = `<div class="loader" role="status" data-loader-wait style="--ab-loader-most: 1s">${logo}</div>`;
  await show(page, never);
  await expect.poll(() => state(page), { timeout: 4000 }).toBe("open");
  await show(page, never, undefined, false);
  await expect(page.locator(".loader")).toBeVisible();
  await expect(page.locator(".loader")).toBeHidden({ timeout: 4000 });
});

test("with less motion it only fades, and in a box it covers that box alone", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await show(
    page,
    "",
    `<button type="button" class="btn">Before</button>
     <section style="height: 200px"><p>Text</p><div class="loader loader-inside loader-tiles" data-loader-wait>${logo}</div></section>`,
  );
  const same = await page.locator(".loader").evaluate((el) => {
    const [a, b] = [el.getBoundingClientRect(), (el.parentElement as Element).getBoundingClientRect()];
    return [a.x === b.x, a.y === b.y, a.width === b.width, a.height === b.height];
  });
  expect(same).toEqual([true, true, true, true]);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button")).toBeFocused();
  const states = await page.locator(".loader").evaluate(
    (el) =>
      new Promise<unknown[]>((resolve) => {
        const states: unknown[] = [];
        new MutationObserver(() => {
          const now = (el as HTMLElement).dataset["loader"];
          if (now && states.at(-1) !== now) states.push(now);
          if (now === "open") resolve(states);
        }).observe(el, { attributeFilter: ["data-loader"] });
        document.dispatchEvent(new Event("abgin:ready"));
      }),
  );
  expect(states).toEqual(["fading", "open"]);
});
