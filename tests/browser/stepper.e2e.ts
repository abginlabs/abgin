// The stepper (docs/components/stepper.md): @abgin/ui/stepper makes its buttons step the number input inside, within the
// input's own range. A mouse steps when you press, a touch when you lift your finger, and holding keeps stepping. Each step
// fires `input`, and a press ends with one `change`. The buttons rest at the ends of the range, the focus stays in the
// input, and screen readers hear the new value.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [CSS.all, `${DIST}/components/stepper.css`, `/packages/styles/dist/glass/stepper.css`];

const markup = (input = 'value="2" min="1" max="5"', root = ""): string => `
  <div style="padding: 3rem" ${root}>
    <div class="stepper" id="s">
      <button type="button" class="stepper-button" id="down" tabindex="-1" aria-label="Fewer tickets">−</button>
      <input class="stepper-input" id="n" type="number" aria-label="Tickets" ${input}>
      <button type="button" class="stepper-button" id="up" tabindex="-1" aria-label="More tickets">+</button>
    </div>
  </div>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { stepper } = await import("@abgin/ui/stepper");
    stepper.mount(document.getElementById("s")!);
    const w = window as unknown as { events: string[] };
    w.events = [];
    for (const type of ["input", "change"])
      document.getElementById("n")!.addEventListener(type, () => w.events.push(type));
  });

const events = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { events: string[] }).events.splice(0));
const value = (page: Page): Promise<string> => page.locator("#n").inputValue();
const resting = (page: Page): Promise<[string | null, string | null]> =>
  page.evaluate(() => [
    document.getElementById("down")!.getAttribute("aria-disabled"),
    document.getElementById("up")!.getAttribute("aria-disabled"),
  ]);

test("a click steps once, within the input's range, and the button at an end rests", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, markup());
  await mount(page);
  expect(await resting(page)).toEqual([null, null]);

  await page.locator("#up").click();
  expect(await value(page)).toBe("3");
  expect(await events(page)).toEqual(["input", "change"]);
  await page.locator("#up").click();
  await page.locator("#up").click();
  expect(await value(page)).toBe("5");
  expect(await resting(page)).toEqual([null, "true"]);
  await events(page);
  // At the end the button changes nothing and fires nothing.
  await page.locator("#up").click({ force: true });
  expect(await value(page)).toBe("5");
  expect(await events(page)).toEqual([]);

  for (let i = 0; i < 4; i++) await page.locator("#down").click();
  expect(await value(page)).toBe("1");
  expect(await resting(page)).toEqual(["true", null]);
  expect(errors).toEqual([]);
});

test("holding a button keeps stepping, faster as you hold, and ends with one change", async ({ page }) => {
  await open(page, SHEETS, markup('value="0" min="0" max="100"'));
  await mount(page);
  const box = (await page.locator("#up").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await value(page)).toBe("1");
  expect(await page.locator("#up").getAttribute("data-abgin-stepper")).toBe("pressed");
  await page.waitForTimeout(1500);
  await page.mouse.up();
  const steps = Number(await value(page));
  // Wait 400 ms, then a step every 150 ms that shortens toward 50 ms: about 9 steps in 1.5 s, and never one per frame.
  expect(steps).toBeGreaterThanOrEqual(5);
  expect(steps).toBeLessThanOrEqual(20);
  const fired = await events(page);
  expect(fired.filter((e) => e === "input")).toHaveLength(steps);
  expect(fired.at(-1)).toBe("change");
  expect(fired.filter((e) => e === "change")).toHaveLength(1);
  expect(await page.locator("#up").getAttribute("data-abgin-stepper")).toBeNull();
  // It stops when you let go.
  await page.waitForTimeout(400);
  expect(Number(await value(page))).toBe(steps);
});

test("a touch steps when the finger lifts, and a touch that turns into a scroll changes nothing", async ({ page }) => {
  await open(page, SHEETS, markup());
  await mount(page);
  const touch = (type: string): Promise<void> =>
    page.evaluate((type) => {
      document
        .getElementById("up")!
        .dispatchEvent(
          new PointerEvent(type, { pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true, button: 0 }),
        );
    }, type);
  await touch("pointerdown");
  expect(await value(page)).toBe("2");
  await touch("pointerup");
  expect(await value(page)).toBe("3");
  expect(await events(page)).toEqual(["input", "change"]);

  await touch("pointerdown");
  await touch("pointercancel");
  expect(await value(page)).toBe("3");
  expect(await events(page)).toEqual([]);
});

test("the keyboard: arrows in the input, and Enter or Space on a button", async ({ page }) => {
  await open(page, SHEETS, markup());
  await mount(page);
  // The input is the tab stop, and its arrow keys are the browser's; the buttons follow its value.
  await page.locator("#n").focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp");
  expect(await value(page)).toBe("5");
  expect(await resting(page)).toEqual([null, "true"]);
  await page.keyboard.press("ArrowDown");
  expect(await resting(page)).toEqual([null, null]);

  await events(page);
  await page.locator("#down").focus();
  await page.keyboard.press("Enter");
  expect(await value(page)).toBe("3");
  await page.keyboard.press("Space");
  expect(await value(page)).toBe("2");
  expect(await events(page)).toEqual(["input", "change", "input", "change"]);
});

test("a mouse press keeps the focus in the input, and screen readers hear the value", async ({ page }) => {
  await open(page, SHEETS, markup());
  await mount(page);
  await page.locator("#n").focus();
  await page.locator("#up").click();
  await expect(page.locator("#n")).toBeFocused();

  // With the focus elsewhere, as on a button that a screen reader pressed, the new value is announced.
  await page.locator("#up").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("4");
  // Words, when the input has them.
  await page.evaluate(() => {
    document.getElementById("n")!.addEventListener("input", (event) => {
      const input = event.target as HTMLInputElement;
      input.setAttribute("aria-valuetext", `${input.value} tickets`);
    });
  });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("5 tickets");
});

test("a disabled or read-only input rests both buttons, and the stepper notices changes to the range", async ({
  page,
}) => {
  await open(page, SHEETS, markup());
  await mount(page);
  await page.evaluate(() => {
    (document.getElementById("n") as HTMLInputElement).disabled = true;
  });
  await expect.poll(() => resting(page)).toEqual(["true", "true"]);
  expect(await page.locator("#s").evaluate((s) => getComputedStyle(s).opacity)).toBe("0.5");
  // The buttons fade with the stepper, not twice.
  expect(await page.locator("#up").evaluate((b) => getComputedStyle(b).opacity)).toBe("1");

  await page.evaluate(() => {
    const input = document.getElementById("n") as HTMLInputElement;
    input.disabled = false;
    input.readOnly = true;
  });
  await expect.poll(() => resting(page)).toEqual(["true", "true"]);
  await page.locator("#up").click({ force: true });
  expect(await value(page)).toBe("2");

  await page.evaluate(() => {
    const input = document.getElementById("n") as HTMLInputElement;
    input.readOnly = false;
    input.max = "2";
  });
  await expect.poll(() => resting(page)).toEqual([null, "true"]);
});

test("without an input inside, the buttons step the input that aria-controls names", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div style="padding: 3rem">
       <label for="size">Text size</label> <input class="input" id="size" type="number" value="17" min="12" max="28">
       <div class="stepper" id="s" role="group" aria-label="Text size">
         <button type="button" class="stepper-button" id="down" aria-controls="size" aria-label="Smaller">−</button>
         <button type="button" class="stepper-button" id="up" aria-controls="size" aria-label="Larger">+</button>
       </div>
     </div>`,
  );
  await page.evaluate(async () => {
    const { stepper } = await import("@abgin/ui/stepper");
    stepper.mount(document.getElementById("s")!);
  });
  await page.locator("#up").click();
  await page.locator("#up").click();
  expect(await page.locator("#size").inputValue()).toBe("19");
  await page.locator("#size").fill("28");
  await page.locator("#size").dispatchEvent("input");
  expect(await resting(page)).toEqual([null, "true"]);
  // A thin line parts the two buttons.
  const line = await page
    .locator("#up")
    .evaluate((b) => [getComputedStyle(b, "::before").content, getComputedStyle(b, "::before").borderInlineStartWidth]);
  expect(line).toEqual(['""', "1px"]);
});

test("step='any' steps by one, and unmounting leaves the buttons as they were", async ({ page }) => {
  await open(page, SHEETS, markup('value="0.5" min="0" max="2" step="any"'));
  await mount(page);
  await page.locator("#up").click();
  expect(await value(page)).toBe("1.5");
  await page.locator("#up").click();
  expect(await value(page)).toBe("2");
  expect(await resting(page)).toEqual([null, "true"]);

  await page.evaluate(async () => {
    const { stepper } = await import("@abgin/ui/stepper");
    stepper.unmount(document.getElementById("s")!);
  });
  expect(await resting(page)).toEqual([null, null]);
  await page.locator("#down").click();
  expect(await value(page)).toBe("2");
});

test("a press lights and sinks its half of the capsule; reduced motion keeps only the light", async ({ page }) => {
  await open(page, SHEETS, markup('value="2" min="0" max="50"'));
  await mount(page);
  await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important }" });
  const look = (): Promise<[string, string]> =>
    page.locator("#up").evaluate((b) => [getComputedStyle(b).scale, getComputedStyle(b).backgroundColor]);
  const rest = await look();
  const box = (await page.locator("#up").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const held = await look();
  await page.mouse.up();
  expect(Number(held[0])).toBeCloseTo(0.94, 2);
  expect(held[1]).not.toBe(rest[1]);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.mouse.down();
  const calm = await look();
  await page.mouse.up();
  expect(calm[0]).toMatch(/^(none|1)$/);
  expect(calm[1]).toBe(held[1]);
});

test("in right-to-left text the − is on the right; in glass the capsule is a glass bar", async ({ page }) => {
  await open(page, SHEETS, markup(undefined, 'dir="rtl" data-style="glass"'));
  const [down, up] = await Promise.all([page.locator("#down").boundingBox(), page.locator("#up").boundingBox()]);
  expect(down!.x).toBeGreaterThan(up!.x);
  const glass = await page.locator("#s").evaluate((s) => getComputedStyle(s).backdropFilter);
  expect(glass).not.toBe("none");
  await page.evaluate(() => {
    document.querySelector("[data-style]")!.setAttribute("data-style", "standard");
  });
  expect(await page.locator("#s").evaluate((s) => getComputedStyle(s).backdropFilter)).toBe("none");
});

test("in a form field it is as wide as its buttons, not the whole field", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="field" style="inline-size: 900px"><label class="field-label" for="n">Reviewers</label>
      <div class="stepper" id="narrow">
        <button type="button" class="stepper-button" tabindex="-1" aria-label="Fewer">−</button>
        <input class="stepper-input" id="n" type="number" value="2" />
        <button type="button" class="stepper-button" tabindex="-1" aria-label="More">+</button>
      </div></div>`,
  );
  const width = await page.locator("#narrow").evaluate((stepper) => stepper.getBoundingClientRect().width);
  expect(width).toBeLessThan(200);
});

test("a unit stands inside the capsule after the value, and the keys still step", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div style="padding: 3rem">
      <div class="stepper" id="s">
        <button type="button" class="stepper-button" id="down" tabindex="-1" aria-label="Less weight">−</button>
        <input class="stepper-input" id="n" type="number" value="72.5" min="30" max="200" step="0.5" aria-label="Weight" />
        <span class="stepper-unit" id="unit">kg</span>
        <button type="button" class="stepper-button" id="up" tabindex="-1" aria-label="More weight">+</button>
      </div>
    </div>`,
  );
  await mount(page);
  const boxes = await page.evaluate(() =>
    ["s", "n", "unit", "up"].map((id) => document.getElementById(id)!.getBoundingClientRect().toJSON() as DOMRect),
  );
  const [capsule, input, unit, up] = boxes;
  if (!capsule || !input || !unit || !up) throw new Error("not drawn");
  expect(unit.left).toBeGreaterThanOrEqual(input.right - 0.5);
  expect(unit.right).toBeLessThanOrEqual(up.left + 0.5);
  expect(unit.top).toBeGreaterThanOrEqual(capsule.top);
  expect(unit.bottom).toBeLessThanOrEqual(capsule.bottom);
  await page.locator("#up").click();
  expect(await value(page)).toBe("73");
  await page.locator("#n").focus();
  await page.keyboard.press("ArrowDown");
  expect(await value(page)).toBe("72.5");
});
