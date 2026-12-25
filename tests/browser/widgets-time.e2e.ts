// The widgets that keep the time (docs/widgets): the digital clock, the world clocks, the month and the sun and moon.
// What they share with every widget, such as the timer and cleaning up, is tested with the analog clock in
// widgets.e2e.ts; how they look is in widgets-static.e2e.ts. The markup is that of the playground page.

import { expect, test, type Page } from "@playwright/test";
import type { Widget } from "@abgin/widgets";
import { SPECIMENS, type Look, type WidgetName } from "../../apps/playground/src/widget-specimens.ts";
import { CSS, open, pageErrors } from "./helpers.ts";

const DIST = "/packages/widgets/dist";
// Half past nine in the morning in London, where the reader of these tests is.
const NOW = new Date("2027-03-01T09:30:20Z");
test.use({ timezoneId: "Europe/London", locale: "en-US" });

/** One widget on the page, in a box as wide as its size, with its script running and the clock standing still. */
async function show(page: Page, name: WidgetName, look: Look, change: (html: string) => string = (html) => html) {
  await page.clock.install({ time: NOW.getTime() - 60_000 });
  await page.clock.pauseAt(NOW);
  const width = look.size === "s" ? "11rem" : "24rem";
  await open(
    page,
    [CSS.all, "/packages/css/dist/components/calendar.css", `${DIST}/base.css`, `${DIST}/${name}.css`],
    `<div style="inline-size: ${width}">${change(SPECIMENS[name](look))}</div>`,
  );
  await page.evaluate(
    async ([dist, file]) => {
      const { calendar } = await import("@abgin/ui/calendar");
      for (const element of document.querySelectorAll<HTMLElement>(".calendar")) calendar.mount(element);
      const { start } = (await import(`${dist}/index.js`)) as typeof import("../../packages/widgets/src/index.ts");
      const widgets = (await import(`${dist}/${file}.js`)) as Record<string, Widget>;
      start(...Object.values(widgets));
      // A widget ticks only while it is seen. An observer made after theirs hears of the screen after them.
      await new Promise<void>((seen) => {
        const last = new IntersectionObserver(() => {
          last.disconnect();
          seen();
        });
        last.observe(document.body);
      });
    },
    [DIST, name] as const,
  );
  return page.locator(".widget");
}

test("the digital clock writes the time and the day of its zone, and goes on every minute", async ({ page }) => {
  const errors = pageErrors(page);
  const clock = await show(page, "digital-clock", { size: "m", attributes: 'data-time-zone="Asia/Tehran"' });
  const value = clock.locator(".widget-value");
  await expect(value.locator("b")).toHaveText(["01", "00"]);
  await expect(value.locator("small")).toHaveText("PM");
  await expect(clock.locator(".widget-note")).toHaveText("Mon, Mar 1");
  await expect(clock).not.toHaveAttribute("data-night");
  // Within the same minute it writes nothing.
  const first = await value.locator("b").first().elementHandle();
  await page.clock.runFor(30_000);
  expect(await first.evaluate((el) => el.isConnected)).toBe(true);
  await page.clock.runFor(10_010);
  await expect(value.locator("b")).toHaveText(["01", "01"]);
  // The language brings its own numbers and its own habit of 12 or 24 hours.
  await clock.evaluate((el: HTMLElement) => {
    el.lang = "fa";
  });
  await expect(value.locator("b")).toHaveText(["۱۳", "۰۱"]);
  await expect(value.locator("small")).toHaveCount(0);
  await clock.evaluate((el) => {
    el.dataset["timeZone"] = "Pacific/Auckland";
  });
  await expect(clock).toHaveAttribute("data-night", "");
  expect(errors).toEqual([]);
});

test("the world clocks write each city's time, how far it is, and whether it is night there", async ({ page }) => {
  const rows = [
    ["Asia/Kolkata", "3:00PM", "+5:30", false],
    ["America/St_Johns", "6:00AM", "-3:30", false],
    ["America/Los_Angeles", "1:30AM", "-8", true],
    ["Pacific/Auckland", "10:30PM", "+13", true],
    ["Pacific/Kiritimati", "11:30PM", "+14", true],
  ] as const;
  const list = rows.map(([zone]) => `<li data-time-zone="${zone}"><b>City</b><span></span><time></time></li>`).join("");
  const clocks = await show(page, "world-clocks", { size: "l" }, (html) =>
    html.replace(/<ul[\s\S]*<\/ul>/, `<ul class="widget-rows">${list}</ul>`),
  );
  await expect(clocks.locator("time")).toHaveText(rows.map(([, time]) => time));
  await expect(clocks.locator("li > span")).toHaveText(rows.map(([, , away]) => away));
  expect(await clocks.locator("li").evaluateAll((all) => all.map((el) => el.hasAttribute("data-night")))).toEqual(
    rows.map(([, , , night]) => night),
  );
  // Two hours later it is another day on the other side of the world.
  await page.clock.fastForward("02:00:00");
  await expect(clocks.locator("li > span").nth(3)).toHaveText("+13, tomorrow");
  await expect(clocks.locator("time").nth(3)).toHaveText("12:30AM");
});

test("the month marks its days, also after the reader turns the page, and is a picture when it is small", async ({
  page,
}) => {
  const marks = (html: string): string => html.replace(/data-marks="[^"]*"/, 'data-marks="2027-03-04 2027-04-09"');
  const month = await show(page, "month", { size: "l" }, marks);
  const marked = month.locator("[data-marked]");
  await expect(month.locator(".widget-value")).toHaveText("1");
  await expect(month.locator(".widget-note")).toHaveText("Monday");
  await expect(month.locator('[data-date="2027-03-04"]')).toHaveAttribute("data-marked", "");
  await month.getByRole("button", { name: "Next month" }).click();
  await expect(month.locator('[data-date="2027-04-09"]')).toHaveAttribute("data-marked", "");
  await month.evaluate((el) => {
    el.dataset["marks"] = "";
  });
  await expect(marked).toHaveCount(0);
  // The large one is a calendar to use. In a narrow one the days are too small to press: no key stops there.
  expect(await month.locator(".calendar").evaluate((el: HTMLElement) => el.inert)).toBe(false);
  await month.evaluate((el) => {
    el.classList.replace("widget-l", "widget-s");
    el.parentElement!.style.inlineSize = "11rem";
  });
  await expect.poll(() => month.locator(".calendar").evaluate((el: HTMLElement) => el.inert)).toBe(true);
});

test("words of your own in the month stay", async ({ page }) => {
  const month = await show(page, "month", { size: "m" }, (html) =>
    html.replace('<p class="widget-note"></p>', '<p class="widget-note">Two events</p>'),
  );
  await expect(month.locator(".widget-note")).toHaveText("Two events");
  await expect(month.locator(".widget-title")).toHaveText("March");
});

test("the sun goes from sunrise to sunset, and the moon through the night", async ({ page }) => {
  // 13:00:20 in Tehran.
  const day = { rise: "07:00", set: "17:00" };
  const sky = await show(page, "sun-moon", { size: "m" }, (html) =>
    html.replace(/data-rise="[^"]*" data-set="[^"]*"/, `data-rise="${day.rise}" data-set="${day.set}"`),
  );
  const at = (): Promise<number> => sky.evaluate((el) => Number(getComputedStyle(el).getPropertyValue("--ab-sun-at")));
  const [sunset, sunrise] = [sky.getByText("Sunset", { exact: true }), sky.locator('[data-for="night"]')];
  expect(await at()).toBeCloseTo(0.6, 3);
  await expect(sky.locator(".widget-value")).toHaveText("5:00PM");
  await expect(sunset).toBeVisible();
  await expect(sunrise).toBeHidden();
  // Seven hours later it is 20:00: three of the fourteen hours of the night are over.
  await page.clock.fastForward("07:00:00");
  await expect(sky).toHaveAttribute("data-night", "");
  expect(await at()).toBeCloseTo(3 / 14, 3);
  await expect(sky.locator(".widget-value")).toHaveText("7:00AM");
  await expect(sunrise).toBeVisible();
  await expect(sunset).toBeHidden();
});
