// Color field (docs/components/color-field.md): a `<div class="color-field">` with an `<input type="color">`, which goes
// to the form, and a text input for its code. @abgin/ui/color-field keeps the two in step: the picker writes the code in
// oklch(), a code people type or paste moves the picker once it is whole (a hex or rgb() becomes oklch() when they
// leave), and a code that is no color is marked only when they leave it. Presets are color wells in the same field.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [
  CSS.all,
  `${DIST}/components/color-field.css`,
  `/packages/styles/dist/glass/color-field.css`,
  `${DIST}/components/color-well.css`,
];

const BLUE = "oklch(62.425% 0.20558 255.49)";
const GREEN = "oklch(75.555% 0.20825 146.98)";
const FIELD = (look = "", size = ""): string => `
  <div class="field ${look}">
    <label class="field-label" for="code">Accent</label>
    <div class="color-field ${size}" id="c">
      <input class="color-field-swatch" id="swatch" type="color" name="accent" value="#0a84ff" aria-label="Pick a color" />
      <input class="color-field-code" id="code" value="" spellcheck="false" autocomplete="off" />
    </div>
    <fieldset class="color-well-group" id="presets">
      <legend class="visually-hidden">Presets</legend>
      <input class="color-well color-well-sm" type="radio" value="oklch(62.425% 0.20558 255.49)" aria-label="Blue" />
      <input class="color-well color-well-sm" type="radio" value="oklch(75.555% 0.20825 146.98)" aria-label="Green" id="green" />
    </fieldset>
  </div>`;
const FORM = (body = FIELD()): string =>
  `<form id="f" style="padding: 2rem; inline-size: 24rem">${body}</form><button type="button" id="after">After</button>`;

const start = async (page: Page, body = FORM()): Promise<string[]> => {
  const errors = pageErrors(page);
  await open(page, SHEETS, body);
  await page.evaluate(async () => {
    const { colorField } = await import("@abgin/ui/color-field");
    for (const element of document.querySelectorAll<HTMLElement>(".color-field")) colorField.mount(element);
  });
  return errors;
};
const swatch = (page: Page): Promise<string> => page.locator("#swatch").inputValue();
const code = (page: Page): Promise<string> => page.locator("#code").inputValue();

test("the code shows the color of the picker in oklch(), and follows it", async ({ page }) => {
  const errors = await start(page);
  expect(await code(page)).toBe(BLUE);
  await page.locator("#swatch").evaluate((input: HTMLInputElement) => {
    input.value = "#ff375f";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(await code(page)).toBe("oklch(65.772% 0.2317 16.02)");
  expect(errors).toEqual([]);
});

test("a code typed moves the picker once it is whole, and is written out when people leave", async ({ page }) => {
  await start(page);
  await page.locator("#code").fill("");
  await page.locator("#code").pressSequentially("#f8");
  expect(await swatch(page)).toBe("#0a84ff");
  await page.keyboard.type("0");
  expect(await swatch(page)).toBe("#ff8800");
  // While people type, the code stays as they wrote it.
  expect(await code(page)).toBe("#f80");
  // Leaving the field writes a hex as the same color in oklch().
  await page.keyboard.press("Tab");
  expect(await code(page)).toBe("oklch(74.42% 0.18117 56.46)");
});

test("an oklch() code moves the picker and stays as typed; an rgb() one becomes oklch()", async ({ page }) => {
  await start(page);
  await page.locator("#code").fill("oklch(70% 0.15 160)");
  expect(await swatch(page)).toBe("#23ba7d");
  await page.keyboard.press("Tab");
  expect(await code(page)).toBe("oklch(70% 0.15 160)");
  await expect(page.locator("#code")).not.toHaveAttribute("aria-invalid", /./);
  await page.locator("#code").fill("rgb(10 132 255)");
  expect(await swatch(page)).toBe("#0a84ff");
  await page.keyboard.press("Tab");
  expect(await code(page)).toBe(BLUE);
  // A code from the theme maker gives back the very same pixels.
  await expect(page.locator("#presets input").first()).toBeChecked();
});

test("a pasted code counts with or without its #, in any case", async ({ page }) => {
  await start(page);
  for (const [text, color] of [
    ["30d158", "#30d158"],
    ["#BF5AF2", "#bf5af2"],
    [" 0a84ff ", "#0a84ff"],
  ] as const) {
    await page.locator("#code").fill("");
    await page.locator("#code").focus();
    await page.keyboard.insertText(text);
    expect(await swatch(page), text).toBe(color);
  }
});

test("a code that is no color is marked only once people leave it; left empty it shows the color again", async ({
  page,
}) => {
  await start(page);
  await page.locator("#code").fill("");
  await page.locator("#code").pressSequentially("#zz");
  await expect(page.locator("#code")).not.toHaveAttribute("aria-invalid", /./);
  await page.keyboard.press("Tab");
  await expect(page.locator("#code")).toHaveAttribute("aria-invalid", "true");
  expect(await swatch(page)).toBe("#0a84ff");
  await page.locator("#code").fill("");
  await page.keyboard.press("Tab");
  await expect(page.locator("#code")).not.toHaveAttribute("aria-invalid", /./);
  expect(await code(page)).toBe(BLUE);
});

test("a preset sets the color, and a color that is a preset picks it", async ({ page }) => {
  await start(page);
  await expect(page.locator("#presets input").first()).toBeChecked();
  await page.locator("#green").check();
  expect(await swatch(page)).toBe("#30d158");
  expect(await code(page)).toBe(GREEN);
  await page.locator("#code").fill("#0a84ff");
  await expect(page.locator("#presets input").first()).toBeChecked();
  // The script paints each preset in its own value.
  expect(await page.locator("#green").evaluate((el) => el.style.getPropertyValue("--ab-color-well-color"))).toBe(GREEN);
});

test("the form gets the picker's value, and nothing from the code", async ({ page }) => {
  await start(page);
  await page.locator("#code").fill("#f80");
  const sent = await page.evaluate(() => [...new FormData(document.getElementById("f") as HTMLFormElement)]);
  expect(sent).toEqual([["accent", "#ff8800"]]);
});

test("without the script the swatch is the browser's own color input, and still goes to the form", async ({ page }) => {
  await open(page, SHEETS, FORM());
  await expect(page.locator("#swatch")).toHaveAttribute("type", "color");
  const sent = await page.evaluate(() => [...new FormData(document.getElementById("f") as HTMLFormElement)]);
  expect(sent).toEqual([["accent", "#0a84ff"]]);
});

test("in every look the field is as tall as an input, and the swatch keeps clear of its edges", async ({ page }) => {
  const looks = ["field-box", "field-filled", "field-outline", "field-underline", "field-ghost", "field-solo"];
  await start(
    page,
    FORM(
      looks
        .map(
          (look) => `<div class="${look}" data-look="${look}">
            <input class="input" aria-label="Name" />
            <div class="color-field"><input class="color-field-swatch" type="color" aria-label="Pick a color" /><input class="color-field-code" aria-label="Code" /></div>
          </div>`,
        )
        .join(""),
    ),
  );
  const measured = await page.evaluate(() =>
    [...document.querySelectorAll("[data-look]")].map((look) => {
      const field = look.querySelector(".color-field")!.getBoundingClientRect();
      const input = look.querySelector(".input")!.getBoundingClientRect();
      const swatch = look.querySelector(".color-field-swatch")!.getBoundingClientRect();
      return {
        look: look.getAttribute("data-look"),
        height: Math.round(field.height - input.height),
        top: swatch.top - field.top > 1,
        bottom: field.bottom - swatch.bottom > 1,
      };
    }),
  );
  for (const each of measured) expect(each, each.look ?? "").toMatchObject({ height: 0, top: true, bottom: true });
});

test("no axe violations", async ({ page }) => {
  await start(page);
  const result = await new AxeBuilder({ page })
    .include("#f")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
});
