// A form keeps what people put in it after an error (COMPONENT_STANDARD.md, "A form keeps what people put in it"): a
// form the browser refuses, or one a server answers with an error, still holds every value, in every control Abgin
// draws over a native one, and the first wrong field has the focus. Only a reset empties it.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [
  CSS.all,
  ...["calendar", "combobox", "stepper"].map((name) => `/packages/css/dist/components/${name}.css`),
];

const FORM = `<form id="f" style="padding: 24px; display: grid; gap: 16px; max-inline-size: 30rem">
  <div class="field field-validate"><label class="field-label" for="name">Name</label>
    <input class="input" id="name" name="name" required><p class="field-error" hidden></p></div>
  <div class="field field-validate"><label class="field-label" for="mail">Email</label>
    <input class="input" id="mail" name="mail" type="email"><p class="field-error" hidden></p></div>
  <div class="combobox"><select class="select" id="city" name="city" aria-label="City">
    <option value="">Choose</option><option value="tehran">Tehran</option><option value="shiraz">Shiraz</option></select></div>
  <div class="combobox"><select class="select" id="days" name="days" multiple aria-label="Days">
    <option value="sat">Saturday</option><option value="sun">Sunday</option><option value="mon">Monday</option></select></div>
  <div class="combobox"><input class="input" id="topics" name="topics" data-tags aria-label="Topics"></div>
  <div class="stepper"><button type="button" class="stepper-button" tabindex="-1" aria-label="Fewer">−</button>
    <input class="stepper-input" id="guests" name="guests" type="number" min="1" max="9" value="2" aria-label="Guests">
    <button type="button" class="stepper-button" tabindex="-1" aria-label="More">+</button></div>
  <div class="calendar" lang="en-US"><input type="date" id="day" name="day" aria-label="Day" value="2026-12-18"></div>
  <label><input type="checkbox" class="checkbox" id="news" name="news"> News</label>
  <input type="checkbox" class="toggle" id="wifi" name="wifi" aria-label="Wi-Fi">
  <textarea class="textarea" id="note" name="note" aria-label="Note"></textarea>
  <button type="submit" class="btn btn-primary" id="send">Send</button></form>`;

/** What the form holds, as the server would get it. */
const held = (page: Page): Promise<[string, string][]> =>
  page.evaluate(() =>
    [...new FormData(document.getElementById("f") as HTMLFormElement)].map(
      ([k, v]) => [k, typeof v === "string" ? v : v.name] as [string, string],
    ),
  );

test("a form keeps every value when the browser refuses it and when a server answers with an error", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 11, 14, 10));
  const errors = pageErrors(page);
  await open(page, SHEETS, FORM);
  await page.evaluate(async () => {
    const { createScope } = await import("@abgin/core/lifecycle");
    const { autoInit } = await import("@abgin/ui/auto");
    await autoInit(createScope()).ready;
    const form = document.getElementById("f") as HTMLFormElement;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      (window as unknown as { sent: number }).sent = ((window as unknown as { sent?: number }).sent ?? 0) + 1;
    });
  });

  // Fill everything but the name, which is required, through what Abgin draws where it draws something.
  await page.locator("#mail").fill("ada@example.com");
  await page.evaluate(() => {
    const pick = (id: string, values: string[]): void => {
      const select = document.getElementById(id) as HTMLSelectElement;
      for (const option of select.options) option.selected = values.includes(option.value);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    };
    pick("city", ["shiraz"]);
    pick("days", ["sat", "mon"]);
  });
  const typing = page.locator(".combobox:has(#topics) .combobox-type");
  await typing.fill("tea");
  await typing.press("Enter");
  await page.locator(".stepper-button").last().click();
  await page.locator('.calendar [data-date="2026-12-22"]').click();
  await page.locator("#news").check();
  await page.locator("#wifi").check();
  await page.locator("#note").fill("By the window");
  const before = await held(page);
  expect(before).toEqual(
    expect.arrayContaining([
      ["mail", "ada@example.com"],
      ["city", "shiraz"],
      ["days", "sat"],
      ["days", "mon"],
      ["topics", "tea"],
      ["guests", "3"],
      ["day", "2026-12-22"],
      ["news", "on"],
      ["wifi", "on"],
      ["note", "By the window"],
    ]),
  );

  // The browser refuses it: nothing is sent, nothing is lost, and the name has the focus and says why.
  await page.locator("#send").click();
  expect(await page.evaluate(() => (window as unknown as { sent?: number }).sent ?? 0)).toBe(0);
  await expect(page.locator("#name")).toBeFocused();
  await expect(page.locator("#name")).toHaveAttribute("aria-invalid", "true");
  expect(await held(page)).toEqual(before);
  await expect(page.locator(".combobox:has(#days) .combobox-chip")).toHaveCount(2);
  await expect(page.locator(".combobox:has(#topics) .combobox-chip")).toHaveCount(1);

  // Now it goes; the server says the address is taken. Everything stays, and the address says so.
  await page.locator("#name").fill("Ada");
  await page.locator("#send").click();
  expect(await page.evaluate(() => (window as unknown as { sent?: number }).sent)).toBe(1);
  const sent = await held(page);
  await page.evaluate(() => {
    const mail = document.getElementById("mail") as HTMLInputElement;
    mail.setCustomValidity("That address is taken");
    mail.reportValidity();
  });
  await expect(page.locator("#mail")).toBeFocused();
  await expect(page.locator("#mail")).toHaveAttribute("aria-invalid", "true");
  expect(await held(page)).toEqual(sent);

  // Only a reset empties it.
  await page.evaluate(() => {
    (document.getElementById("f") as HTMLFormElement).reset();
  });
  expect(await held(page)).not.toEqual(sent);
  expect(errors).toEqual([]);
});
