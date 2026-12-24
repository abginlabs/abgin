// The combobox (docs/components/combobox.md): @abgin/ui/combobox turns the datalist of a text field into a list under the
// field. It keeps the suggestions that contain what you typed, ignoring case and accents; the arrow keys move through them,
// Enter or a click puts one in the field, and Escape, Tab, or leaving the field closes the list. The focus never leaves the
// field, and screen readers follow the suggestion the keys are on.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [
  CSS.all,
  `${DIST}/components/avatar.css`,
  `${DIST}/components/chip.css`,
  `${DIST}/components/combobox.css`,
  `/packages/styles/dist/glass/combobox.css`,
];

const CITIES = `
  <option value="Tehran">Capital</option>
  <option value="Tabriz"></option>
  <option value="Isfahan"></option>
  <option value="Shiraz"></option>
  <option value="Zürich"></option>
  <option value="Mashhad" disabled></option>`;

const markup = (extra = "", root = ""): string => `
  <div style="padding: 2rem; inline-size: 20rem" ${root}>
    <label for="city">City</label>
    <div class="combobox" id="c">
      <input class="input" id="city" list="cities" ${extra}>
      <datalist id="cities">${CITIES}</datalist>
    </div>
    <button type="button" id="after">After</button>
  </div>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { combobox } = await import("@abgin/ui/combobox");
    combobox.mount(document.getElementById("c")!);
    const w = window as unknown as { events: string[] };
    w.events = [];
    for (const type of ["input", "change"])
      document.getElementById("city")!.addEventListener(type, (event) => {
        if (event.isTrusted) return;
        w.events.push(type);
      });
  });

const events = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { events: string[] }).events.splice(0));
const shown = (page: Page): Promise<string[]> =>
  page
    .locator(".combobox-list:popover-open [role=option]")
    .evaluateAll((items) => items.map((item) => item.firstChild?.textContent ?? ""));
const activeOption = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const id = document.getElementById("city")!.getAttribute("aria-activedescendant");
    return id ? (document.getElementById(id)?.firstChild?.textContent ?? "missing") : null;
  });

test("the datalist becomes a list box of the page, and goes back when unmounted", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, markup());
  await mount(page);
  const field = page.locator("#city");
  await expect(field).toHaveAttribute("role", "combobox");
  await expect(field).toHaveAttribute("aria-autocomplete", "list");
  await expect(field).toHaveAttribute("aria-expanded", "false");
  await expect(field).toHaveAttribute("autocomplete", "abgin-off");
  await expect(field).not.toHaveAttribute("list");
  const list = page.locator(".combobox-list");
  await expect(list).toHaveAttribute("role", "listbox");
  await expect(list).toHaveAttribute("aria-label", "City");
  expect(await field.getAttribute("aria-controls")).toBe(await list.getAttribute("id"));
  await expect(list).toBeHidden();

  await page.evaluate(async () => {
    const { combobox } = await import("@abgin/ui/combobox");
    combobox.unmount(document.getElementById("c")!);
  });
  await expect(page.locator(".combobox-list")).toHaveCount(0);
  await expect(field).toHaveAttribute("list", "cities");
  for (const name of ["role", "aria-autocomplete", "aria-expanded", "aria-controls", "autocomplete"])
    await expect(field).not.toHaveAttribute(name);
  expect(errors).toEqual([]);
});

test("typing keeps the suggestions that contain it, ignoring case and accents", async ({ page }) => {
  await open(page, SHEETS, markup());
  await mount(page);
  const field = page.locator("#city");
  await field.click();
  // A click shows everything you can pick; a disabled option never shows.
  expect(await shown(page)).toEqual(["Tehran", "Tabriz", "Isfahan", "Shiraz", "Zürich"]);
  await expect(field).toHaveAttribute("aria-expanded", "true");
  await field.pressSequentially("Z");
  expect(await shown(page)).toEqual(["Tabriz", "Shiraz", "Zürich"]);
  await field.fill("");
  await field.pressSequentially("zur");
  expect(await shown(page)).toEqual(["Zürich"]);
  // The label of an option counts too, and shows under its value.
  await field.fill("");
  await field.pressSequentially("capital");
  expect(await shown(page)).toEqual(["Tehran"]);
  await expect(page.locator(".combobox-option small")).toHaveText("Capital");
  // Nothing matches: the list closes.
  await field.pressSequentially("x");
  await expect(page.locator(".combobox-list")).toBeHidden();
  await expect(field).toHaveAttribute("aria-expanded", "false");
});

test("the arrow keys move through the suggestions and Enter puts one in the field", async ({ page }) => {
  await open(page, SHEETS, markup());
  await mount(page);
  const field = page.locator("#city");
  await field.focus();
  // ArrowDown opens the list at the first suggestion, ArrowUp at the last, and both go round.
  await page.keyboard.press("ArrowDown");
  expect(await activeOption(page)).toBe("Tehran");
  await expect(page.locator("[aria-selected=true]")).toHaveCount(1);
  await page.keyboard.press("ArrowUp");
  expect(await activeOption(page)).toBe("Zürich");
  await page.keyboard.press("ArrowDown");
  expect(await activeOption(page)).toBe("Tehran");
  await page.keyboard.press("ArrowDown");
  expect(await activeOption(page)).toBe("Tabriz");
  // Typing starts over, with no suggestion marked.
  await page.keyboard.type("r");
  expect(await activeOption(page)).toBeNull();
  expect(await shown(page)).toEqual(["Tehran", "Tabriz", "Shiraz", "Zürich"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await events(page);
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("Tabriz");
  expect(await events(page)).toEqual(["input", "change"]);
  await expect(page.locator(".combobox-list")).toBeHidden();
  await expect(field).toBeFocused();
  await expect(field).not.toHaveAttribute("aria-activedescendant");
  // Alt+ArrowDown opens the list without marking a suggestion, and Alt+ArrowUp closes it.
  await field.fill("");
  await page.keyboard.press("Alt+ArrowDown");
  await expect(page.locator(".combobox-list")).toBeVisible();
  expect(await activeOption(page)).toBeNull();
  await page.keyboard.press("Alt+ArrowUp");
  await expect(page.locator(".combobox-list")).toBeHidden();
});

test("a click on a suggestion puts it in the field, and the focus stays there", async ({ page }) => {
  await open(page, SHEETS, markup());
  await mount(page);
  const field = page.locator("#city");
  await field.click();
  await field.pressSequentially("sh");
  await events(page);
  await page.locator(".combobox-option", { hasText: "Shiraz" }).click();
  await expect(field).toHaveValue("Shiraz");
  await expect(field).toBeFocused();
  expect(await events(page)).toEqual(["input", "change"]);
  await expect(page.locator(".combobox-list")).toBeHidden();
  // What is in the field already is not suggested again.
  await field.click();
  await expect(page.locator(".combobox-list")).toBeHidden();
});

test("Escape, Tab, and a click elsewhere close the list; Escape leaves the dialog open", async ({ page }) => {
  await open(page, SHEETS, `<dialog id="d">${markup()}</dialog>`);
  await page.evaluate(() => {
    (document.getElementById("d") as HTMLDialogElement).showModal();
  });
  await mount(page);
  const field = page.locator("#city");
  const list = page.locator(".combobox-list");
  await field.focus();
  await page.keyboard.press("ArrowDown");
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await expect(page.locator("#d")).toHaveAttribute("open");
  await expect(field).toHaveValue("");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await expect(list).toBeHidden();
  await expect(page.locator("#after")).toBeFocused();
  await field.click();
  await expect(list).toBeVisible();
  const dialog = await page.locator("#d").boundingBox();
  if (!dialog) throw new Error("not drawn");
  await page.mouse.click(dialog.x + 4, dialog.y + 4);
  await expect(list).toBeHidden();
  // With the list closed, Escape is the dialog's again.
  await field.focus();
  await page.keyboard.press("Escape");
  await expect(page.locator("#d")).not.toHaveAttribute("open");
});

for (const dir of ["ltr", "rtl"] as const) {
  test(`the list opens under the field, at least as wide, from its start edge in ${dir}`, async ({ page }) => {
    await open(page, SHEETS, markup("", `dir="${dir}"`));
    await page.addStyleTag({ content: "* { transition: none !important }" });
    await mount(page);
    await page.locator("#city").click();
    const list = page.locator(".combobox-list");
    await expect(list).toBeVisible();
    const [field, box] = await Promise.all([page.locator("#city").boundingBox(), list.boundingBox()]);
    if (!field || !box) throw new Error("not drawn");
    expect(box.y).toBeGreaterThanOrEqual(field.y + field.height);
    expect(box.y).toBeLessThan(field.y + field.height + 16);
    expect(box.width).toBeGreaterThanOrEqual(field.width - 0.5);
    if (dir === "ltr") expect(box.x).toBeCloseTo(field.x, 0);
    else expect(box.x + box.width).toBeCloseTo(field.x + field.width, 0);
  });
}

test("the list follows the datalist when its options change", async ({ page }) => {
  await open(page, SHEETS, markup());
  await mount(page);
  await page.locator("#city").click();
  await page.locator("#city").pressSequentially("tab");
  expect(await shown(page)).toEqual(["Tabriz"]);
  // Results that arrive later, such as a search on a server.
  await page.evaluate(() => {
    const option = document.createElement("option");
    option.value = "Tabas";
    document.getElementById("cities")!.append(option);
  });
  await expect.poll(() => shown(page)).toEqual(["Tabriz", "Tabas"]);
});

test("a disabled or read-only field shows no list", async ({ page }) => {
  for (const extra of ["disabled", "readonly"]) {
    await open(page, SHEETS, markup(extra));
    await mount(page);
    await page.locator("#city").click({ force: true });
    await page
      .locator("#city")
      .press("ArrowDown")
      .catch(() => undefined);
    await expect(page.locator(".combobox-list")).toBeHidden();
  }
});

test("only the list of the page shows: no field keeps a datalist, and the browser fills nothing in", async ({
  page,
}) => {
  // Chrome and Firefox show saved addresses over a field they take for a city even with autocomplete="off"; a token they
  // don't know stops them. Every kind is checked: suggestions, a select you can search, and tags.
  await open(
    page,
    SHEETS,
    `${markup()}
    <div class="combobox" id="s"><select class="select" id="country"><option>Iran</option><option>France</option></select></div>
    <div class="combobox" id="t"><input class="input" id="topics" name="topics" list="cities" data-tags></div>
    <div class="combobox" id="o"><input class="input" id="own" list="cities" autocomplete="address-level2"></div>`,
  );
  const ids = ["c", "s", "t", "o"];
  await page.evaluate(async (ids) => {
    const { combobox } = await import("@abgin/ui/combobox");
    for (const id of ids) combobox.mount(document.getElementById(id)!);
  }, ids);
  await expect(page.locator("#s .combobox-field")).toHaveCount(1);
  await expect(page.locator("#t .combobox-type")).toHaveCount(1);
  await page.locator("#s .combobox-field").click();
  await expect(page.locator("#s .combobox-search")).toBeFocused();
  expect(await page.locator(".combobox input[list]").count()).toBe(0);
  const quiet = await page
    .locator("#c input, #s .combobox-search, #t .combobox-type")
    .evaluateAll((inputs) => inputs.map((input) => input.getAttribute("autocomplete")));
  expect(quiet).toEqual(["abgin-off", "abgin-off", "abgin-off"]);
  // A value of the author's own stays.
  await expect(page.locator("#own")).toHaveAttribute("autocomplete", "address-level2");

  await page.evaluate(async (ids) => {
    const { combobox } = await import("@abgin/ui/combobox");
    for (const id of ids) combobox.unmount(document.getElementById(id)!);
  }, ids);
  await expect(page.locator("#city")).toHaveAttribute("list", "cities");
  await expect(page.locator("#topics")).toHaveAttribute("list", "cities");
  await expect(page.locator("#city")).not.toHaveAttribute("autocomplete");
  await expect(page.locator(".combobox-field")).toHaveCount(0);
});

test("without a script the browser's own suggestions stay", async ({ page }) => {
  await open(page, SHEETS, markup());
  await expect(page.locator("#city")).toHaveAttribute("list", "cities");
  await expect(page.locator(".combobox-list")).toHaveCount(0);
  // The wrapper is a block, so the field still fills its place.
  const [field, wrapper] = await Promise.all([page.locator("#city").boundingBox(), page.locator("#c").boundingBox()]);
  expect(field?.width).toBeCloseTo(wrapper?.width ?? 0, 0);
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true });

  test("a tap shows the list, each suggestion is a 44 px target, and a tap picks one", async ({ page }) => {
    await open(page, SHEETS, markup());
    await page.addStyleTag({ content: "* { transition: none !important }" });
    await mount(page);
    // Firefox does not emulate `pointer: coarse`; there the targets of a fine pointer apply.
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    await page.locator("#city").tap();
    await expect(page.locator(".combobox-list")).toBeVisible();
    const heights = await page
      .locator(".combobox-option")
      .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().height));
    for (const height of heights) expect(height).toBeGreaterThanOrEqual(coarse ? 44 : 24);
    await page.locator(".combobox-option", { hasText: "Isfahan" }).tap();
    await expect(page.locator("#city")).toHaveValue("Isfahan");
    await expect(page.locator("#city")).toBeFocused();
    await expect(page.locator(".combobox-list")).toBeHidden();
  });
});

test("moving through a long list scrolls only the list, never the page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS, `<div style="block-size: 80vh"></div>${markup()}<div style="block-size: 150vh"></div>`);
  await page.locator("#cities").evaluate((list) => {
    for (let i = 0; i < 40; i++) list.insertAdjacentHTML("beforeend", `<option value="Town ${String(i)}"></option>`);
  });
  await mount(page);
  await page.locator("#city").scrollIntoViewIfNeeded();
  await page.locator("#city").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".combobox-list")).toBeVisible();
  const before = await page.evaluate(() => window.scrollY);
  for (let i = 0; i < 25; i++) await page.keyboard.press("ArrowDown");
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  const where = (): Promise<string> =>
    page.evaluate(() => {
      const list = document.querySelector(".combobox-list") as HTMLElement;
      const id = document.getElementById("city")?.getAttribute("aria-activedescendant") ?? "";
      const l = list.getBoundingClientRect();
      const r = document.getElementById(id)?.getBoundingClientRect();
      const inside = !!r && r.top >= l.top - 1 && r.bottom <= l.bottom + 1;
      return `${inside ? "inside" : "outside"}, scrolled ${list.scrollTop > 0 ? "yes" : "no"}`;
    });
  await expect.poll(where).toBe("inside, scrolled yes");
});
