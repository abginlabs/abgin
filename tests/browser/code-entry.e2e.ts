// Code entry (docs/components/code-entry.md): one ordinary field drawn as a box for each character. maxlength sets how
// many boxes. @abgin/ui/code-entry rings the box the next character goes in and draws a caret in its middle.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/code-entry.css"];
const FIELD = (attributes = 'maxlength="6"', extra = ""): string =>
  `<label for="code">Code</label>
   <div class="code-entry ${extra}" id="boxes"><input id="code" type="text" inputmode="numeric"
     autocomplete="one-time-code" pattern="[0-9]{6}" ${attributes}></div>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { codeEntry } = await import("@abgin/ui/code-entry");
    codeEntry.mount(document.getElementById("boxes")!);
  });
const at = (page: Page): Promise<string> =>
  page.locator("#boxes").evaluate((el) => el.style.getPropertyValue("--ab-code-entry-at"));

test("maxlength sets how many boxes there are, from 4 to 8, and 6 without it", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["", 'maxlength="4"', 'maxlength="6"', 'maxlength="8"']
      .map((a, i) => `<div class="code-entry" id="b${i}"><input aria-label="Code" ${a}></div><br>`)
      .join(""),
  );
  // md: boxes of 44 px, 8 px apart.
  const widths = await page
    .locator(".code-entry")
    .evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().width)));
  expect(widths).toEqual([6 * 52 - 8, 4 * 52 - 8, 6 * 52 - 8, 8 * 52 - 8]);
});

test("each character sits in the middle of its box, and a full code does not scroll", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<div style="padding: 1rem; background: white">${FIELD('maxlength="6"', "")}</div>
     <style>#boxes { --ab-code-entry-border: white; --ab-code-entry-bg: white } #code { color: black }</style>`,
  );
  await page.locator("#code").focus();
  await page.keyboard.type("888888");
  await page.locator("#code").evaluate((input) => {
    input.blur();
  });
  expect(await page.locator("#code").evaluate((input: HTMLInputElement) => input.scrollLeft)).toBe(0);
  const box = (await page.locator("#boxes").boundingBox())!;
  const png = await page.screenshot({ clip: box, animations: "disabled", scale: "css" });
  // The middle of the ink in each box, in CSS pixels from the start of the box.
  const centers = await page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    // Playwright's WebKit on Windows has no OffscreenCanvas.
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const inked = (x: number): boolean => {
      for (let y = 0; y < height; y++) if (data[(y * width + x) * 4]! < 128) return true;
      return false;
    };
    const result: number[] = [];
    for (let i = 0; i < 6; i++) {
      const columns: number[] = [];
      for (let x = i * 52; x < i * 52 + 44; x++) if (inked(x)) columns.push(x - i * 52);
      result.push(columns.length ? (columns[0]! + columns.at(-1)!) / 2 : -1);
    }
    return result;
  }, png.toString("base64"));
  for (const center of centers) expect(Math.abs(center - 22)).toBeLessThanOrEqual(2.5);
  expect(errors).toEqual([]);
});

test("without the script, every box takes the focus color while the field has focus", async ({ page }) => {
  await open(page, SHEETS, FIELD());
  const edge = (): Promise<string> =>
    page.locator("#boxes").evaluate((el) => getComputedStyle(el, "::before").boxShadow);
  const rest = await edge();
  await page.locator("#code").focus();
  await expect.poll(edge).not.toBe(rest);
  // The ring of the script stays hidden.
  expect(await page.locator("#boxes").evaluate((el) => getComputedStyle(el, "::after").opacity)).toBe("0");
});

test("with the script, the ring follows the caret, and a caret blinks in an empty box", async ({ page }) => {
  await open(page, SHEETS, FIELD());
  await mount(page);
  const boxes = page.locator("#boxes");
  await expect(boxes).toHaveAttribute("data-abgin-code-entry", "caret");
  const blinking = (): Promise<boolean> =>
    boxes.evaluate((el) =>
      el.getAnimations({ subtree: true }).some((a) => (a as CSSAnimation).animationName === "ab-code-entry-blink"),
    );
  // Nothing moves while the field waits without focus.
  expect(await blinking()).toBe(false);
  await page.locator("#code").focus();
  await expect.poll(() => boxes.evaluate((el) => getComputedStyle(el, "::after").opacity)).toBe("1");
  expect(await blinking()).toBe(true);
  await page.keyboard.type("123");
  expect(await at(page)).toBe("3");
  expect(await blinking()).toBe(true);
  await page.keyboard.press("ArrowLeft");
  expect(await at(page)).toBe("2");
  // The box under the caret holds a 3, so no caret is drawn there.
  await expect(boxes).toHaveAttribute("data-abgin-code-entry", "");
  await page.keyboard.press("End");
  await page.keyboard.type("456");
  // A full code keeps the ring on the last box.
  expect(await at(page)).toBe("5");
  await expect(boxes).toHaveAttribute("data-abgin-code-entry", "");
  // The ring has moved five boxes along.
  await expect
    .poll(() => boxes.evaluate((el) => parseFloat(getComputedStyle(el, "::after").translate)))
    .toBeCloseTo(5 * 52, 0);
  await page.evaluate(async () => {
    const { codeEntry } = await import("@abgin/ui/code-entry");
    codeEntry.unmount(document.getElementById("boxes")!);
  });
  await expect(boxes).not.toHaveAttribute("data-abgin-code-entry");
});

test("pasting a whole code fills every box, and maxlength stops a longer one", async ({ page }) => {
  await open(page, SHEETS, FIELD());
  await mount(page);
  await page.locator("#code").focus();
  await page.keyboard.insertText("12345678");
  await expect(page.locator("#code")).toHaveValue("123456");
  expect(await page.locator("#code").evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(true);
  expect(await at(page)).toBe("5");
});

test("a wrong code turns the boxes red and shakes them once; with reduced motion they only turn red", async ({
  page,
}) => {
  await open(page, SHEETS, FIELD());
  const edge = (): Promise<string> =>
    page.locator("#boxes").evaluate((el) => getComputedStyle(el, "::before").boxShadow);
  const rest = await edge();
  const shakes = (): Promise<number> => page.locator("#boxes").evaluate((el) => el.getAnimations().length);
  await page.locator("#code").evaluate((input) => {
    input.setAttribute("aria-invalid", "true");
  });
  await expect.poll(edge).not.toBe(rest);
  expect(await shakes()).toBe(1);
  await page.locator("#code").evaluate((input) => {
    input.removeAttribute("aria-invalid");
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("#code").evaluate((input) => {
    input.setAttribute("aria-invalid", "true");
  });
  await expect.poll(edge).not.toBe(rest);
  // Reduced motion: the shake takes no time, so nothing moves.
  await expect.poll(shakes).toBe(0);
});

test("the boxes run left to right on a right-to-left page too", async ({ page }) => {
  await open(page, SHEETS, `<div dir="rtl" lang="fa">${FIELD()}</div>`);
  await mount(page);
  expect(await page.locator("#code").evaluate((input) => getComputedStyle(input).direction)).toBe("ltr");
  await page.locator("#code").focus();
  await page.keyboard.type("12");
  // The ring moves right, to the third box.
  await expect
    .poll(() => page.locator("#boxes").evaluate((el) => parseFloat(getComputedStyle(el, "::after").translate)))
    .toBeCloseTo(2 * 52, 0);
  // The field starts at the left edge of the boxes, so the first digit is in the left box.
  expect((await page.locator("#code").boundingBox())!.x).toBe((await page.locator("#boxes").boundingBox())!.x);
});

test("the example confirms the right code, and empties a wrong one once it has shaken", async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto("/tests/browser/.generated/data-entry.html");
  const code = page.getByRole("textbox", { name: "Enter the code we sent to ••• 4567" });
  const status = page.locator("#code-status");
  await code.pressSequentially("654321");
  await expect(code).toHaveAttribute("aria-invalid", "true");
  await expect(status).toHaveText("That code didn't work. Check it, or wait for a new one.");
  await expect(code).toHaveValue("");
  // Still red, with the ring back on the first box, until the next digit.
  await expect(code).toHaveAttribute("aria-invalid", "true");
  expect(await page.locator("#code-entry").evaluate((el) => el.style.getPropertyValue("--ab-code-entry-at"))).toBe("0");
  await code.pressSequentially("123456");
  await expect(code).not.toHaveAttribute("aria-invalid");
  await expect(status).toHaveText("Confirmed. Welcome back.");
  expect(errors).toEqual([]);
});

test("forced colors keep every box", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Playwright emulates forced colors in Chromium");
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, SHEETS, FIELD());
  expect(await page.locator("#boxes").evaluate((el) => getComputedStyle(el, "::before").boxShadow)).not.toBe("none");
});

for (const design of ["standard", "glass"] as const)
  for (const theme of ["light", "dark"] as const)
    test(`code entry meets automated accessibility checks (${design}, ${theme})`, async ({ page }) => {
      await open(page, SHEETS);
      await page.evaluate(
        ([design, theme]) => {
          Object.assign(document.documentElement.dataset, { design, theme });
        },
        [design, theme] as const,
      );
      await page.evaluate(
        (html) => {
          document.body.innerHTML = html;
        },
        `<main style="padding: 1rem">${FIELD('maxlength="6" value="12"')}
           ${FIELD('maxlength="4" aria-invalid="true"', "code-entry-sm").replaceAll('"code"', '"code2"').replace('id="boxes"', "")}</main>`,
      );
      await mount(page);
      const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
      expect(results.violations).toEqual([]);
    });

test("data-groups shows the code in groups; a pasted code fills every box, and the form gets the digits only", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<form id="f" style="padding: 2rem">
       <label for="code">Code</label>
       <div class="code-entry" id="boxes" data-groups="3 3"><input id="code" name="code" type="text" inputmode="numeric"
         autocomplete="one-time-code" maxlength="6"></div>
     </form>`,
  );
  await mount(page);
  await expect(page.locator("#boxes")).toHaveAttribute("data-abgin-code-entry", /.*/);
  await expect(page.locator("#code")).toHaveAttribute("data-mask", "### ###");
  for (const pasted of ["482 913", "482913"]) {
    await page.locator("#code").fill("");
    await page.locator("#code").focus();
    await page.keyboard.insertText(pasted);
    await expect(page.locator("#code")).toHaveValue("482 913");
    const sent = await page.evaluate(() => [...new FormData(document.getElementById("f") as HTMLFormElement)]);
    expect(sent, pasted).toEqual([["code", "482913"]]);
  }
  // The space between the groups is no box: the caret never stops there.
  await page.locator("#code").fill("");
  await page.keyboard.type("482");
  expect(await page.locator("#code").evaluate((input: HTMLInputElement) => input.selectionStart)).not.toBe(3);
  expect(errors).toEqual([]);
});
