// Typing with a format (docs/components/input-group.md#typing-with-a-format, @abgin/ui/input-format): numbers and money
// in the marks of the language, patterns for phones, cards, postcodes and your own, and dates, times and the end of a card.
// People see the formatted text, a form gets the plain value, the caret stays where it was, Persian and Arabic digits are
// read, and what is wrong is told in the browser's words.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/input-group.css"];

/** Mounts the script on every input-format, and waits until each is a text field of its own. */
async function mount(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const { inputFormat } = await import("@abgin/ui/input-format");
    for (const input of document.querySelectorAll<HTMLElement>(".input-format")) inputFormat.mount(input);
  });
  for (const input of await page.locator(".input-format").all())
    await expect(input).not.toHaveAttribute("type", /^(number|date|time)$/);
}
/** The plain value, as a form gets it. */
const plain = (input: Locator): Promise<string> =>
  input.evaluate(async (el) => (await import("@abgin/ui/input-format")).readValue(el as HTMLInputElement));
/** Types into an empty field, then leaves it, as people do. */
async function enter(input: Locator, text: string, leave = true): Promise<void> {
  await input.fill("");
  await input.pressSequentially(text);
  if (leave) await input.blur();
}
const field = (attributes: string, lang = "en-US"): string =>
  `<form id="form" lang="${lang}"><label for="x">Field</label><input class="input input-format" id="x" name="x" ${attributes}></form>`;

test("money shows the marks of the language while you type, and the form gets the plain number", async ({ page }) => {
  await open(page, SHEETS, field('type="number" data-format="money" data-currency="USD"'));
  await mount(page);
  const input = page.locator("#x");
  await enter(input, "1234.5", false);
  await expect(input).toHaveValue("1,234.5");
  await input.blur();
  await expect(input).toHaveValue("1,234.50");
  // As a number field sends what it shows: the cents too.
  expect(await plain(input)).toBe("1234.50");
  expect(await page.evaluate(() => new FormData(document.querySelector("form")!).get("x"))).toBe("1234.50");
});

test("German marks, the currency on its side, and a pasted price in any marks", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div lang="de-DE" class="input input-group"><input class="input-format" id="x" aria-label="Preis" data-format="money" data-currency="EUR"><span class="input-currency" id="cur"></span></div>`,
  );
  await mount(page);
  const input = page.locator("#x");
  await expect(page.locator("#cur")).toHaveText("€");
  await expect(page.locator("#cur")).toHaveAttribute("data-side", "end");
  await enter(input, "98765,4");
  await expect(input).toHaveValue("98.765,40");
  expect(await plain(input)).toBe("98765.40");
  await input.fill("");
  await input.focus();
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/plain", "$1,234.56");
    const el = document.getElementById("x") as HTMLInputElement;
    const paste = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
    // Firefox gives a paste a script makes an empty clipboard of its own.
    Object.defineProperty(paste, "clipboardData", { value: data });
    el.dispatchEvent(paste);
    el.value = "$1,234.56";
    el.setSelectionRange(el.value.length, el.value.length);
    el.dispatchEvent(new InputEvent("input", { inputType: "insertFromPaste", bubbles: true }));
  });
  await expect(input).toHaveValue("1.234,56");
});

test("a number keeps its range and step: no minus above zero, arrows step, and what is wrong is told", async ({
  page,
}) => {
  await open(page, SHEETS, field('type="number" min="0" max="500" step="5" value="120" data-format="number"'));
  await mount(page);
  const input = page.locator("#x");
  await expect(input).toHaveValue("120");
  await expect(input).toHaveAttribute("inputmode", "numeric");
  await input.press("ArrowUp");
  await expect(input).toHaveValue("125");
  await enter(input, "-7");
  await expect(input).toHaveValue("7");
  expect(await input.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false);
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await enter(input, "1000");
  await expect(input).toHaveValue("1,000");
  const message = await input.evaluate((el: HTMLInputElement) => el.validationMessage);
  expect(message).not.toBe("");
  await enter(input, "250");
  expect(await input.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(true);
  await expect(input).not.toHaveAttribute("aria-invalid");
});

test("the words of the field replace the browser's", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="field" data-max="Up to 500 seats."><label for="x">Seats</label><input class="input input-format" id="x" data-format="number" max="500"></div>`,
  );
  await mount(page);
  const input = page.locator("#x");
  await enter(input, "600");
  const words = () => input.evaluate((el: HTMLInputElement) => el.validationMessage);
  expect(await words()).toBe("Up to 500 seats.");

  // The one message under a field that shows its errors by itself counts too.
  await open(
    page,
    SHEETS,
    `<div class="field field-validate"><label for="x">Card</label><input class="input input-format" id="x" data-format="card"><p class="field-error" hidden>Type the 16 digits.</p></div>`,
  );
  await mount(page);
  await enter(input, "4242");
  expect(await words()).toBe("Type the 16 digits.");
});

test("Persian and Arabic digits are read everywhere, and data-digits=native shows them", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<form lang="fa-IR"><input class="input input-format" id="a" aria-label="a" data-format="number"><input class="input input-format" id="b" aria-label="b" data-format="number" data-digits="native"></form>`,
  );
  await mount(page);
  await enter(page.locator("#a"), "۱۲۳۴٥");
  await expect(page.locator("#a")).toHaveValue("12,345");
  expect(await plain(page.locator("#a"))).toBe("12345");
  await enter(page.locator("#b"), "2450000");
  await expect(page.locator("#b")).toHaveValue("۲٬۴۵۰٬۰۰۰");
  expect(await plain(page.locator("#b"))).toBe("2450000");
});

test("a pattern of your own adds its fixed characters, and an unfinished one is wrong", async ({ page }) => {
  await open(page, SHEETS, field('data-mask="\\A\\B-####" placeholder="AB-1042"'));
  await mount(page);
  const input = page.locator("#x");
  await expect(input).toHaveAttribute("inputmode", "numeric");
  await enter(input, "1042");
  await expect(input).toHaveValue("AB-1042");
  expect(await plain(input)).toBe("AB-1042");
  await enter(input, "10");
  await expect(input).toHaveValue("AB-10");
  expect(await input.evaluate((el: HTMLInputElement) => el.validity.patternMismatch || el.validity.customError)).toBe(
    true,
  );
  await expect(input).toHaveAttribute("aria-invalid", "true");
});

test("deleting a fixed character deletes the one typed next to it, and the caret stays", async ({ page }) => {
  await open(page, SHEETS, field('data-format="card"'));
  await mount(page);
  const input = page.locator("#x");
  await enter(input, "42424242", false);
  // While you type, the space after a full group comes by itself.
  await expect(input).toHaveValue("4242 4242 ");
  // The caret after the space, then Backspace: the space would come right back, so the 2 before it goes.
  await input.evaluate((el: HTMLInputElement) => {
    el.setSelectionRange(5, 5);
  });
  await input.press("Backspace");
  await expect(input).toHaveValue("4244 242");
  expect(await input.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(3);
  // Typed in the middle, the caret stays behind the new digit, and past the space when the digit filled its group.
  await input.press("9");
  await expect(input).toHaveValue("4249 4242 ");
  expect(await input.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(5);
  await input.evaluate((el: HTMLInputElement) => {
    el.setSelectionRange(1, 1);
  });
  await input.press("1");
  await expect(input).toHaveValue("4124 9424 2");
  expect(await input.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(2);
});

test("phones, cards and postcodes find their pattern from what is typed", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<form lang="en-US">
      <input class="input input-format" id="tel" aria-label="Phone" data-format="phone">
      <div class="input input-group"><input class="input-format" id="card" aria-label="Card" data-format="card"><span class="input-brand" id="brand"></span></div>
      <input class="input input-format" id="post" aria-label="Postcode" data-format="postcode" data-country="CA">
    </form>`,
  );
  await mount(page);
  const tel = page.locator("#tel");
  await expect(tel).toHaveAttribute("type", "tel");
  await expect(tel).toHaveAttribute("autocomplete", "tel");
  await enter(tel, "+989123456789");
  await expect(tel).toHaveValue("+98 912 345 6789");
  expect(await plain(tel)).toBe("+989123456789");
  await enter(tel, "+491512345678");
  await expect(tel).toHaveValue("+49 151 234 5678");

  const card = page.locator("#card");
  await expect(card).toHaveAttribute("autocomplete", "cc-number");
  await enter(card, "4242424242424242");
  await expect(card).toHaveValue("4242 4242 4242 4242");
  await expect(page.locator("#brand")).toHaveText("Visa");
  expect(await plain(card)).toBe("4242424242424242");
  await enter(card, "378282246310005");
  await expect(card).toHaveValue("3782 822463 10005");
  await expect(page.locator("#brand")).toHaveText("Amex");

  const post = page.locator("#post");
  await enter(post, "k1a0b1");
  await expect(post).toHaveValue("K1A 0B1");
});

test("a country picked in the same group sets the pattern of the number", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="input input-group" dir="ltr"><select class="input-addon" id="code" aria-label="Country code"><option data-mask="### ### ####">+1</option><option data-mask="## ## ## ## ##">+33</option></select><input class="input-format" id="x" aria-label="Phone" type="tel" value="5551234567"></div>`,
  );
  await mount(page);
  const input = page.locator("#x");
  await expect(input).toHaveValue("555 123 4567");
  await page.locator("#code").selectOption("+33");
  await expect(input).toHaveValue("55 51 23 45 67");
});

test("a date in the order of the language, its zero and mark coming by themselves", async ({ page }) => {
  await open(page, SHEETS, field('type="date" data-format="date" value="2026-12-21"'));
  await mount(page);
  const input = page.locator("#x");
  await expect(input).toHaveValue("12/21/2026");
  expect(await plain(input)).toBe("2026-12-21");
  await expect(input).toHaveAttribute("placeholder", /^12\/31\/\d{4}$/);
  await enter(input, "4", false);
  await expect(input).toHaveValue("04/");
  await enter(input, "4526");
  await expect(input).toHaveValue("04/05/2026");
  expect(await plain(input)).toBe("2026-04-05");
  // A day that doesn't exist sends nothing, and is wrong.
  await enter(input, "02302026");
  expect(await plain(input)).toBe("");
  await expect(input).toHaveAttribute("aria-invalid", "true");
});

test("German and Persian dates, and the Persian calendar", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<input lang="de-DE" class="input input-format" id="de" aria-label="Tag" data-format="date" value="2026-12-21">
     <input lang="fa-IR" class="input input-format" id="fa" aria-label="روز" data-format="date" value="2026-12-21">`,
  );
  await mount(page);
  await expect(page.locator("#de")).toHaveValue("21.12.2026");
  await expect(page.locator("#fa")).toHaveValue("1405/09/30");
  await enter(page.locator("#fa"), "14050101");
  expect(await plain(page.locator("#fa"))).toBe("2026-03-21");
});

test("a time and the end of a card", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<input class="input input-format" id="t" aria-label="Time" type="time" min="09:00" max="17:00" data-format="time">
     <input class="input input-format" id="e" aria-label="Good until" data-format="expiry">`,
  );
  await mount(page);
  const time = page.locator("#t");
  await enter(time, "930");
  await expect(time).toHaveValue("09:30");
  expect(await plain(time)).toBe("09:30");
  await enter(time, "1830");
  expect(await time.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false);
  const end = page.locator("#e");
  await expect(end).toHaveAttribute("autocomplete", "cc-exp");
  const valid = () => end.evaluate((el: HTMLInputElement) => el.validity.valid);
  const year = String(new Date().getFullYear() + 2).slice(2);
  await enter(end, `12${year}`);
  await expect(end).toHaveValue(`12/${year}`);
  expect(await plain(end)).toBe(`12/${year}`);
  expect(await valid()).toBe(true);
  await enter(end, "0120");
  expect(await valid(), "a month that has passed").toBe(false);
});

test("each change fires abgin:value, a reset goes back, and without the script the field is the browser's", async ({
  page,
}) => {
  await open(page, SHEETS, field('type="number" data-format="number" value="1500"'));
  await mount(page);
  const input = page.locator("#x");
  await expect(input).toHaveValue("1,500");
  await input.fill("");
  await page.evaluate(() => {
    const all: unknown[] = [];
    Object.assign(window, { heard: all });
    document.addEventListener("abgin:value", (event) => all.push((event as CustomEvent).detail));
  });
  await input.pressSequentially("2500");
  await input.blur();
  // One for each change of the value: 2, 25, 250, 2500.
  const heard = await page.evaluate(() => (window as unknown as { heard: unknown[] }).heard);
  expect(heard).toHaveLength(4);
  expect(heard.at(-1)).toEqual({ value: "2500", text: "2,500" });
  await page.evaluate(() => {
    (document.getElementById("form") as HTMLFormElement).reset();
  });
  await expect(input).toHaveValue("1,500");
  // Let go, it is a number field again, with the plain value.
  await page.evaluate(async () => {
    const { inputFormat } = await import("@abgin/ui/input-format");
    inputFormat.unmount(document.getElementById("x")!);
  });
  await expect(input).toHaveAttribute("type", "number");
  await expect(input).toHaveValue("1500");
});

test("formatted fields pass the automated accessibility checks", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<main><label for="x">Amount</label><div class="input input-group"><span class="input-currency"></span><input class="input-format" id="x" data-format="money" data-currency="USD" value="48"></div>
     <label for="d">Day</label><input class="input input-format" id="d" data-format="date" value="2026-12-21"></main>`,
  );
  await mount(page);
  const results = await new AxeBuilder({ page }).include("main").analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});
