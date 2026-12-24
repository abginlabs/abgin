// Look switcher (docs/components/look-switch.md, @abgin/styles/look): visitors choose the style, the colors, and
// light, dark or the device's setting. The script offers only what the page has loaded, puts the choice on the page at
// once, remembers it, follows the device while asked to, changes only its own region inside one, and tells with
// abgin:look. The choices keep their names and states for a screen reader, follow the text direction, and their words
// stay readable in every style.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const SHEETS = [
  "/packages/css/dist/components/chip.css",
  "/packages/css/dist/components/segmented.css",
  "/packages/css/dist/components/look-switch.css",
  "/packages/css/dist/components/swap.css",
  "/packages/css/dist/themes/sadaf.css",
];
const ZARIN = "/packages/css/dist/themes/zarin.css";
const CLAY = "/packages/styles/dist/clay.css";

const chip = (name: string, value: string, words: string, swatch = false): string =>
  `<label class="chip"><input type="radio" name="${name}" value="${value}" />${swatch ? ' <span class="look-switch-swatch"></span>' : ""} <span>${words}</span></label>`;
const SWITCHER = `<form class="look-switch" aria-label="Look">
  <fieldset class="field" data-look="style">
    <legend class="field-label">Style</legend>
    <div class="chip-group">${chip("style", "standard", "Standard")}${chip("style", "glass", "Glass")}${chip("style", "clay", "Clay")}${chip("style", "jelly", "Jelly")}</div>
  </fieldset>
  <fieldset class="field" data-look="colors">
    <legend class="field-label">Colors</legend>
    <div class="chip-group">${chip("colors", "own", "Abgineh", true)}${chip("colors", "sadaf", "Sadaf", true)}${chip("colors", "zarin", "Zarin", true)}</div>
  </fieldset>
  <fieldset class="field">
    <legend class="field-label">Light or dark</legend>
    <div class="look-switch-mode">
      <button type="button" class="btn btn-circle btn-ghost" aria-pressed="false" aria-label="Dark" data-look="dark">
        <span class="swap swap-theme" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" /></svg><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" /></svg></span>
      </button>
      <label class="field-inline">
        <input class="toggle" type="checkbox" role="switch" switch data-look="system" />
        <span class="field-label">Same as the device</span>
      </label>
    </div>
  </fieldset>
</form>`;

const start = (page: Page, selector = "form.look-switch"): Promise<void> =>
  page.evaluate(async (s) => {
    const { startLook } = await import("@abgin/styles/look");
    for (const form of document.querySelectorAll<HTMLFormElement>(s)) startLook(form);
  }, selector);
const onPage = (page: Page) =>
  page.evaluate(() => ({
    style: document.documentElement.dataset["style"] ?? "",
    theme: document.documentElement.dataset["theme"] ?? "",
  }));
const saved = (page: Page) => page.evaluate(() => localStorage.getItem("abgin-look"));

test.describe("look switcher", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
  });

  test("offers only the styles and colors the page has loaded", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all, ...SHEETS, CLAY], SWITCHER);
    await start(page);
    // Standard and Glass are in abgin.css, Clay in its own file; Jelly is not loaded.
    await expect(page.getByRole("radio", { name: "Standard" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Glass" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Clay" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Jelly" })).toBeHidden();
    // The colors each style brings, and Sadaf, whose themes are loaded; Zarin's are not.
    await expect(page.getByRole("radio", { name: "Abgineh" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Sadaf" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Zarin" })).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("a stylesheet that loads later brings its style in", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], SWITCHER);
    await start(page);
    await expect(page.getByRole("radio", { name: "Jelly" })).toBeHidden();
    await page.evaluate(
      (href) =>
        new Promise<void>((resolve) => {
          const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href });
          link.addEventListener("load", () => {
            resolve();
          });
          document.head.append(link);
        }),
      "/packages/styles/dist/jelly.css",
    );
    await expect(page.getByRole("radio", { name: "Jelly" })).toBeVisible();
  });

  test("shows the look the page has, and each family's dot shows its own colors", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], SWITCHER);
    await page.evaluate(() => {
      document.documentElement.dataset["style"] = "glass";
      document.documentElement.dataset["theme"] = "sadaf-dark";
    });
    await start(page);
    await expect(page.getByRole("radio", { name: "Glass" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "Sadaf" })).toBeChecked();
    await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("switch", { name: "Same as the device" })).not.toBeChecked();
    const dots = await page
      .locator(".look-switch-swatch")
      .evaluateAll((ds) => ds.map((d) => (d as HTMLElement).style.getPropertyValue("--ab-look-switch-main")));
    // Abgineh shows its own colors, not Sadaf's, which the page has now.
    expect(dots[0]).not.toBe("");
    expect(dots[1]).not.toBe("");
    expect(dots[0]).not.toBe(dots[1]);
  });

  test("a choice changes the page at once, says so with abgin:look, and is remembered", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS, CLAY], SWITCHER);
    await start(page);
    const told = page.evaluate(
      () =>
        new Promise<unknown>((resolve) => {
          document.addEventListener("abgin:look", (event) => {
            resolve((event as CustomEvent).detail);
          });
        }),
    );
    await page.getByRole("radio", { name: "Clay" }).check();
    // A page with no theme of its own follows the device to begin with.
    expect(await told).toEqual({ style: "clay", colors: "own", mode: "system" });
    expect(await onPage(page)).toEqual({ style: "clay", theme: "auto" });
    await expect(page.getByRole("switch", { name: "Same as the device" })).toBeChecked();
    await page.getByRole("radio", { name: "Sadaf" }).check();
    await page.getByRole("button", { name: "Dark" }).click();
    expect(await onPage(page)).toEqual({ style: "clay", theme: "sadaf-dark" });
    expect(JSON.parse((await saved(page)) ?? "null")).toEqual({ style: "clay", colors: "sadaf", mode: "dark" });
    // The next visit takes it again.
    await open(page, [CSS.all, ...SHEETS, CLAY], SWITCHER);
    await start(page);
    expect(await onPage(page)).toEqual({ style: "clay", theme: "sadaf-dark" });
    await expect(page.getByRole("radio", { name: "Clay" })).toBeChecked();
  });

  test("restoreLook() puts the remembered look on the page before the switcher starts", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS]);
    await page.evaluate(async () => {
      localStorage.setItem("abgin-look", JSON.stringify({ style: "glass", colors: "sadaf", mode: "light" }));
      const { restoreLook } = await import("@abgin/styles/look");
      restoreLook();
    });
    expect(await onPage(page)).toEqual({ style: "glass", theme: "sadaf-light" });
  });

  test("follows the device while the switch is on, also when the device changes", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], SWITCHER);
    await start(page);
    await page.getByRole("radio", { name: "Sadaf" }).check();
    await page.getByRole("switch", { name: "Same as the device" }).check();
    // A family's own name follows the device by itself, as auto does.
    expect((await onPage(page)).theme).toBe("sadaf");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
    expect((await onPage(page)).theme).toBe("sadaf");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe("dark");
    // The colors each style brings follow the device by themselves.
    await page.getByRole("radio", { name: "Abgineh" }).check();
    expect((await onPage(page)).theme).toBe("auto");
    // Light or dark by hand ends following.
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.getByRole("switch", { name: "Same as the device" })).not.toBeChecked();
    expect((await onPage(page)).theme).toBe("light");
  });

  test("on a device set to dark, light by hand stays light, with a ready-made theme too", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, [CSS.all, ...SHEETS, ZARIN], SWITCHER);
    await start(page);
    await page.getByRole("radio", { name: "Zarin" }).check();
    await page.getByRole("switch", { name: "Same as the device" }).check();
    expect((await onPage(page)).theme).toBe("zarin");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe("dark");
    await page.getByRole("button", { name: "Dark" }).click();
    expect((await onPage(page)).theme).toBe("zarin-light");
    await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe("light");
  });

  test("inside a region with its own theme it changes only the region, and remembers nothing", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], `<section id="region" data-theme="light">${SWITCHER}</section>`);
    await start(page);
    await page.getByRole("button", { name: "Dark" }).click();
    expect(await page.locator("#region").getAttribute("data-theme")).toBe("dark");
    expect((await onPage(page)).theme).toBe("");
    expect(await saved(page)).toBeNull();
  });

  test("works by keyboard: arrows choose in a group, Space presses the button and the switch", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS, CLAY], SWITCHER);
    await start(page);
    await page.getByRole("radio", { name: "Standard" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Glass" })).toBeChecked();
    expect((await onPage(page)).style).toBe("glass");
    await page.getByRole("button", { name: "Dark" }).focus();
    await page.keyboard.press("Space");
    expect((await onPage(page)).theme).toBe("dark");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("switch", { name: "Same as the device" })).toBeFocused();
    await page.keyboard.press("Space");
    expect((await onPage(page)).theme).toBe("auto");
    // Enter in the form sends nothing: the page stays.
    const url = page.url();
    await page.getByRole("radio", { name: "Glass" }).focus();
    await page.keyboard.press("Enter");
    expect(page.url()).toBe(url);
  });

  test("a screen reader hears each group by its legend, and the button keeps its name", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], SWITCHER);
    await start(page);
    await expect(page.getByRole("form", { name: "Look" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Style" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Colors" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Light or dark" })).toBeVisible();
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".swap")).toHaveAttribute("aria-hidden", "true");
  });

  test("from right to left the first choice is on the right", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], `<div dir="rtl">${SWITCHER}</div>`);
    await start(page);
    const [first, second] = await page
      .locator('[data-look="style"] .chip')
      .evaluateAll((cs) => cs.map((c) => c.getBoundingClientRect().left));
    expect(first).toBeGreaterThan(second!);
    const button = await page.getByRole("button", { name: "Dark" }).boundingBox();
    const label = await page.getByText("Same as the device").boundingBox();
    expect(button!.x).toBeGreaterThan(label!.x);
  });

  test("the groups stand apart more than the choices in them", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], SWITCHER);
    await start(page);
    const gaps = await page.evaluate(() => {
      const form = getComputedStyle(document.querySelector(".look-switch")!);
      const chips = getComputedStyle(document.querySelector(".chip-group")!);
      return { groups: parseFloat(form.rowGap), choices: parseFloat(chips.columnGap) };
    });
    expect(gaps.groups).toBeGreaterThanOrEqual(gaps.choices * 2);
  });

  for (const style of STYLES)
    for (const theme of THEMES)
      test(`the words stay readable, ${style}, ${theme}`, async ({ page }) => {
        await inStyle(page, style, theme, SHEETS, SWITCHER);
        const contrast = await wordContrast(page, ".field-label, .chip > span:not(.look-switch-swatch)");
        for (const [name, ratio] of Object.entries(contrast)) expect(ratio, name).toBeGreaterThanOrEqual(4.5);
      });
});
