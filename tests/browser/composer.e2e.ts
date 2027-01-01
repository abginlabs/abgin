// Composer (docs/components/composer.md): keys and the round button send, files join the form as chips, an answer can be
// stopped, and it stands in one line or two by its own room. The parts of a page in a sidebar are here too: they belong
// to the same page.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const parts = (...names: string[]) => names.map((name) => `/packages/css/dist/components/${name}.css`);
const SHEETS = [CSS.all, ...parts("composer", "chip", "input-group", "progress", "swap")];
const FORM = `<form class="composer" id="form">
  <div class="input input-group input-group-grow"><textarea rows="1" aria-label="Question" name="text"></textarea>
    <div class="input-bar">
      <label class="btn btn-ghost btn-circle composer-add">+<input type="file" name="files" multiple accept=".txt" aria-label="Add a file"></label>
      <button class="btn btn-primary btn-circle composer-send" aria-label="Send" data-stop-label="Halt"><span class="swap" aria-hidden="true"><i>a</i><i>b</i></span></button>
    </div></div></form>`;

async function show(page: Page, width = 700): Promise<void> {
  await open(page, SHEETS, `<div style="inline-size: ${String(width)}px">${FORM}</div>`);
  await page.evaluate(async () => {
    const { composer } = await import("@abgin/ui/composer");
    const form = document.querySelector<HTMLFormElement>("#form")!;
    const told: string[] = [];
    Object.assign(window, { told });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const files = data.getAll("files").map((file) => (file as File).name);
      told.push([data.get("text") as string, ...files.filter(Boolean)].join("|"));
      form.reset();
      form.setAttribute("aria-busy", "true");
    });
    form.addEventListener("abgin:stop", () => {
      told.push("stop");
      form.setAttribute("aria-busy", "false");
    });
    composer.mount(form);
  });
}
const told = (page: Page) => page.evaluate(() => (window as unknown as { told: string[] }).told);
const text = (name: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(name) });

test("Enter sends, Shift with Enter does not, and the round button stops the answer", async ({ page }) => {
  const errors = pageErrors(page);
  await show(page);
  const field = page.getByRole("textbox", { name: "Question" });
  const send = page.locator(".composer-send");
  await expect(send).toHaveAttribute("aria-disabled", "true");
  await field.press("Enter");
  await send.dispatchEvent("click");
  expect(await told(page), "nothing empty is sent").toEqual([]);

  await field.fill("One");
  await field.press("Shift+Enter");
  await field.pressSequentially("Two");
  await expect(field).toHaveValue("One\nTwo");
  await expect(send).toHaveAttribute("aria-disabled", "false");
  await field.press("Enter");
  await expect(field).toHaveValue("");
  await expect(send).toHaveAccessibleName("Halt");
  await expect(page.locator(".swap")).toHaveClass(/swap-on/);
  // The next question can be written already, but not sent.
  await field.fill("Three");
  await field.press("Enter");
  await send.click();
  await expect(send).toHaveAccessibleName("Send");
  expect(await told(page)).toEqual(["One\nTwo", "stop"]);
  await send.click();
  expect(await told(page)).toEqual(["One\nTwo", "stop", "Three"]);
  expect(errors).toEqual([]);
});

test("files are chips that the form sends, and one can be taken out", async ({ page }) => {
  await show(page);
  const picker = page.getByLabel("Add a file").first();
  await picker.setInputFiles([text("a.txt"), text("b.txt")]);
  await picker.setInputFiles([text("c.txt")]);
  const chips = page.locator(".composer-files .chip");
  await expect(chips, "a new choice joins the last one").toHaveText(["a.txt", "b.txt", "c.txt"]);
  await page.getByRole("button", { name: "Remove b.txt" }).click();
  await expect(page.getByRole("button", { name: "Remove c.txt" })).toBeFocused();
  // Dropped: only what `accept` takes.
  await page.locator("#form").evaluate((form) => {
    const data = new DataTransfer();
    data.items.add(new File(["d"], "d.txt"));
    data.items.add(new File(["e"], "e.png"));
    form.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
  });
  await expect(chips).toHaveText(["a.txt", "c.txt", "d.txt"]);
  await page.locator(".composer-send").click();
  await expect(chips).toHaveCount(0);
  expect(await told(page)).toEqual(["|a.txt|c.txt|d.txt"]);
});

test("an app says how far its files are, and the button follows text the page sets by itself", async ({ page }) => {
  await show(page);
  await page
    .getByLabel("Add a file")
    .first()
    .setInputFiles([text("a.txt"), text("b.txt"), text("c.txt")]);
  await page.evaluate(async () => {
    const { setFileState } = await import("@abgin/ui/file-input");
    const input = document.querySelector<HTMLInputElement>("#form [type=file]")!;
    setFileState(input, 0, { progress: 0.4 });
    setFileState(input, input.files![1]!, { state: "done" });
    setFileState(input, 2, { state: "error", message: "Too large" });
  });
  const chips = page.locator(".composer-files .chip");
  await expect(page.getByRole("progressbar", { name: "a.txt" })).toHaveJSProperty("value", 0.4);
  await expect(chips.nth(1)).toHaveAttribute("data-state", "done");
  await expect(chips.nth(2)).toHaveText("c.txtToo large");
  // The others keep what they said when one goes.
  await page.getByRole("button", { name: "Remove a.txt" }).click();
  await expect(chips.first()).toHaveAttribute("data-state", "done");
  for (const name of ["Remove b.txt", "Remove c.txt"]) await page.getByRole("button", { name }).click();

  const send = page.locator(".composer-send");
  const set = (value: string) =>
    page.evaluate((words) => {
      document.querySelector("textarea")!.value = words;
    }, value);
  await set("From the page");
  await expect(send).toHaveAttribute("aria-disabled", "false");
  await set("");
  await expect(send).toHaveAttribute("aria-disabled", "true");
});

test("it stands in one line with room, and in two without", async ({ page }) => {
  for (const [width, lines] of [
    [700, 1],
    [320, 2],
  ] as const) {
    await show(page, width);
    const [words, add, send, box] = await Promise.all(
      ["textarea", ".composer-add", ".composer-send", ".input-group"].map((each) =>
        page.locator(each).evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect),
      ),
    );
    if (!words || !add || !send || !box) throw new Error("A part is missing.");
    expect(add.top >= words.bottom - 1, `${String(width)} px`).toBe(lines === 2);
    expect(send.right).toBeLessThan(box.right);
    // The words stand clear of the round corner, whichever stylesheet came first.
    expect(
      await page.locator("textarea").evaluate((element) => parseFloat(getComputedStyle(element).paddingInlineStart)),
    ).toBeGreaterThan(5);
    expect(Math.round(send.width), "round").toBe(Math.round(send.height));
    if (lines === 1) expect(add.right).toBeLessThanOrEqual(words.left);
    else expect(words.width).toBeGreaterThan(280);
  }
});

test("the parts of the open page unfold in a sidebar, and the one being read is marked", async ({ page }) => {
  const section = (id: string) => `<section id="${id}" style="block-size: 900px">${id}</section>`;
  await open(
    page,
    [CSS.all, ...parts("sidebar")],
    `<nav class="sidebar" aria-label="Main" style="position: fixed; inset: 0 auto 0 0"><ul class="sidebar-menu">
      <li><a class="sidebar-item" id="here" aria-current="page" href="#x">Here</a><ol class="sidebar-parts">
        <li><a class="sidebar-part" href="#one">One</a></li><li><a class="sidebar-part" href="#two">Two</a></li><li><a class="sidebar-part" href="#three">Three</a></li></ol></li>
      <li><a class="sidebar-item" id="there" href="#y">There</a><ol class="sidebar-parts"><li><a class="sidebar-part" href="#four">Four</a></li></ol></li>
    </ul></nav><main>${section("one")}${section("two")}<section id="three" style="block-size: 40px">three</section></main>`,
  );
  await page.evaluate(async () => {
    const { sidebarParts } = await import("@abgin/ui/sidebar-parts");
    for (const list of document.querySelectorAll<HTMLElement>(".sidebar-parts")) sidebarParts.mount(list);
  });
  const now = page.locator('.sidebar-part[aria-current="location"]');
  await expect(now).toHaveText("One");
  await expect(page.getByText("Four")).toBeHidden();
  await page.evaluate(() => {
    scrollTo(0, 850);
  });
  await expect(now).toHaveText("Two");
  await page.evaluate(() => {
    scrollTo(0, 9999);
  });
  await expect(now, "a short last part, at the end of the page").toHaveText("Three");
});
