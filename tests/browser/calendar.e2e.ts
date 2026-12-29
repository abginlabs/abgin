// Calendar (docs/components/calendar.md): the month of an `<input type="date">`, as a grid of days. Until the script comes
// its place is kept; the input shows if no script comes. @abgin/ui/calendar draws the month in the language and calendar of the page, chooses a day on a click or
// Enter, moves with the keys, and keeps in step with the input.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors, pointsTo } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/calendar.css"];

/** A calendar; today is Monday 14 December 2026 in every test. */
const markup = (input = 'value="2026-12-18" min="2026-12-03"', attributes = 'lang="en-US"'): string =>
  `<form style="padding: 16px"><div class="calendar" id="cal" ${attributes}><input type="date" name="day" aria-label="Check-in" ${input}></div>
   <button type="button" id="after">After</button></form>`;

const start = async (page: Page, body = markup()): Promise<string[]> => {
  await page.clock.setFixedTime(new Date(2026, 11, 14, 10));
  const errors = pageErrors(page);
  await open(page, SHEETS, body);
  await page.evaluate(async () => {
    const { calendar } = await import("@abgin/ui/calendar");
    for (const element of document.querySelectorAll<HTMLElement>(".calendar")) calendar.mount(element);
  });
  return errors;
};
const day = (page: Page, date: string) => page.locator(`#cal [data-date="${date}"]`);
const title = (page: Page) => page.locator("#cal .calendar-title");
const arrows = (page: Page) => page.locator("#cal .calendar-button");
/** What the input heard, in order. */
const listen = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>("#cal input")!;
    const heard: string[] = [];
    (window as unknown as { heard: string[] }).heard = heard;
    for (const type of ["input", "change"]) input.addEventListener(type, () => heard.push(`${type}:${input.value}`));
  });
const heard = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { heard: string[] }).heard);

test.describe("without a script", () => {
  test("the month's place is kept, so nothing moves when it comes", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 14, 10));
    const two = `<div class="calendar" data-months="2"><input type="date" aria-label="From"><input type="date" aria-label="To"></div>`;
    await open(page, SHEETS, markup() + two);
    const boxes = (): Promise<number[][]> =>
      page.locator(".calendar").evaluateAll((all) =>
        all.map((each) => {
          const { x, y, width, height } = each.getBoundingClientRect();
          return [x, y, width, height].map(Math.round);
        }),
      );
    const before = await boxes();
    expect(before[0]?.[3]).toBeGreaterThan(300);
    // The input waits there unseen, and people reach it with the keyboard already.
    const input = page.locator("#cal input");
    expect(Number(await input.evaluate((el) => getComputedStyle(el).opacity))).toBeLessThan(1);
    await input.focus();
    await expect(input).toBeFocused();
    await page.evaluate(async () => {
      const { calendar } = await import("@abgin/ui/calendar");
      for (const element of document.querySelectorAll<HTMLElement>(".calendar")) calendar.mount(element);
    });
    expect(await boxes()).toEqual(before);
  });
});

test.describe("with @abgin/ui/calendar", () => {
  test("draws the month of the value: the weekdays, today, the chosen day, and days out of range", async ({ page }) => {
    const errors = await start(page);
    await expect(page.locator("#cal input")).toBeHidden();
    await expect(title(page)).toHaveText("December 2026");
    await expect(page.locator("#cal")).toHaveAttribute("role", "group");
    await expect(page.locator("#cal")).toHaveAttribute("aria-label", "Check-in");
    const grid = page.locator("#cal [role=grid]");
    expect(await grid.getAttribute("aria-labelledby")).toBe(await title(page).getAttribute("id"));
    // The week starts on Sunday in the United States; the names are short, and read out in full.
    const weekdays = page.locator("#cal [role=columnheader]");
    await expect(weekdays).toHaveText(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
    await expect(weekdays.first()).toHaveAttribute("aria-label", "Sunday");
    // 1 December 2026 is a Tuesday, so two empty cells come first, and five weeks hold the month.
    await expect(page.locator("#cal .calendar-weeks > [role=row]")).toHaveCount(5);
    await expect(page.locator("#cal .calendar-weeks > [role=row]").first().locator("[role=gridcell]")).toHaveText([
      "",
      "",
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
    await expect(page.locator("#cal .calendar-day")).toHaveCount(31);
    await expect(day(page, "2026-12-14")).toHaveAttribute("aria-current", "date");
    await expect(day(page, "2026-12-18")).toHaveAttribute("aria-label", "Friday, December 18, 2026");
    await expect(page.locator("#cal [aria-selected=true] > button")).toHaveAttribute("data-date", "2026-12-18");
    // Only the chosen day is a Tab stop.
    await expect(page.locator("#cal .calendar-day[tabindex='0']")).toHaveAttribute("data-date", "2026-12-18");
    // Days before min show, but you cannot choose them, and there is no month before to go to.
    await expect(day(page, "2026-12-02")).toHaveAttribute("aria-disabled", "true");
    await expect(day(page, "2026-12-03")).not.toHaveAttribute("aria-disabled");
    await expect(arrows(page).first()).toHaveAttribute("aria-disabled", "true");
    await expect(arrows(page).first()).toHaveAttribute("aria-label", "last month");
    await expect(arrows(page).last()).toHaveAttribute("aria-label", "next month");
    // The chosen day is a solid circle in the color, today as any other.
    const fill = (date: string): Promise<string> =>
      day(page, date).evaluate((button) => getComputedStyle(button).backgroundColor);
    const chosen = await fill("2026-12-18");
    expect(chosen).not.toBe("rgba(0, 0, 0, 0)");
    await day(page, "2026-12-14").click();
    await expect(day(page, "2026-12-14")).toHaveCSS("background-color", chosen);
    await expect(day(page, "2026-12-18")).toHaveCSS("background-color", await fill("2026-12-10"));
    expect(errors).toEqual([]);
  });

  test("in a wide form the days spread out under the header, up to a width", async ({ page }) => {
    // A field lays out its label and control in a grid, which stretches the calendar.
    await start(
      page,
      `<div style="display: grid; inline-size: 670px"><div class="calendar" id="cal" lang="en-US"><input type="date" aria-label="Day" value="2026-12-18"></div></div>`,
    );
    const box = await page.evaluate(() => {
      const right = (selector: string): number => document.querySelector(selector)!.getBoundingClientRect().right;
      const left = (selector: string): number => document.querySelector(selector)!.getBoundingClientRect().left;
      return {
        width: document.getElementById("cal")!.getBoundingClientRect().width,
        header: [left("#cal .calendar-header"), right("#cal .calendar-header")],
        week: [left("#cal .calendar-week"), right("#cal .calendar-week")],
        day: document.querySelector("#cal .calendar-day")!.getBoundingClientRect().width,
      };
    });
    // 28rem at most, and the rows of days as wide as the header, with each day still a circle.
    expect(box.width).toBe(448);
    expect(box.week).toEqual(box.header);
    expect(box.day).toBe(44);
  });

  test("dots say what a day holds, and a framework that watches the input hears a choice", async ({ page }) => {
    const errors = await start(
      page,
      markup(
        'value="2026-12-18"',
        'lang="en-US" data-marks="2026-12-08 2026-12-10:info 2026-12-10:error 2026-12-10:info 2026-12-10"',
      ),
    );
    await expect(day(page, "2026-12-08").locator(".calendar-marks > *")).toHaveCount(1);
    await expect(day(page, "2026-12-10").locator(".calendar-marks > *")).toHaveCount(3);
    await expect(day(page, "2026-12-10")).toHaveAccessibleName("Thursday, December 10, 2026, events: 4");
    await expect(day(page, "2026-12-11").locator(".calendar-marks")).toHaveCount(0);
    await page.locator("#cal").evaluate((cal) => {
      cal.setAttribute("data-marks", "2026-12-11");
    });
    await expect(page.locator(".calendar-marks")).toHaveCount(1);

    // React puts a property of its own on the field and stays silent when the value changed through it.
    await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>("#cal input")!;
      const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
      let known = input.value;
      const heard: string[] = [];
      (window as unknown as { heard: string[] }).heard = heard;
      Object.defineProperty(input, "value", {
        configurable: true,
        get: () => native.get!.call(input) as string,
        set: (value: string) => {
          known = value;
          native.set!.call(input, value);
        },
      });
      input.addEventListener("input", () => {
        if (input.value !== known) heard.push(input.value);
      });
    });
    await day(page, "2026-12-11").click();
    expect(await heard(page)).toEqual(["2026-12-11"]);
    expect(errors).toEqual([]);
  });

  test("starts the week where the region does", async ({ page }) => {
    await start(page, markup(undefined, 'lang="en-GB"'));
    await expect(page.locator("#cal [role=columnheader]").first()).toHaveAttribute("aria-label", "Monday");
    await expect(title(page)).toHaveText("December 2026");
  });

  test("a click chooses a day and fires input and change; a day out of range does nothing", async ({ page }) => {
    await start(page);
    await listen(page);
    await day(page, "2026-12-24").click();
    await expect(page.locator("#cal input")).toHaveValue("2026-12-24");
    expect(await heard(page)).toEqual(["input:2026-12-24", "change:2026-12-24"]);
    await expect(page.locator("#cal [aria-selected=true] > button")).toHaveAttribute("data-date", "2026-12-24");
    await expect(page.locator("#cal .calendar-day[tabindex='0']")).toHaveAttribute("data-date", "2026-12-24");
    // The same day again changes nothing; a day before min neither.
    await day(page, "2026-12-24").click();
    // Playwright waits for aria-disabled buttons to be enabled, so it clicks this one by force.
    await day(page, "2026-12-01").click({ force: true });
    await expect(page.locator("#cal input")).toHaveValue("2026-12-24");
    expect(await heard(page)).toEqual(["input:2026-12-24", "change:2026-12-24"]);
    // The input is what the form sends.
    expect(await page.locator("form").evaluate((form: HTMLFormElement) => new FormData(form).get("day"))).toBe(
      "2026-12-24",
    );
  });

  test("the keys move a day, a week, to the ends of the week, a month, and a year, and turn the month", async ({
    page,
  }) => {
    await start(page, markup('value="2026-12-18" min="2026-12-03" max="2027-12-31"'));
    await listen(page);
    await page.locator("#cal .calendar-day[tabindex='0']").focus();
    const focused = (): Promise<string | undefined> =>
      page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset["date"]);
    const press = async (key: string, date: string): Promise<void> => {
      await page.keyboard.press(key);
      expect(await focused(), key).toBe(date);
      await expect(page.locator("#cal .calendar-day[tabindex='0']")).toHaveAttribute("data-date", date);
    };
    await press("ArrowRight", "2026-12-19");
    await press("ArrowDown", "2026-12-26");
    await press("Home", "2026-12-20");
    await press("End", "2026-12-26");
    await press("ArrowLeft", "2026-12-25");
    await press("ArrowUp", "2026-12-18");
    // On to January: the month turns, and the new one slides in from the side it comes from. The slide is short and
    // a busy machine can finish it before the test looks, so the page writes down each way the weeks start to move.
    await page.locator("#cal .calendar-weeks").evaluate((weeks) => {
      const ways: string[] = [];
      (window as unknown as { ways: string[] }).ways = ways;
      new MutationObserver(() => {
        const way = weeks.getAttribute("data-abgin-calendar");
        if (way) ways.push(way);
      }).observe(weeks, { attributeFilter: ["data-abgin-calendar"] });
    });
    await press("PageDown", "2027-01-18");
    await expect(title(page)).toHaveText("January 2027");
    expect(await page.evaluate(() => (window as unknown as { ways: string[] }).ways)).toEqual(["next"]);
    await press("PageUp", "2026-12-18");
    await expect(title(page)).toHaveText("December 2026");
    await press("Shift+PageDown", "2027-12-18");
    // A year back goes no further than min.
    await press("Shift+PageUp", "2026-12-18");
    await press("ArrowUp", "2026-12-11");
    await press("ArrowUp", "2026-12-04");
    await press("ArrowUp", "2026-12-03");
    // Nothing is chosen until Enter or Space.
    expect(await heard(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect(page.locator("#cal input")).toHaveValue("2026-12-03");
    await press("ArrowRight", "2026-12-04");
    await page.keyboard.press("Space");
    await expect(page.locator("#cal input")).toHaveValue("2026-12-04");
    expect(await heard(page)).toEqual([
      "input:2026-12-03",
      "change:2026-12-03",
      "input:2026-12-04",
      "change:2026-12-04",
    ]);
  });

  test("the arrows turn the month and keep the focus, up to max", async ({ page }) => {
    await start(page, markup('value="2026-12-18" max="2027-01-20"'));
    await arrows(page).last().focus();
    await page.keyboard.press("Enter");
    await expect(title(page)).toHaveText("January 2027");
    await expect(arrows(page).last()).toBeFocused();
    // The day the keys start from moves with the month, and days after max cannot be chosen.
    await expect(page.locator("#cal .calendar-day[tabindex='0']")).toHaveAttribute("data-date", "2027-01-18");
    await expect(day(page, "2027-01-21")).toHaveAttribute("aria-disabled", "true");
    await expect(arrows(page).last()).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Enter");
    await expect(title(page)).toHaveText("January 2027");
    await arrows(page).first().click();
    await expect(title(page)).toHaveText("December 2026");
    await expect(title(page)).toHaveAttribute("aria-live", "polite");
  });

  test("in Persian the calendar is Persian, the week starts on Saturday, and right to left the arrows trade places", async ({
    page,
  }) => {
    await start(page, markup('value="2026-12-14"', 'lang="fa-IR" dir="rtl"'));
    const expected = await page.evaluate(() => ({
      title: new Intl.DateTimeFormat("fa-IR", { timeZone: "UTC", month: "long", year: "numeric" }).format(
        Date.UTC(2026, 10, 22),
      ),
      saturday: new Intl.DateTimeFormat("fa-IR", { timeZone: "UTC", weekday: "long" }).format(Date.UTC(2026, 11, 12)),
    }));
    // 14 December 2026 is 23 Azar 1405, and Azar began on 22 November.
    await expect(title(page)).toHaveText(expected.title);
    await expect(page.locator("#cal [role=columnheader]").first()).toHaveAttribute("aria-label", expected.saturday);
    await expect(day(page, "2026-12-14")).toHaveText("۲۳");
    await expect(page.locator("#cal .calendar-day").first()).toHaveAttribute("data-date", "2026-11-22");
    await expect(page.locator("#cal .calendar-day")).toHaveCount(30);
    // The arrow back points right, and the one on points left; ArrowLeft moves on a day.
    // Where each points on the screen: 0 is right, 180 left.
    expect([await pointsTo(arrows(page).first()), await pointsTo(arrows(page).last())]).toEqual([0, 180]);
    await day(page, "2026-12-14").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(day(page, "2026-12-15")).toBeFocused();
    // The `-u-ca-` of a language tag picks the calendar too.
    await start(page, markup('value="2026-12-14"', 'lang="en-u-ca-persian"'));
    await expect(title(page)).toContainText("Azar");
  });

  test("keeps in step with the input: a script, new limits, disabled, and a form reset", async ({ page }) => {
    await start(page);
    await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>("#cal input")!;
      input.value = "2027-03-05";
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect(title(page)).toHaveText("March 2027");
    await expect(page.locator("#cal [aria-selected=true] > button")).toHaveAttribute("data-date", "2027-03-05");
    await page.locator("#cal input").evaluate((input) => {
      input.setAttribute("max", "2027-03-10");
    });
    await expect(day(page, "2027-03-11")).toHaveAttribute("aria-disabled", "true");
    await page.locator("#cal input").evaluate((input) => {
      input.setAttribute("disabled", "");
    });
    await expect(page.locator("#cal .calendar-day:not(:disabled)")).toHaveCount(0);
    await expect(page.locator("#cal .calendar-button:not(:disabled)")).toHaveCount(0);
    expect(await page.locator("#cal").evaluate((el) => getComputedStyle(el).opacity)).toBe("0.5");
    // Disabled as a whole for a screen reader too, the month and the weekday names included.
    await expect(page.locator("#cal")).toHaveAttribute("aria-disabled", "true");
    await page.locator("#cal input").evaluate((input) => {
      input.removeAttribute("disabled");
    });
    await expect(page.locator("#cal .calendar-day:disabled")).toHaveCount(0);
    await expect(page.locator("#cal")).not.toHaveAttribute("aria-disabled");
    await page.locator("form").evaluate((form: HTMLFormElement) => {
      form.reset();
    });
    await expect(title(page)).toHaveText("December 2026");
    await expect(page.locator("#cal [aria-selected=true] > button")).toHaveAttribute("data-date", "2026-12-18");
  });

  test("a read-only input shows its month but keeps its value", async ({ page }) => {
    await start(page, markup('value="2026-12-18" readonly'));
    await day(page, "2026-12-20").click();
    await expect(page.locator("#cal input")).toHaveValue("2026-12-18");
    await day(page, "2026-12-20").focus();
    await page.keyboard.press("ArrowRight");
    await expect(day(page, "2026-12-21")).toBeFocused();
  });

  test("with reduced motion the month changes at once; unmounting leaves the input as it was", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await start(page);
    await arrows(page).last().click();
    const running = await page
      .locator("#cal .calendar-weeks")
      .evaluate((weeks) => weeks.getAnimations().filter((a) => a.playState === "running").length);
    expect(running).toBe(0);
    await page.evaluate(async () => {
      const { calendar } = await import("@abgin/ui/calendar");
      calendar.unmount(document.getElementById("cal")!);
    });
    await expect(page.locator("#cal input")).toBeVisible();
    await expect(page.locator("#cal > :not(input)")).toHaveCount(0);
    await expect(page.locator("#cal")).not.toHaveAttribute("data-abgin-calendar");
    await expect(page.locator("#cal")).not.toHaveAttribute("role");
    await expect(page.locator("#cal")).not.toHaveAttribute("aria-label");
  });
});
