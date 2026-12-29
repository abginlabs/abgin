// Date field (docs/components/date-field.md): an `<input type="date">`, two for a range, or an `<input type="time">` in a
// `<div class="date-field">`. Without a script each is the browser's own field. @abgin/ui/date-field types the value in
// the order of the language and adds a button that opens the calendar, two months, or a list of times beside the field,
// and a sheet on a phone. The form gets `yyyy-mm-dd` and `hh:mm` whatever the field shows.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors, settled } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [
  CSS.all,
  `${DIST}/components/calendar.css`,
  `${DIST}/components/date-field.css`,
  `/packages/styles/dist/glass/date-field.css`,
];

const DATE = `
  <label for="due">Due date</label>
  <div class="date-field" id="d" data-presets="today tomorrow next-week">
    <input class="input" type="date" id="due" name="due" value="2026-12-24" />
  </div>`;
const RANGE = `
  <label for="from">Stay</label>
  <div class="date-field" id="r" data-presets="last-7 this-month">
    <input class="input" type="date" id="from" name="from" value="2026-12-18" aria-label="Arrival" />
    <input type="date" id="to" name="to" value="2026-12-23" aria-label="Departure" />
  </div>`;
const TIME = (lang = "en-US"): string => `
  <div lang="${lang}">
    <label for="meet">Meeting</label>
    <div class="date-field" id="t">
      <input class="input" type="time" id="meet" name="meet" value="14:30" step="900" min="08:00" max="19:00" />
    </div>
  </div>`;
const BLOCKED = `
  <label for="ship">Delivery</label>
  <div class="date-field" id="b" data-disabled-days="weekend" data-disabled-dates="2026-12-25">
    <input class="input" type="date" id="ship" name="ship" min="2026-12-10" />
  </div>`;

/** A form around the fields; today is Monday 14 December 2026 in every test. */
const page$ = (body: string, lang = "en-US"): string =>
  `<form id="f" lang="${lang}" style="padding: 2rem; inline-size: 24rem">${body}</form>
   <button type="button" id="after">After</button>`;

const start = async (page: Page, body: string): Promise<string[]> => {
  await page.clock.setFixedTime(new Date(2026, 11, 14, 10));
  const errors = pageErrors(page);
  await open(page, SHEETS, body);
  await page.evaluate(async () => {
    const { dateField } = await import("@abgin/ui/date-field");
    const w = window as unknown as { heard: string[] };
    w.heard = [];
    for (const element of document.querySelectorAll<HTMLElement>(".date-field")) {
      dateField.mount(element);
      for (const type of ["input", "change"])
        element.addEventListener(type, (event) => {
          if (!event.isTrusted) w.heard.push(`${type}:${(event.target as HTMLElement).id}`);
        });
    }
  });
  // The typing format loads a moment later.
  await expect(page.locator(".date-field input").first()).toHaveAttribute("type", "text");
  return errors;
};
/** What the form would send under `name`. */
const sent = (page: Page, name: string): Promise<FormDataEntryValue | null> =>
  page.evaluate((name) => new FormData(document.querySelector<HTMLFormElement>("#f")!).get(name), name);
const heard = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { heard: string[] }).heard.splice(0));
const panel = (page: Page, id: string) => page.locator(`#${id} .date-field-panel`);
const day = (page: Page, id: string, date: string) => page.locator(`#${id} [data-date="${date}"]`);

test("closing, the calendar fades out in its place and its shape", async ({ page }) => {
  await start(page, page$(DATE));
  await page.locator("#d .date-field-button").click();
  await expect(panel(page, "d")).toBeVisible();
  await settled(page);
  const jumped = await panel(page, "d").evaluate(async (panel: HTMLElement) => {
    const field = document.querySelector("#d")!;
    const { offsetWidth, offsetHeight } = panel;
    const seen: string[] = [];
    panel.querySelector<HTMLElement>('[data-date="2026-12-15"]')!.click();
    while (panel.offsetWidth) {
      const same = panel.offsetWidth === offsetWidth && panel.offsetHeight === offsetHeight;
      if (!same || panel.getBoundingClientRect().top < field.getBoundingClientRect().bottom)
        seen.push(`${String(panel.offsetWidth)} x ${String(panel.offsetHeight)}`);
      await new Promise(requestAnimationFrame);
    }
    return seen;
  });
  expect(jumped).toEqual([]);
  // Its place is only named while it is needed.
  await expect(page.locator('#d [style*="anchor-name"]')).toHaveCount(0);
});

test("without a script the inputs are the browser's own", async ({ page }) => {
  await open(page, SHEETS, page$(`${DATE}${RANGE}${TIME()}`));
  await expect(page.locator(".date-field-button, .date-field-panel, .date-field-box")).toHaveCount(0);
  await expect(page.locator("#due")).toHaveAttribute("type", "date");
  await expect(page.locator("#due")).toBeVisible();
  await expect(page.locator("#to")).toBeVisible();
  await expect(page.locator("#meet")).toHaveAttribute("type", "time");
  expect(await sent(page, "due")).toBe("2026-12-24");
});

test.describe("a date", () => {
  test("the button opens the calendar beside the field, and a day sets it and closes it", async ({ page }) => {
    const errors = await start(page, page$(DATE));
    await expect(page.locator("#due")).toHaveValue("12/24/2026");
    const button = page.locator("#d .date-field-button");
    await expect(button).toHaveAccessibleName("Choose a date, Due date");
    await expect(button).toHaveAttribute("aria-haspopup", "dialog");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await button.click();
    await expect(panel(page, "d")).toBeVisible();
    await expect(panel(page, "d")).toHaveAttribute("role", "dialog");
    await expect(panel(page, "d")).toHaveAccessibleName("Due date");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#d .calendar-title")).toHaveText("December 2026");
    await expect(day(page, "d", "2026-12-24")).toBeFocused();
    // Under the field, not over it.
    const field = await page.locator("#due").boundingBox();
    const box = await panel(page, "d").boundingBox();
    expect(box?.y ?? 0).toBeGreaterThanOrEqual((field?.y ?? 0) + (field?.height ?? 0));
    await day(page, "d", "2026-12-20").click();
    await expect(panel(page, "d")).toBeHidden();
    await expect(page.locator("#due")).toHaveValue("12/20/2026");
    await expect(page.locator("#due")).toBeFocused();
    expect(await sent(page, "due")).toBe("2026-12-20");
    expect(await heard(page)).toEqual(["input:due", "change:due"]);
    expect(errors).toEqual([]);
  });

  test("quick choices, Today, and Clear set the field and close the panel", async ({ page }) => {
    await start(page, page$(DATE));
    const button = page.locator("#d .date-field-button");
    await button.click();
    const choices = page.locator("#d .date-field-presets .btn");
    await expect(choices).toHaveText(["Today", "Tomorrow", "In a week"]);
    await choices.nth(1).click();
    await expect(panel(page, "d")).toBeHidden();
    expect(await sent(page, "due")).toBe("2026-12-15");
    await button.click();
    await page.locator("#d .date-field-foot .btn", { hasText: "Clear" }).click();
    expect(await sent(page, "due")).toBe("");
    await expect(page.locator("#due")).toHaveValue("");
    await button.click();
    await page.locator("#d .date-field-foot .btn", { hasText: "Today" }).click();
    expect(await sent(page, "due")).toBe("2026-12-14");
  });

  test("Alt+Down opens it, the arrows move, Enter chooses, and Escape or a click outside closes it", async ({
    page,
  }) => {
    await start(page, page$(DATE));
    await page.locator("#due").focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect(panel(page, "d")).toBeVisible();
    await expect(day(page, "d", "2026-12-24")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(day(page, "d", "2026-12-25")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(panel(page, "d")).toBeHidden();
    expect(await sent(page, "due")).toBe("2026-12-25");
    await expect(page.locator("#due")).toBeFocused();
    // Escape closes without choosing, and the focus comes back to the field.
    await page.keyboard.press("Alt+ArrowDown");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Escape");
    await expect(panel(page, "d")).toBeHidden();
    await expect(page.locator("#due")).toBeFocused();
    expect(await sent(page, "due")).toBe("2026-12-25");
    // A click outside closes it too.
    await page.locator("#d .date-field-button").click();
    await expect(panel(page, "d")).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(panel(page, "d")).toBeHidden();
  });
});

test("a range: one box, two months, a band that follows the pointer, and how many days", async ({ page }) => {
  await start(page, page$(RANGE));
  const box = page.locator("#r .date-field-box");
  await expect(box).toHaveClass(/\binput\b/);
  await expect(box.locator("> input")).toHaveCount(2);
  await expect(box.locator("> .date-field-button")).toHaveCount(1);
  await expect(page.locator("#from")).toHaveClass(/date-field-part/);
  await box.locator(".date-field-button").click();
  await expect(page.locator("#r .calendar-title")).toHaveText(["December 2026", "January 2027"]);
  await expect(page.locator("#r .date-field-summary")).toHaveText("Dec 18 – Dec 23 · 6 days");
  // The ends are chosen, and the days between are the band.
  await expect(day(page, "r", "2026-12-18").locator("..")).toHaveAttribute("data-range", "start");
  await expect(day(page, "r", "2026-12-20").locator("..")).toHaveAttribute("data-range", "between");
  await expect(day(page, "r", "2026-12-23").locator("..")).toHaveAttribute("aria-selected", "true");
  // A new start: the end goes, and the panel stays to pick it.
  await day(page, "r", "2026-12-28").click();
  await expect(panel(page, "r")).toBeVisible();
  await expect(page.locator("#r .date-field-summary")).toHaveText("Now pick the end");
  expect(await sent(page, "to")).toBe("");
  // Pointing at a later day shows where the range would end.
  await day(page, "r", "2027-01-02").hover();
  await expect(page.locator("#r .calendar")).toHaveAttribute("data-preview", "");
  await expect(day(page, "r", "2027-01-02").locator("..")).toHaveAttribute("data-range", "end");
  await expect(day(page, "r", "2026-12-31").locator("..")).toHaveAttribute("data-range", "between");
  await day(page, "r", "2027-01-02").click();
  await expect(panel(page, "r")).toBeHidden();
  expect([await sent(page, "from"), await sent(page, "to")]).toEqual(["2026-12-28", "2027-01-02"]);
  // A quick choice sets both ends.
  await box.locator(".date-field-button").click();
  await page.locator("#r .date-field-presets .btn", { hasText: "Last 7 days" }).click();
  expect([await sent(page, "from"), await sent(page, "to")]).toEqual(["2026-12-08", "2026-12-14"]);
});

test.describe("a time", () => {
  test("a list a step apart, in the hours of the language, between min and max", async ({ page }) => {
    await start(page, page$(TIME()));
    const button = page.locator("#t .date-field-button");
    await expect(button).toHaveAccessibleName("Choose a time, Meeting");
    await button.click();
    const list = page.locator("#t [role=listbox]");
    await expect(list).toBeVisible();
    await expect(list.locator("[role=option]").first()).toHaveText("12:00 AM");
    await expect(list.locator("[role=option]")).toHaveCount(96);
    const chosen = list.locator("[role=option][aria-selected=true]");
    await expect(chosen).toHaveText("2:30 PM");
    await expect(chosen).toBeFocused();
    await expect(list.locator('[data-value="07:45"]')).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("ArrowDown");
    await expect(list.locator('[data-value="14:45"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(panel(page, "t")).toBeHidden();
    expect(await sent(page, "meet")).toBe("14:45");
    // A time you cannot choose does nothing.
    await button.click();
    await settled(page);
    await list.locator('[data-value="19:15"]').click({ force: true });
    await expect(panel(page, "t")).toBeVisible();
    expect(await sent(page, "meet")).toBe("14:45");
  });

  test("in German the hours run to 24", async ({ page }) => {
    await start(page, page$(TIME("de"), "de"));
    await page.locator("#t .date-field-button").click();
    await expect(page.locator("#t [role=option][aria-selected=true]")).toHaveText("14:30");
  });
});

test("days you cannot pick are gray in the calendar, and wrong when typed", async ({ page }) => {
  await start(page, page$(BLOCKED));
  await page.locator("#b .date-field-button").click();
  for (const date of ["2026-12-09", "2026-12-19", "2026-12-20", "2026-12-25"])
    await expect(day(page, "b", date)).toHaveAttribute("aria-disabled", "true");
  await expect(day(page, "b", "2026-12-21")).not.toHaveAttribute("aria-disabled", "true");
  // A press with force doesn't wait for the panel to keep still, as it comes in.
  await settled(page);
  await day(page, "b", "2026-12-19").click({ force: true });
  await expect(panel(page, "b")).toBeVisible();
  expect(await sent(page, "ship")).toBe("");
  await page.keyboard.press("Escape");
  // Typed, a Saturday is wrong, in the field's words; a Monday is right.
  const input = page.locator("#ship");
  await input.fill("");
  await input.pressSequentially("12192026");
  await page.locator("#after").focus();
  expect(await input.evaluate((el: HTMLInputElement) => el.validationMessage)).toBe("This day can't be chosen.");
  await input.fill("");
  await input.pressSequentially("12212026");
  await page.locator("#after").focus();
  expect(await input.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(true);
});

test("in Persian: right to left, the Persian calendar, its words and digits", async ({ page }) => {
  await start(
    page,
    page$(
      `<div dir="rtl">
        <label for="az">تاریخ</label>
        <div class="date-field" id="fa" data-clear="پاک کردن" data-days="{count} روز">
          <input class="input" type="date" id="az" name="from" value="2026-12-18" aria-label="از" />
          <input type="date" id="ta" name="to" value="2026-12-23" aria-label="تا" />
        </div>
      </div>`,
      "fa",
    ),
  );
  // Typed in the Persian calendar, in the digits of a keyboard unless the field asks for data-digits="native".
  await expect(page.locator("#az")).toHaveValue("1405/09/27");
  // Right to left, the button is at the left end of the box.
  const button = page.locator("#fa .date-field-button");
  const start$ = await page.locator("#az").boundingBox();
  expect((await button.boundingBox())?.x ?? 0).toBeLessThan(start$?.x ?? 0);
  await button.click();
  await expect(page.locator("#fa .calendar-title").first()).toHaveText("۱۴۰۵ آذر");
  await expect(page.locator("#fa .date-field-summary")).toContainText("۶ روز");
  await expect(page.locator("#fa .date-field-foot .btn")).toHaveText("پاک کردن");
  expect(await sent(page, "from")).toBe("2026-12-18");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });

  test("the panel is a sheet at the bottom, and a range shows one month", async ({ page }) => {
    await start(page, page$(RANGE));
    await page.locator("#r .date-field-button").click();
    const sheet = panel(page, "r");
    await expect(sheet).toHaveAttribute("data-sheet", "");
    await expect
      .poll(async () => {
        const box = await sheet.boundingBox();
        return [Math.round((box?.y ?? 0) + (box?.height ?? 0)), Math.round(box?.width ?? 0)];
      })
      .toEqual([780, 390]);
    await expect(page.locator("#r .calendar-title")).toHaveCount(1);
    await page.mouse.click(195, 20);
    await expect(sheet).toBeHidden();
  });
});

test("a disabled field has a disabled button, a read-only one none, and it follows a change", async ({ page }) => {
  await start(page, page$(DATE));
  const button = page.locator("#d .date-field-button");
  await page.locator("#due").evaluate((el: HTMLInputElement) => (el.disabled = true));
  await expect(button).toBeDisabled();
  await page.locator("#due").evaluate((el: HTMLInputElement) => {
    el.disabled = false;
    el.readOnly = true;
  });
  await expect(button).toBeHidden();
  await page.locator("#due").evaluate((el: HTMLInputElement) => (el.readOnly = false));
  await expect(button).toBeEnabled();
});

test("unmounting puts the inputs back as they were", async ({ page }) => {
  await start(page, page$(`${DATE}${RANGE}`));
  await page.evaluate(async () => {
    const { dateField } = await import("@abgin/ui/date-field");
    for (const element of document.querySelectorAll<HTMLElement>(".date-field")) dateField.unmount(element);
  });
  await expect(page.locator(".date-field-button, .date-field-panel, .date-field-box")).toHaveCount(0);
  await expect(page.locator("#from")).toHaveAttribute("class", "input");
  await expect(page.locator("#to")).not.toHaveAttribute("class", /./);
  await expect(page.locator("#r > input")).toHaveCount(2);
  await expect(page.locator("#due")).toHaveAttribute("type", "date");
  await expect(page.locator("#to")).not.toHaveAttribute("placeholder", /./);
});

test("no axe violations, closed and open", async ({ page }) => {
  await start(page, page$(`${DATE}${RANGE}${TIME()}`));
  const audit = async (): Promise<void> => {
    const result = await new AxeBuilder({ page })
      .include("#f")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  };
  await audit();
  for (const id of ["d", "r", "t"]) {
    await page.locator(`#${id} .date-field-button`).click();
    await expect(panel(page, id)).toBeVisible();
    // Once it has faded in: halfway, its colors are not yet its own. An animation that was cancelled, as when another
    // takes its place, is over too: its promise rejects with an AbortError, which is not a failure of the field.
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))),
    );
    await audit();
    await page.keyboard.press("Escape");
  }
});
