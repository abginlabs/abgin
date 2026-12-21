// Picker (docs/components/picker.md): wheels of radio rows that scroll and snap, on a band in the middle. Without a
// script a click checks a row and the band marks it. @abgin/ui/picker checks the row that stops on the band, turns a
// wheel to the row you click or reach with the keys, lets a mouse drag a wheel, and moves past rows you cannot choose.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/picker.css"];

const wheel = (
  label: string,
  name: string,
  values: readonly string[],
  checked: string,
  disabled: string[] = [],
): string =>
  `<div class="picker-wheel" role="radiogroup" aria-label="${label}">${values
    .map(
      (v) =>
        `<label class="picker-item"><input type="radio" name="${name}" value="${v}"${v === checked ? " checked" : ""}${
          disabled.includes(v) ? " disabled" : ""
        }><span>${v}</span></label>`,
    )
    .join("")}</div>`;
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));
const time = (dir = "ltr", attributes = ""): string =>
  `<form dir="${dir}" style="inline-size: 320px; padding: 16px"><fieldset class="picker" id="time" ${attributes}>
    <legend class="visually-hidden">Alarm</legend>${wheel("Hour", "hour", HOURS, "7")}${wheel(
      "Minute",
      "minute",
      MINUTES,
      "30",
    )}${wheel("AM or PM", "half", ["AM", "PM"], "AM")}</fieldset></form>`;

/** The value of the row nearest the band of each wheel, and how far that row is from it, in CSS pixels. */
const onBand = (page: Page, picker = "#time"): Promise<{ value: string; off: number }[]> =>
  page.evaluate(
    (picker) =>
      [...document.querySelectorAll<HTMLElement>(`${picker} .picker-wheel`)].map((wheel) => {
        let best = { value: "", off: Infinity };
        for (const item of wheel.querySelectorAll<HTMLElement>(".picker-item")) {
          const off = item.offsetTop + item.offsetHeight / 2 - wheel.scrollTop - wheel.clientHeight / 2;
          if (Math.abs(off) < Math.abs(best.off)) best = { value: item.querySelector("input")!.value, off };
        }
        return best;
      }),
    picker,
  );
/** The values on the band, once every wheel has come to rest on a row. */
const settled = async (page: Page, expected: string[], picker = "#time"): Promise<void> => {
  await expect
    .poll(
      async () => (await onBand(page, picker)).map(({ value, off }) => (Math.abs(off) <= 1 ? value : `${value}~`)),
      {
        timeout: 4000,
      },
    )
    .toEqual(expected);
};
const checked = (page: Page, picker = "#time"): Promise<string[]> =>
  page.evaluate(
    (picker) =>
      [...document.querySelectorAll<HTMLElement>(`${picker} .picker-wheel`)].map(
        (wheel) => wheel.querySelector<HTMLInputElement>("input:checked")?.value ?? "",
      ),
    picker,
  );
const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { picker } = await import("@abgin/ui/picker");
    for (const element of document.querySelectorAll<HTMLElement>(".picker")) picker.mount(element);
  });
/** Counts the `input` and `change` events the form hears. */
const listen = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const heard: string[] = [];
    (window as unknown as { heard: string[] }).heard = heard;
    for (const type of ["input", "change"])
      document.addEventListener(type, (event) => heard.push(`${type}:${(event.target as HTMLInputElement).value}`));
  });
const heard = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { heard: string[] }).heard);
const wheelBox = async (page: Page, index: number, picker = "#time") => {
  const box = (await page.locator(`${picker} .picker-wheel`).nth(index).boundingBox())!;
  const band = (await page.locator(picker).boundingBox())!;
  // The wheel reaches past the picker; the part you can touch is the picker's height.
  return { x: box.x + box.width / 2, y: band.y + band.height / 2, row: 32 };
};

/**
 * Moves the mouse that is down by `distance` in 40 ms and lets go, `pause` milliseconds after it stopped. It runs in the
 * page in one go: sent one by one, the moves of a quick flick can come late on a busy machine, and a mouse that stands
 * still before it lets go does not throw the wheel.
 */
const flick = async (page: Page, x: number, y: number, distance: number, pause = 0): Promise<void> => {
  const pointerId = await page.evaluate(() => (window as unknown as { mouse: number }).mouse);
  await page.evaluate(
    ({ x, y, distance, pause, pointerId }) => {
      const wait = (time: number): void => {
        const until = performance.now() + time;
        while (performance.now() < until);
      };
      const wheel = document.elementFromPoint(x, y)!;
      const send = (type: string, clientY: number): boolean =>
        wheel.dispatchEvent(
          new PointerEvent(type, { pointerId, pointerType: "mouse", bubbles: true, clientX: x, clientY }),
        );
      for (let i = 1; i <= 4; i++) {
        send("pointermove", y + (distance * i) / 4);
        wait(10);
      }
      wait(pause);
      send("pointerup", y + distance);
    },
    { x, y, distance, pause, pointerId },
  );
};

test.describe("without a script", () => {
  test("a click checks a row, the band marks it, and the arrow keys move it", async ({ page }) => {
    await open(page, SHEETS, time());
    const band = await page.evaluate(() => getComputedStyle(document.getElementById("time")!, "::before").display);
    expect(band).toBe("none");
    await page.locator("#time input[name=minute][value='31']").click({ force: true });
    expect(await checked(page)).toEqual(["7", "31", "AM"]);
    const marked = await page.evaluate(() => {
      const text = document.querySelector("#time input[name=minute]:checked")!.nextElementSibling!;
      return getComputedStyle(text).backgroundColor;
    });
    expect(marked).not.toBe("rgba(0, 0, 0, 0)");
    // Safari does not focus a radio you click, so the keys start from the focused row, as they do after Tab.
    await page.locator("#time input[name=minute][value='31']").focus();
    await page.keyboard.press("ArrowDown");
    expect(await checked(page)).toEqual(["7", "32", "AM"]);
  });

  test("a wheel scrolls and snaps a row to the band", async ({ page }) => {
    await open(page, SHEETS, time());
    await page
      .locator("#time .picker-wheel")
      .nth(1)
      .evaluate((wheel) => {
        wheel.scrollTop = 5 * 32 + 9;
      });
    await expect
      .poll(
        async () => {
          const minute = (await onBand(page))[1]!;
          return Math.abs(minute.off) <= 1 ? minute.value : `${minute.value}~`;
        },
        { timeout: 3000 },
      )
      .toBe("05");
    // Nothing checks the row on the band without the script.
    expect(await checked(page)).toEqual(["7", "30", "AM"]);
  });
});

test.describe("with @abgin/ui/picker", () => {
  test("the checked rows start on the band, and a row that stops there is checked", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, SHEETS, time());
    await mount(page);
    await settled(page, ["7", "30", "AM"]);
    expect(await page.locator("#time").getAttribute("data-abgin-picker")).toBe("");
    // The wheels scroll, but Tab skips them for their checked rows, in Firefox too.
    await expect(page.locator("#time .picker-wheel[tabindex='-1']")).toHaveCount(3);
    await listen(page);
    // A scroll, as from a finger or a trackpad, that stops between two rows.
    await page
      .locator("#time .picker-wheel")
      .nth(1)
      .evaluate((wheel) => {
        wheel.scrollBy({ top: 3 * 32 + 10, behavior: "instant" });
      });
    await settled(page, ["7", "33", "AM"]);
    await expect.poll(() => checked(page)).toEqual(["7", "33", "AM"]);
    expect(await heard(page)).toEqual(["input:33", "change:33"]);
    expect(errors).toEqual([]);
  });

  test("a click turns the wheel to the row, and the arrow keys turn it a row at a time", async ({ page }) => {
    await open(page, SHEETS, time());
    await mount(page);
    await settled(page, ["7", "30", "AM"]);
    await listen(page);
    const { x, y, row } = await wheelBox(page, 0);
    await page.mouse.click(x, y + row * 2);
    await settled(page, ["9", "30", "AM"]);
    expect(await checked(page)).toEqual(["9", "30", "AM"]);
    expect(await heard(page)).toEqual(["input:9", "change:9"]);

    await page.keyboard.press("ArrowDown");
    await settled(page, ["10", "30", "AM"]);
    expect(await checked(page)).toEqual(["10", "30", "AM"]);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await settled(page, ["8", "30", "AM"]);
    await page.keyboard.press("Tab");
    await expect(page.locator("#time input[name=minute][value='30']")).toBeFocused();
  });

  test("a mouse drags a wheel and throws it, and the click that ends a drag chooses nothing", async ({ page }) => {
    await open(page, SHEETS, time());
    await mount(page);
    await settled(page, ["7", "30", "AM"]);
    const { x, y, row } = await wheelBox(page, 1);
    // Which pointer the mouse is differs by browser.
    await page.evaluate(() => {
      document.addEventListener("pointerdown", (event) => Object.assign(window, { mouse: event.pointerId }));
    });
    // Slowly up by three rows: the wheel follows and settles three rows on.
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(x, y - (row * 3 * i) / 12);
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(150);
    await page.mouse.up();
    await settled(page, ["7", "33", "AM"]);
    await expect.poll(() => checked(page)).toEqual(["7", "33", "AM"]);
    await expect(page.locator("#time .picker-wheel").nth(1)).not.toHaveAttribute("data-abgin-picker");

    // Held still before you let go, it is no throw: the wheel stays where you put it.
    await page.mouse.move(x, y);
    await page.mouse.down();
    await flick(page, x, y, row * -2, 120);
    await page.mouse.up();
    await settled(page, ["7", "35", "AM"]);
    await expect.poll(() => checked(page)).toEqual(["7", "35", "AM"]);
    await expect(page.locator("#time .picker-wheel").nth(1)).not.toHaveAttribute("data-abgin-picker");

    // A quick flick goes on past where you let go.
    await page.mouse.down();
    await flick(page, x, y, row * -2);
    await page.mouse.up();
    await expect.poll(async () => Number((await checked(page))[1])).toBeGreaterThan(37);
    const [, minute] = await checked(page);
    await settled(page, ["7", minute!, "AM"]);
  });

  test("a wheel moves past rows you cannot choose, and rolls back when the checked row turns disabled", async ({
    page,
  }) => {
    await open(
      page,
      SHEETS,
      `<fieldset class="picker" id="date" style="inline-size: 200px"><legend class="visually-hidden">Day</legend>
        ${wheel("Day", "day", DAYS, "31")}</fieldset>`,
    );
    await mount(page);
    await settled(page, ["31"], "#date");
    await listen(page);
    // February: the 29th to the 31st go gray, and the wheel rolls back to the 28th.
    await page.evaluate(() => {
      for (const day of ["29", "30", "31"])
        document.querySelector<HTMLInputElement>(`#date input[value='${day}']`)!.disabled = true;
    });
    await settled(page, ["28"], "#date");
    expect(await checked(page, "#date")).toEqual(["28"]);
    expect(await heard(page)).toEqual(["input:28", "change:28"]);
    // A scroll that stops on a disabled row moves on to the nearest one you can choose.
    await page.locator("#date .picker-wheel").evaluate((wheel) => {
      wheel.scrollBy({ top: 2 * 32, behavior: "instant" });
    });
    await settled(page, ["28"], "#date");
    expect(await checked(page, "#date")).toEqual(["28"]);
  });

  test("a picker that was hidden puts its checked rows on the band when it shows", async ({ page }) => {
    await open(page, SHEETS, `<div id="box" hidden>${time()}</div>`);
    await mount(page);
    await page.evaluate(() => {
      document.getElementById("box")!.hidden = false;
    });
    await settled(page, ["7", "30", "AM"]);
  });

  test("right-to-left puts the first wheel at the right; turnPicker sets a value without events", async ({ page }) => {
    await open(page, SHEETS, time("rtl"));
    await mount(page);
    const xs = await page
      .locator("#time .picker-wheel")
      .evaluateAll((wheels) => wheels.map((w) => Math.round(w.getBoundingClientRect().x)));
    expect(xs[0]).toBeGreaterThan(xs[1]!);
    expect(xs[1]).toBeGreaterThan(xs[2]!);
    await listen(page);
    await page.evaluate(async () => {
      const { turnPicker } = await import("@abgin/ui/picker");
      turnPicker(document.querySelector<HTMLInputElement>("#time input[name=hour][value='11']")!);
    });
    await settled(page, ["11", "30", "AM"]);
    expect(await heard(page)).toEqual([]);
  });

  test("the rows turn on a drum where the browser links animation to scrolling", async ({ page }) => {
    await open(page, SHEETS, time());
    await mount(page);
    await settled(page, ["7", "30", "AM"]);
    const supported = await page.evaluate(() => window.CSS.supports("animation-timeline: view()"));
    // How much the text of each row faces you: 1 when it does, less as it leans back.
    const facing = (): Promise<number[]> =>
      page.evaluate(() => {
        const items = [...document.querySelectorAll<HTMLElement>("#time .picker-wheel:first-of-type .picker-item")];
        return [items[6], items[8]].map(
          (item) => new DOMMatrix(getComputedStyle(item!.lastElementChild!).transform).m22,
        );
      });
    if (supported) {
      // The row on the band faces you; the one two rows down leans back. Safari can draw the drum a frame after the
      // wheel stops.
      await expect.poll(async () => (await facing())[0]).toBeGreaterThan(0.999);
      expect((await facing())[1]).toBeLessThan(0.95);
    } else expect(await facing()).toEqual([1, 1]);
  });

  test("with reduced motion a wheel turns at once; a disabled picker does nothing; unmounting cleans up", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, SHEETS, time());
    await mount(page);
    await settled(page, ["7", "30", "AM"]);
    const at = await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>("#time input[name=hour][value='12']")!;
      input.click();
      const wheel = input.closest<HTMLElement>(".picker-wheel")!;
      const item = input.parentElement!;
      return Math.round(item.offsetTop + item.offsetHeight / 2 - wheel.scrollTop - wheel.clientHeight / 2);
    });
    expect(at).toBe(0);

    await page.evaluate(() => {
      (document.getElementById("time") as HTMLFieldSetElement).disabled = true;
    });
    const { x, y, row } = await wheelBox(page, 0);
    await page.mouse.click(x, y - row);
    expect(await checked(page)).toEqual(["12", "30", "AM"]);

    await page.evaluate(async () => {
      const { picker } = await import("@abgin/ui/picker");
      picker.unmount(document.getElementById("time")!);
    });
    await expect(page.locator("#time")).not.toHaveAttribute("data-abgin-picker");
    await expect(page.locator("#time .picker-wheel[tabindex]")).toHaveCount(0);
  });
});

test("in a wide form it stops at about the width of a phone", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="field" style="inline-size: 900px"><fieldset class="picker" id="wide">
      <legend class="visually-hidden">Time</legend>
      <div class="picker-wheel" role="radiogroup" aria-label="Hour">
        <label class="picker-item"><input type="radio" name="h" value="1" checked /><span>1</span></label>
      </div></fieldset></div>`,
  );
  const width = await page.locator("#wide").evaluate((picker) => picker.getBoundingClientRect().width);
  const rem = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect(width).toBeCloseTo(24 * rem, 0);
});
