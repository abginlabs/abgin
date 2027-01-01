// Choosing with the combobox (docs/components/combobox.md): a <select> you can search, a <select multiple> with chips,
// tags typed into an <input data-tags>, a field that takes only a value from its list, and options that come from the
// application. Without the script each one is the browser's own control and sends what it always sends.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors, settled } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [
  CSS.all,
  // The picture of a person is an avatar (combobox.json, requires).
  `${DIST}/components/avatar.css`,
  `${DIST}/components/chip.css`,
  `${DIST}/components/combobox.css`,
  `/packages/styles/dist/glass/combobox.css`,
];

const SELECT = `
  <label for="country">Country</label>
  <div class="combobox" id="s">
    <select class="select" id="country" name="country">
      <option value="">Choose a country</option>
      <optgroup label="Asia">
        <option value="ir" data-detail="Tehran">Iran</option>
        <option value="jp" data-detail="Tokyo">Japan</option>
      </optgroup>
      <optgroup label="Europe">
        <option value="fr" data-detail="Paris" disabled>France</option>
        <option value="de" data-detail="Berlin">Germany</option>
      </optgroup>
    </select>
  </div>`;

const MANY = (max = 'data-max="3"'): string => `
  <label for="people">People</label>
  <div class="combobox" id="m">
    <select class="select" id="people" name="people" multiple ${max}>
      <option value="ana" data-avatar selected>Ana Rahimi</option>
      <option value="bo" selected>Bo Karimi</option>
      <option value="cy">Cy Ahmadi</option>
      <option value="di">Di Moradi</option>
      <option value="ed" disabled>Ed Jafari</option>
    </select>
  </div>`;

const TAGS = `
  <form id="f">
    <label for="topics">Topics</label>
    <div class="combobox" id="t">
      <input class="input" id="topics" name="topics" data-tags data-max="4" value="design" list="ideas">
      <datalist id="ideas"><option value="motion"></option><option value="research"></option></datalist>
    </div>
  </form>`;

const page$ = (body: string, size = "22rem"): string =>
  `<div style="padding: 2rem; inline-size: ${size}">${body}</div>`;

/** Mounts the combobox on every wrapper, and keeps the events the controls send. */
const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { combobox } = await import("@abgin/ui/combobox");
    const w = window as unknown as { sent: string[]; asked: { query: string; more: boolean }[] };
    w.sent = [];
    w.asked = [];
    for (const element of document.querySelectorAll<HTMLElement>(".combobox")) {
      combobox.mount(element);
      element.addEventListener("change", (event) => {
        if (!event.isTrusted) w.sent.push((event.target as HTMLElement).id);
      });
      element.addEventListener("abgin:options", (event) => {
        w.asked.push((event as CustomEvent<{ query: string; more: boolean }>).detail);
      });
    }
  });

const sent = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { sent: string[] }).sent.splice(0));
const asked = (page: Page): Promise<{ query: string; more: boolean }[]> =>
  page.evaluate(() => (window as unknown as { asked: { query: string; more: boolean }[] }).asked.splice(0));
/** The names of the options the panel shows. */
const rows = (page: Page, id: string): Promise<string[]> =>
  page
    .locator(`#${id} .combobox-panel:popover-open [role=option] .combobox-text > span`)
    .evaluateAll((items) => items.map((item) => item.textContent));
const marked = (page: Page, id: string): Promise<string | null> =>
  page.evaluate((id) => {
    const search = document.querySelector(`#${id} .combobox-search`);
    const row = document.getElementById(search?.getAttribute("aria-activedescendant") ?? "");
    return row?.querySelector(".combobox-text > span")?.textContent ?? null;
  }, id);
const values = (page: Page, id: string): Promise<string[]> =>
  page.evaluate(
    (id) => [...(document.getElementById(id) as HTMLSelectElement).selectedOptions].map((option) => option.value),
    id,
  );

test.describe("a select you can search", () => {
  test("stands in for the select, which stays in the form", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, SHEETS, page$(SELECT));
    await mount(page);
    const field = page.locator("#s .combobox-field");
    await expect(field).toHaveAttribute("role", "combobox");
    await expect(field).toHaveAttribute("aria-haspopup", "listbox");
    await expect(field).toHaveAttribute("aria-expanded", "false");
    await expect(field).toHaveText("Choose a country");
    await expect(field).toHaveAccessibleName("Country");
    await expect(page.locator("#country")).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator("#country")).toHaveClass(/combobox-native/);
    // The label hands the focus on to the field.
    await page.locator("label[for=country]").click();
    await expect(field).toBeFocused();

    await page.evaluate(async () => {
      const { combobox } = await import("@abgin/ui/combobox");
      combobox.unmount(document.getElementById("s")!);
    });
    await expect(page.locator("#s .combobox-field, #s .combobox-panel")).toHaveCount(0);
    await expect(page.locator("#country")).not.toHaveAttribute("aria-hidden");
    await expect(page.locator("#country")).not.toHaveAttribute("tabindex");
    await expect(page.locator("#country")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("opens with a search box: groups, a second line, a disabled option, and the match marked", async ({ page }) => {
    await open(page, SHEETS, page$(SELECT));
    await mount(page);
    await page.locator("#s .combobox-field").click();
    await expect(page.locator("#s .combobox-panel")).toBeVisible();
    await expect(page.locator("#s .combobox-field")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#s .combobox-search")).toBeFocused();
    expect(await rows(page, "s")).toEqual(["Iran", "Japan", "France", "Germany"]);
    await expect(page.locator("#s .combobox-header")).toHaveText(["Asia", "Europe"]);
    await expect(page.locator("#s [role=group]").first()).toHaveAccessibleName("Asia");
    await expect(page.locator("#s [role=option]", { hasText: "France" })).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator("#s [role=option]", { hasText: "Iran" }).locator("small")).toHaveText("Tehran");

    // The second line is searched too, and what matches is marked, ignoring case.
    await page.keyboard.type("BER");
    expect(await rows(page, "s")).toEqual(["Germany"]);
    await expect(page.locator("#s .combobox-match")).toHaveText("Ber");
    expect(await marked(page, "s")).toBe("Germany");
    await page.keyboard.type("x");
    expect(await rows(page, "s")).toEqual([]);
    await expect(page.locator("#s .combobox-empty")).toHaveText("No matches");
    await expect(page.locator("#s .combobox-empty")).toBeVisible();
  });

  test("the keys move past what cannot be chosen, and Enter chooses", async ({ page }) => {
    await open(page, SHEETS, page$(SELECT));
    await mount(page);
    const field = page.locator("#s .combobox-field");
    await field.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#s .combobox-panel")).toBeVisible();
    await page.keyboard.press("ArrowDown");
    expect(await marked(page, "s")).toBe("Iran");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    // France is disabled.
    expect(await marked(page, "s")).toBe("Germany");
    await page.keyboard.press("ArrowDown");
    expect(await marked(page, "s")).toBe("Iran");
    await page.keyboard.press("End");
    expect(await marked(page, "s")).toBe("Germany");
    await page.keyboard.press("Home");
    expect(await marked(page, "s")).toBe("Iran");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.locator("#s .combobox-panel")).toBeHidden();
    await expect(field).toBeFocused();
    await expect(field).toHaveText("Japan");
    expect(await values(page, "country")).toEqual(["jp"]);
    expect(await sent(page)).toEqual(["country"]);

    // A letter on the field opens the search with it; the chosen one is marked when it opens again.
    await page.keyboard.press("g");
    await expect(page.locator("#s .combobox-search")).toHaveValue("g");
    expect(await rows(page, "s")).toEqual(["Germany"]);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Enter");
    expect(await marked(page, "s")).toBe("Japan");
    await expect(page.locator("#s [role=option]", { hasText: "Japan" })).toHaveAttribute("aria-selected", "true");
  });

  test("a click chooses; a click outside or Tab closes without choosing", async ({ page }) => {
    await open(page, SHEETS, `${page$(SELECT)}<button type="button" id="after">After</button>`);
    await mount(page);
    await page.locator("#s .combobox-field").click();
    await page.locator("#s [role=option]", { hasText: "Germany" }).click();
    await expect(page.locator("#s .combobox-field")).toHaveText("Germany");
    expect(await values(page, "country")).toEqual(["de"]);
    // A click on the disabled one does nothing.
    await page.locator("#s .combobox-field").click();
    await settled(page);
    await page.locator("#s [role=option]", { hasText: "France" }).click({ force: true });
    await expect(page.locator("#s .combobox-panel")).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(page.locator("#s .combobox-panel")).toBeHidden();
    await page.locator("#s .combobox-field").click();
    await page.keyboard.press("Tab");
    await expect(page.locator("#s .combobox-panel")).toBeHidden();
    expect(await values(page, "country")).toEqual(["de"]);
  });

  test("a disabled select does not open, and follows a change of the select", async ({ page }) => {
    await open(page, SHEETS, page$(SELECT));
    await mount(page);
    await page.evaluate(() => {
      const select = document.getElementById("country") as HTMLSelectElement;
      select.value = "ir";
      select.dispatchEvent(new Event("change"));
    });
    await expect(page.locator("#s .combobox-field")).toHaveText("Iran");
    await page.evaluate(() => {
      (document.getElementById("country") as HTMLSelectElement).disabled = true;
    });
    const field = page.locator("#s .combobox-field");
    await expect(field).toHaveAttribute("aria-disabled", "true");
    await expect(field).toHaveAttribute("tabindex", "-1");
    await field.click({ force: true });
    await expect(page.locator("#s .combobox-panel")).toBeHidden();
  });
});

test.describe("a select of many", () => {
  test("shows a chip for each choice, counts them, and keeps to the limit", async ({ page }) => {
    // Room for both names in any system font: Linux's are wider, and at 22rem the second chip went to the count. A
    // narrow field is in "the chips that do not fit on one line are counted".
    await open(page, SHEETS, page$(MANY(), "26rem"));
    await mount(page);
    const chips = page.locator("#m .combobox-field .combobox-chip:not([hidden])");
    await expect(chips.locator(".combobox-chip-text")).toHaveText(["Ana Rahimi", "Bo Karimi"]);
    await expect(chips.first().locator(".combobox-picture:not(.avatar-square)")).toHaveText("AR");
    await expect(chips.first().locator(".combobox-remove")).toHaveAccessibleName("Remove Ana Rahimi");
    await page.locator("#m .combobox-field").click({ position: { x: 4, y: 4 } });
    await expect(page.locator("#m [role=listbox]")).toHaveAttribute("aria-multiselectable", "true");
    await expect(page.locator("#m .combobox-count")).toHaveText("2 of 3");
    // A third fills it: the others cannot be chosen, and nor can Select all.
    await page.locator("#m [role=option]", { hasText: "Cy Ahmadi" }).click();
    await expect(page.locator("#m .combobox-panel")).toBeVisible();
    await expect(page.locator("#m .combobox-count")).toHaveText("3 of 3");
    await expect(page.locator("#m [role=option]", { hasText: "Di Moradi" })).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator("#m .combobox-foot .btn").first()).toBeDisabled();
    expect(await values(page, "people")).toEqual(["ana", "bo", "cy"]);
    expect(await sent(page)).toEqual(["people"]);
    // Enter on a chosen one takes it away.
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    expect(await values(page, "people")).toEqual(["bo", "cy"]);
    await expect(chips).toHaveCount(2);
  });

  test("Backspace takes the last chip, a chip's button takes its own, and Clear and Select all take every one", async ({
    page,
  }) => {
    await open(page, SHEETS, page$(MANY()));
    await mount(page);
    const chips = page.locator("#m .combobox-field .combobox-chip");
    await page.locator("#m .combobox-field").focus();
    await page.keyboard.press("Backspace");
    await expect(chips).toHaveCount(1);
    expect(await values(page, "people")).toEqual(["ana"]);
    await chips.first().locator(".combobox-remove").click();
    await expect(chips).toHaveCount(0);
    await expect(page.locator("#m .combobox-placeholder")).toBeVisible();
    await page.locator("#m .combobox-field").click();
    await page.getByRole("button", { name: "Select all" }).click();
    // Up to the limit, and never a disabled one.
    expect(await values(page, "people")).toEqual(["ana", "bo", "cy"]);
    await expect(page.locator("#m .combobox-search")).toBeFocused();
    await page.keyboard.press("Backspace");
    expect(await values(page, "people")).toEqual(["ana", "bo"]);
    await page.getByRole("button", { name: "Clear" }).click();
    expect(await values(page, "people")).toEqual([]);
    await expect(page.locator("#m .combobox-count")).toHaveText("0 of 3");
  });

  test("the chips that do not fit on one line are counted", async ({ page }) => {
    await open(page, SHEETS, `<div style="inline-size: 14rem">${page$(MANY(""))}</div>`);
    await mount(page);
    await page.evaluate(() => {
      for (const option of (document.getElementById("people") as HTMLSelectElement).options)
        if (!option.disabled) option.selected = true;
      document.getElementById("people")!.dispatchEvent(new Event("change"));
    });
    const field = page.locator("#m .combobox-field");
    const more = field.locator(".combobox-more");
    await expect(more).toBeVisible();
    const hidden = await field.locator(".combobox-chip[hidden]").count();
    expect(hidden).toBeGreaterThan(0);
    await expect(more).toHaveText(`+${String(hidden)}`);
    // One line: every chip that shows, and the count, sit on the same line.
    const middles = await field.locator(".combobox-chip:not([hidden]), .combobox-more").evaluateAll((items) =>
      items.map((item) => {
        const box = item.getBoundingClientRect();
        return box.top + box.height / 2;
      }),
    );
    for (const middle of middles) expect(Math.abs(middle - (middles[0] ?? 0))).toBeLessThan(2);
  });

  test("in Persian the initials keep apart and the counts are in Persian digits", async ({ page }) => {
    await open(
      page,
      SHEETS,
      page$(`<div dir="rtl" lang="fa">
        <label for="hamkaran">همکاران</label>
        <div class="combobox" id="fa" data-count="{count} از {max}">
          <select class="select" id="hamkaran" name="hamkaran" multiple data-max="3">
            <option value="mina" data-avatar selected>مینا رحیمی</option>
            <option value="reza" data-avatar selected>رضا مرادی</option>
            <option value="sara" data-avatar>سارا احمدی</option>
          </select>
        </div>
      </div>`),
    );
    await mount(page);
    // A zero-width non-joiner between the two letters, so they don't join into a word.
    await expect(page.locator("#fa .combobox-field .combobox-picture:not(.avatar-square)").first()).toHaveText(
      "م\u2009ر",
    );
    await page.locator("#fa .combobox-field").click({ position: { x: 4, y: 4 } });
    await expect(page.locator("#fa .combobox-count")).toHaveText("2 از 3");
  });
});

test.describe("tags", () => {
  test("Enter, a comma, and a paste make tags; the form gets them joined", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, SHEETS, page$(TAGS));
    await mount(page);
    const typing = page.locator("#t .combobox-type");
    await expect(typing).toHaveAccessibleName("Topics");
    await expect(page.locator("#t .combobox-chip-text")).toHaveText(["design"]);
    await typing.click();
    await typing.pressSequentially("ui");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Enter");
    await typing.pressSequentially("type,");
    await expect(page.locator("#topics")).toHaveValue("design, ui, type");
    await expect(typing).toHaveValue("");
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData("text/plain", "grid; color\nicons");
      const paste = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
      Object.defineProperty(paste, "clipboardData", { value: data });
      document.querySelector("#t .combobox-type")!.dispatchEvent(paste);
    });
    // Four at most: the rest is refused, and the field takes no more.
    await expect(page.locator("#topics")).toHaveValue("design, ui, type, grid");
    await expect(typing).toHaveJSProperty("readOnly", true);
    expect(await sent(page)).toContain("topics");
    expect(errors).toEqual([]);
  });

  test("a tag twice is refused, Backspace takes the last, and a reset brings back the first", async ({ page }) => {
    await open(page, SHEETS, page$(TAGS));
    await mount(page);
    const typing = page.locator("#t .combobox-type");
    await typing.click();
    await typing.pressSequentially("DESIGN,");
    await expect(page.locator("#topics")).toHaveValue("design");
    await expect(page.locator("#t .combobox-chip")).toHaveCount(1);
    await typing.pressSequentially("ux,");
    await page.keyboard.press("Backspace");
    await expect(page.locator("#topics")).toHaveValue("design");
    await expect(page.locator("#t .combobox-chip")).toHaveCount(1);
    await typing.pressSequentially("ux,");
    await page.locator("#t .combobox-remove").first().click();
    await expect(page.locator("#topics")).toHaveValue("ux");
    await expect(typing).toBeFocused();
    await page.evaluate(() => {
      (document.getElementById("f") as HTMLFormElement).reset();
    });
    await expect(page.locator("#t .combobox-chip-text")).toHaveText(["design"]);
    // A page that sets the field by itself, as Livewire does.
    await page.locator("#topics").evaluate((input: HTMLInputElement) => {
      input.value = "ui, design, glass";
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect(page.locator("#t .combobox-chip-text")).toHaveText(["ui", "design", "glass"]);
    await expect(page.locator("#topics")).toHaveValue("ui, design, glass");
  });

  test("a suggestion picked from the list becomes a tag, and a tag already there is not suggested", async ({
    page,
  }) => {
    await open(page, SHEETS, page$(TAGS));
    await mount(page);
    const typing = page.locator("#t .combobox-type");
    await typing.click();
    await typing.pressSequentially("o");
    const list = page.locator("#t .combobox-list:popover-open .combobox-option");
    await expect(list).toHaveText(["motion"]);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.locator("#topics")).toHaveValue("design, motion");
    await typing.pressSequentially("o");
    await expect(page.locator("#t .combobox-list")).toBeHidden();
  });
});

test("only from the list: anything else is wrong, in the field's words, and the list's spelling wins", async ({
  page,
}) => {
  await open(
    page,
    SHEETS,
    page$(`
      <div class="field" data-strict="Pick a branch from the list.">
        <label for="branch">Branch</label>
        <div class="combobox" id="b">
          <input class="input" id="branch" name="branch" list="branches" data-strict>
          <datalist id="branches"><option value="main"></option><option value="Develop"></option></datalist>
        </div>
      </div>
      <button type="button" id="after">After</button>`),
  );
  await mount(page);
  const field = page.locator("#branch");
  await field.fill("nope");
  await page.locator("#after").focus();
  expect(await field.evaluate((input: HTMLInputElement) => input.validationMessage)).toBe(
    "Pick a branch from the list.",
  );
  await field.fill("develop");
  await page.locator("#after").focus();
  await expect(field).toHaveValue("Develop");
  expect(await field.evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(true);
  // Empty is for `required` to say.
  await field.fill("");
  await page.locator("#after").focus();
  expect(await field.evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(true);
});

test.describe("options from your application", () => {
  const SERVER = page$(`
    <label for="who">Assignee</label>
    <div class="combobox" id="v" data-options="server">
      <select class="select" id="who" name="who"><option value="">Find a person</option></select>
    </div>`);

  test("asks with one event a moment after the last key, waits, and can ask for more", async ({ page }) => {
    await open(page, SHEETS, SERVER);
    await mount(page);
    await page.locator("#v .combobox-field").click();
    // Nothing to show yet: it asks at once for the first options, and says it waits.
    await expect(page.locator("#v .combobox-loading")).toBeVisible();
    await expect(page.locator("#v .combobox-panel")).toHaveAttribute("aria-busy", "true");
    await expect.poll(() => asked(page)).toEqual([{ query: "", more: false }]);
    await page.keyboard.type("ar", { delay: 30 });
    await expect.poll(() => asked(page)).toEqual([{ query: "ar", more: false }]);
    // The application answers by changing the options, and tells that it has more.
    await page.evaluate(() => {
      const select = document.getElementById("who") as HTMLSelectElement;
      select.append(new Option("Arash Karimi", "arash"), new Option("Sara Ahmadi", "sara"));
      document.getElementById("v")!.setAttribute("data-more", "");
    });
    await expect(page.locator("#v .combobox-panel")).toHaveAttribute("aria-busy", "false");
    await expect(page.locator("#v .combobox-loading")).toBeHidden();
    // The application has searched: every option it sent shows.
    expect(await rows(page, "v")).toEqual(["Arash Karimi", "Sara Ahmadi"]);
    await page.locator("#v .combobox-load").click();
    await expect.poll(() => asked(page)).toEqual([{ query: "ar", more: true }]);
    await expect(page.locator("#v .combobox-search")).toBeFocused();
    // The same options again change nothing in the page: the application says which question it has answered.
    await page.keyboard.type("a");
    await expect.poll(() => asked(page)).toEqual([{ query: "ara", more: false }]);
    await expect(page.locator("#v .combobox-panel")).toHaveAttribute("aria-busy", "true");
    await page.evaluate(() => {
      document.getElementById("v")!.setAttribute("data-answer", "ara");
    });
    await expect(page.locator("#v .combobox-panel")).toHaveAttribute("aria-busy", "false");
    // What a server finds wrong is on the field people see.
    await page.evaluate(() => {
      document.getElementById("who")!.setAttribute("aria-invalid", "true");
    });
    await expect(page.locator("#v .combobox-field")).toHaveAttribute("aria-invalid", "true");
  });

  test("a datalist field asks too, and shows a row for more", async ({ page }) => {
    await open(
      page,
      SHEETS,
      page$(`
        <label for="city">City</label>
        <div class="combobox" id="d" data-options="server">
          <input class="input" id="city" list="cities"><datalist id="cities"></datalist>
        </div>`),
    );
    await mount(page);
    await page.locator("#city").click();
    await page.keyboard.type("te");
    await expect.poll(() => asked(page)).toEqual([{ query: "te", more: false }]);
    await expect(page.locator("#d .combobox-list")).toHaveAttribute("aria-busy", "true");
    await page.evaluate(() => {
      document.getElementById("cities")!.innerHTML = '<option value="Tehran"></option><option value="Tabriz"></option>';
      document.getElementById("d")!.setAttribute("data-more", "");
    });
    const options = page.locator("#d .combobox-list:popover-open .combobox-option");
    await expect(options).toHaveText(["Tehran", "Tabriz", "Load more"]);
    await options.last().click();
    await expect.poll(() => asked(page)).toEqual([{ query: "te", more: true }]);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });

  test("the options open as a sheet at the bottom, with the search at its top", async ({ page }) => {
    await open(page, SHEETS, page$(MANY()));
    await mount(page);
    await page.locator("#m .combobox-field").tap({ position: { x: 4, y: 4 } });
    const panel = page.locator("#m .combobox-panel");
    await expect(panel).toHaveAttribute("data-sheet", "");
    await expect(page.locator("#m .combobox-search")).toBeFocused();
    // It slides up from the bottom edge, and stays on it.
    await expect
      .poll(async () => {
        const box = await panel.boundingBox();
        return [Math.round((box?.y ?? 0) + (box?.height ?? 0)), Math.round(box?.width ?? 0)];
      })
      .toEqual([780, 390]);
    const search = await page.locator("#m .combobox-search").boundingBox();
    const first = await page.locator("#m [role=option]").first().boundingBox();
    expect(search?.y ?? 0).toBeLessThan(first?.y ?? 0);
    // A tap on the dimmed page closes it.
    await page.mouse.click(195, 40);
    await expect(panel).toBeHidden();
  });
});

test("without a script the select, the select of many, and the tags field are the browser's own", async ({ page }) => {
  await open(page, SHEETS, page$(`${SELECT}${MANY()}${TAGS}`));
  await expect(page.locator(".combobox-field, .combobox-panel")).toHaveCount(0);
  await expect(page.locator("#country")).toBeVisible();
  await expect(page.locator("#people")).toBeVisible();
  await expect(page.locator("#topics")).toBeVisible();
  await expect(page.locator("#topics")).toHaveValue("design");
  await expect(page.locator("#topics")).toHaveAttribute("list", "ideas");
});

test("no axe violations, closed and open", async ({ page }) => {
  await open(page, SHEETS, page$(`${SELECT}${MANY()}${TAGS}`));
  await mount(page);
  const audit = async (): Promise<void> => {
    // An option that has just become active fades its fill in; contrast is read once it is there.
    await settled(page);
    const result = await new AxeBuilder({ page })
      .include(".combobox")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    // The owner's choice (2026-12-22): Chrome ignores autocomplete="off" for saved addresses, so the fields the script
    // types in get "abgin-off", which axe calls invalid. Only that rule, and only on those fields, is let through.
    const own = (node: { html: string }): boolean => node.html.includes('autocomplete="abgin-off"');
    const found = result.violations
      .map((v) => ({ ...v, nodes: v.id === "autocomplete-valid" ? v.nodes.filter((n) => !own(n)) : v.nodes }))
      .filter((v) => v.nodes.length);
    expect(found.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  };
  await audit();
  await page.locator("#s .combobox-field").click();
  await page.keyboard.press("ArrowDown");
  await audit();
  await page.keyboard.press("Escape");
  await page.locator("#m .combobox-field").click({ position: { x: 4, y: 4 } });
  await audit();
});
