// Countdown (docs/components/countdown.md, @abgin/ui/countdown): the time left until a moment, each number on its tile
// with its word. The script counts every second, rolls the digits, adds the digits a number needs, writes the number in
// words in the language of the page, and stops at zero with abgin:countdown-end. The numbers read from left to right in
// every language, and the words stay readable in every style.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const SHEETS = ["/packages/css/dist/components/countdown.css"];
const NOW = new Date("2027-03-01T10:00:00Z");
/** Two days, five hours, seventeen minutes and forty-two seconds after NOW. */
const LATER = new Date(NOW.getTime() + ((2 * 24 + 5) * 3600 + 17 * 60 + 42) * 1000).toISOString();

const unit = (name: string, word: string): string =>
  `<span class="countdown-unit" data-unit="${name}"><span class="countdown-value"></span><span class="countdown-label">${word}</span></span>`;
const CLOCK = (to: string, attributes = "", units = ["days", "hours", "minutes", "seconds"]): string =>
  `<div class="countdown" id="clock" role="timer" aria-label="The sale ends in" data-countdown-to="${to}" ${attributes}>${units
    .map((name) => unit(name, name))
    .join("")}</div>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { countdown } = await import("@abgin/ui/countdown");
    for (const clock of document.querySelectorAll<HTMLElement>(".countdown")) countdown.mount(clock);
  });
/** What each unit shows: the digits on its wheels, and the number in words. */
interface Shown {
  readonly wheels: string;
  readonly words: string;
}
const shown = (page: Page): Promise<Record<string, Shown>> =>
  page.locator("#clock .countdown-unit").evaluateAll((units): Record<string, Shown> =>
    Object.fromEntries(
      units.map((u) => [
        (u as HTMLElement).dataset["unit"] ?? "",
        {
          wheels: [...u.querySelectorAll<HTMLElement>(".countdown-digit")]
            .map((d) => d.style.getPropertyValue("--ab-countdown-digit"))
            .join(""),
          words: u.querySelector(".countdown-text")?.textContent ?? "",
        },
      ]),
    ),
  );

test.describe("countdown", () => {
  test.beforeEach(async ({ page }) => {
    // The clock stands still at NOW and moves only when a test says so: a busy machine doesn't take a second away.
    await page.clock.install({ time: NOW.getTime() - 60_000 });
    await page.clock.pauseAt(NOW);
  });

  test("shows the time left on the wheels and in words, and counts every second", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all, ...SHEETS], CLOCK(LATER));
    await mount(page);
    expect(await shown(page)).toEqual({
      days: { wheels: "02", words: "2" },
      hours: { wheels: "05", words: "5" },
      minutes: { wheels: "17", words: "17" },
      seconds: { wheels: "42", words: "42" },
    });
    // The script looks again just past each second (20 ms), so a second and a little more.
    await page.clock.runFor(1050);
    expect((await shown(page))["seconds"]).toEqual({ wheels: "41", words: "41" });
    await page.clock.runFor(42_000);
    expect((await shown(page))["minutes"]).toEqual({ wheels: "16", words: "16" });
    expect(errors).toEqual([]);
  });

  test("starts by itself with autoInit, also when it comes into the page later", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all, ...SHEETS], CLOCK(LATER));
    await page.evaluate(async () => {
      const { autoInit } = await import("@abgin/ui/auto");
      const { createScope } = await import("@abgin/core/lifecycle");
      await autoInit(createScope()).ready;
    });
    await expect.poll(async () => (await shown(page))["seconds"]?.words).toBe("42");
    // A second countdown that a page adds later starts too.
    await page.evaluate((to) => {
      const late = document.getElementById("clock")!.cloneNode(true) as HTMLElement;
      late.id = "late";
      for (const box of late.querySelectorAll(".countdown-value")) box.replaceChildren();
      late.dataset["countdownTo"] = to;
      document.body.append(late);
    }, LATER);
    await expect.poll(() => page.locator("#late .countdown-text").count()).toBe(4);
    expect(errors).toEqual([]);
  });

  test("a unit left out is carried by the next bigger one, and a long number gets another wheel", async ({ page }) => {
    const far = new Date(NOW.getTime() + 123 * 86_400_000).toISOString();
    await open(page, [CSS.all, ...SHEETS], CLOCK(LATER, "", ["hours", "minutes", "seconds"]));
    await mount(page);
    expect((await shown(page))["hours"]).toEqual({ wheels: "53", words: "53" });
    await open(page, [CSS.all, ...SHEETS], CLOCK(far));
    await mount(page);
    expect((await shown(page))["days"]).toEqual({ wheels: "123", words: "123" });
  });

  test("stops at zero, marks it ended, and sends abgin:countdown-end with the moment", async ({ page }) => {
    const soon = new Date(NOW.getTime() + 2000).toISOString();
    await open(page, [CSS.all, ...SHEETS], CLOCK(soon));
    const ended = page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          document.addEventListener("abgin:countdown-end", (event) => {
            resolve((event as CustomEvent<{ to: Date }>).detail.to.toISOString());
          });
        }),
    );
    await mount(page);
    await expect(page.locator("#clock")).not.toHaveAttribute("data-ended");
    await page.clock.runFor(2500);
    expect(await ended).toBe(soon);
    await expect(page.locator("#clock")).toHaveAttribute("data-ended", "");
    expect(Object.values(await shown(page)).map((u) => u.wheels)).toEqual(["00", "00", "00", "00"]);
    // It stays at zero.
    await page.clock.runFor(5000);
    expect((await shown(page))["seconds"]?.wheels).toBe("00");
  });

  test("a moment in the past shows zero at once", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CLOCK("2020-01-01T00:00:00Z"));
    await mount(page);
    await expect(page.locator("#clock")).toHaveAttribute("data-ended", "");
    expect((await shown(page))["days"]?.wheels).toBe("00");
  });

  test("a screen reader hears a timer with its name and the numbers in words, never the wheels", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CLOCK(LATER));
    await mount(page);
    await expect(page.getByRole("timer", { name: "The sale ends in" })).toBeVisible();
    await expect(page.getByRole("timer")).toHaveAccessibleName("The sale ends in");
    for (const wheel of await page.locator(".countdown-digit").all())
      await expect(wheel).toHaveAttribute("aria-hidden", "true");
    const tree = await page.getByRole("timer").ariaSnapshot();
    expect(tree).toContain("2 days");
    expect(tree).toContain("42 seconds");
  });

  test("in Persian the words and the wheels are Persian, the units right to left, each number left to right", async ({
    page,
  }) => {
    await open(page, [CSS.all, ...SHEETS], CLOCK(LATER, 'dir="rtl" lang="fa"'));
    await mount(page);
    expect((await shown(page))["minutes"]).toEqual({ wheels: "17", words: "۱۷" });
    const digit = await page
      .locator('[data-unit="minutes"] .countdown-digit')
      .first()
      .evaluate((el) => getComputedStyle(el, "::before").content);
    expect(digit).toContain("۰");
    const boxes = await page
      .locator(".countdown-unit")
      .evaluateAll((units) => units.map((u) => u.getBoundingClientRect().left));
    // Days first, on the right.
    expect(boxes[0]).toBeGreaterThan(boxes[3]!);
    // The two wheels of 17: 1 on the left, 7 on the right.
    const wheels = await page
      .locator('[data-unit="minutes"] .countdown-digit')
      .evaluateAll((ds) => ds.map((d) => d.getBoundingClientRect().left));
    expect(wheels[0]).toBeLessThan(wheels[1]!);
  });

  test("a digit rolls to the next, and changes in place with reduced motion", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CLOCK(LATER));
    await mount(page);
    const roll = () =>
      page
        .locator(".countdown-digit")
        .first()
        .evaluate((el) => getComputedStyle(el, "::before").transitionDuration);
    expect(parseFloat(await roll())).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(parseFloat(await roll())).toBe(0);
  });

  test("the sizes go from small to large", async ({ page }) => {
    const sizes = ["xs", "sm", "md", "lg", "xl"];
    await open(
      page,
      [CSS.all, ...SHEETS],
      sizes.map((s) => `<div class="countdown countdown-${s}" id="${s}">${unit("days", "days")}</div>`).join(""),
    );
    const fonts = await Promise.all(
      sizes.map((s) =>
        page.locator(`#${s} .countdown-value`).evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
      ),
    );
    for (let i = 1; i < fonts.length; i++) expect(fonts[i]).toBeGreaterThan(fonts[i - 1]!);
  });

  for (const style of STYLES)
    for (const theme of THEMES)
      test(`the numbers and their words stay readable, ${style}, ${theme}`, async ({ page }) => {
        await inStyle(page, style, theme, SHEETS, CLOCK(LATER));
        await mount(page);
        await page.evaluate(() => {
          for (const animation of document.getAnimations()) animation.finish();
        });
        const contrast = await wordContrast(page, ".countdown-digit, .countdown-label");
        for (const [name, ratio] of Object.entries(contrast)) expect(ratio, name).toBeGreaterThanOrEqual(4.5);
      });
});
