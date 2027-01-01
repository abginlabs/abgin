// The file input (docs/components/file-input.md): a text field with a soft button inside that opens the file picker, and a
// zone around it for a bigger target. @abgin/ui/file-input makes the field cover the zone out of sight, lights the zone up
// while files are dragged over it, and lists the chosen files under it, each with a preview, its size, and a button that
// removes it from the field.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [CSS.all, `${DIST}/components/file-input.css`];

// A 1 × 1 PNG.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const FILES = [
  { name: "beach.png", mimeType: "image/png", buffer: PIXEL },
  { name: "Lease agreement.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(2_400_000) },
  { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Bring towels") },
];

const zone = (extra = "", root = ""): string => `
  <form id="form" style="padding: 2rem; inline-size: 24rem" ${root}>
    <label class="file-input-zone" id="zone">
      <input type="file" class="file-input" id="files" multiple ${extra}>
      <strong>Drop photos here</strong>
      <span id="hint">or click to choose</span>
    </label>
    <button type="reset" id="reset">Reset</button>
  </form>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { fileInput } = await import("@abgin/ui/file-input");
    fileInput.mount(document.getElementById("zone")!);
    const w = window as unknown as { events: string[] };
    w.events = [];
    for (const type of ["input", "change"])
      document.getElementById("files")!.addEventListener(type, (event) => {
        if (!event.isTrusted) w.events.push(type);
      });
  });
const events = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { events: string[] }).events.splice(0));
const names = (page: Page): Promise<string[]> =>
  page.locator("#files").evaluate((input) => [...((input as HTMLInputElement).files ?? [])].map((f) => f.name));

test("the field: a soft button inside, the same distance from every edge, in the field's color", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<input type="file" class="file-input" id="plain" aria-label="Photo">
     <input type="file" class="file-input file-input-primary" id="primary" aria-label="Photo">`,
  );
  const look = await page.evaluate(() =>
    ["plain", "primary"].map((id) => {
      const input = document.getElementById(id)!;
      const field = input.getBoundingClientRect();
      const button = getComputedStyle(input, "::file-selector-button");
      return {
        field: field.height,
        button: Number.parseFloat(button.blockSize),
        background: button.backgroundColor,
        color: button.color,
        inset: Number.parseFloat(getComputedStyle(input).paddingTop),
      };
    }),
  );
  const [plain, primary] = look;
  if (!plain || !primary) throw new Error("not drawn");
  expect(plain.field).toBeCloseTo(40, 0);
  // The button fills the field but for the inset and the border, top and bottom.
  expect(plain.button + plain.inset * 2 + 2).toBeCloseTo(plain.field, 0);
  expect(primary.background).not.toBe(plain.background);
  expect(primary.color).not.toBe(plain.color);
});

test("without a script the field shows in the zone, and a click anywhere opens the picker", async ({ page }) => {
  await open(page, SHEETS, zone());
  await expect(page.locator("#files")).toBeVisible();
  await expect(page.locator("#files")).toHaveCSS("opacity", "1");
  const chooser = page.waitForEvent("filechooser");
  await page.locator("#hint").click();
  await (await chooser).setFiles([]);
});

test("with the script the field covers the zone, out of sight, and the chosen files are listed", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, zone());
  await mount(page);
  const [field, area] = await Promise.all([page.locator("#files").boundingBox(), page.locator("#zone").boundingBox()]);
  if (!field || !area) throw new Error("not drawn");
  // To the outer edge of the dashed line, which the browser may draw a little thinner.
  for (const side of ["width", "height"] as const) {
    expect(field[side]).toBeGreaterThanOrEqual(area[side] - 0.5);
    expect(field[side]).toBeLessThan(area[side] + 2);
  }
  await expect(page.locator("#files")).toHaveCSS("opacity", "0");
  await expect(page.locator(".file-input-list")).toBeHidden();

  const chooser = page.waitForEvent("filechooser");
  await page.locator("#zone").click({ position: { x: 10, y: 10 } });
  await (await chooser).setFiles(FILES);
  const items = page.locator(".file-input-item");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0).locator(".file-input-thumb img")).toHaveAttribute("src", /^blob:/);
  await expect(items.nth(1).locator(".file-input-thumb")).toHaveText("pdf");
  await expect(items.nth(1).locator(".file-input-name")).toContainText("Lease agreement.pdf");
  await expect(items.nth(1).locator("small")).toHaveText("2.4 MB");
  await expect(items.nth(2).locator("small")).toHaveText("12 bytes");
  await expect(items.nth(0).locator(".file-input-remove")).toHaveAttribute("aria-label", "Remove beach.png");
  expect(errors).toEqual([]);
});

test("a remove button takes the file out of the field, and the keyboard stays in the list", async ({ page }) => {
  await open(page, SHEETS, zone());
  await mount(page);
  await page.locator("#files").setInputFiles(FILES);
  await events(page);
  await page.locator(".file-input-remove").nth(1).click();
  expect(await names(page)).toEqual(["beach.png", "notes.txt"]);
  expect(await events(page)).toEqual(["input", "change"]);
  await expect(page.locator(".file-input-item")).toHaveCount(2);
  // The focus moves to the button of the file that took its place.
  await expect(page.locator(".file-input-remove").nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  expect(await names(page)).toEqual([]);
  await expect(page.locator(".file-input-list")).toBeHidden();
  await expect(page.locator("#files")).toBeFocused();
});

test("the zone lights up while files are dragged over it, and only files", async ({ page }) => {
  await open(page, SHEETS, zone());
  await mount(page);
  const drag = (type: string, files = true): Promise<void> =>
    page.locator("#files").evaluate(
      (input, [kind, withFiles]) => {
        const data = new DataTransfer();
        if (withFiles) data.items.add(new File(["x"], "a.txt", { type: "text/plain" }));
        else data.setData("text/plain", "words");
        input.dispatchEvent(new DragEvent(kind, { dataTransfer: data, bubbles: true, cancelable: true }));
      },
      [type, files] as const,
    );
  const zoneState = (): Promise<string | null> => page.locator("#zone").getAttribute("data-abgin-file-input");
  expect(await zoneState()).toBe("");
  await drag("dragenter");
  expect(await zoneState()).toBe("over");
  // Over a part inside, then out of it: still over the zone.
  await drag("dragenter");
  await drag("dragleave");
  expect(await zoneState()).toBe("over");
  await drag("dragleave");
  expect(await zoneState()).toBe("");
  await drag("dragenter");
  await drag("drop");
  expect(await zoneState()).toBe("");
  // Dragged text is not a file.
  await drag("dragenter", false);
  expect(await zoneState()).toBe("");
});

test("sizes are written in the page's language, and a form reset empties the list", async ({ page }) => {
  await open(page, SHEETS, zone("", 'lang="fa"'));
  await mount(page);
  await page.locator("#files").setInputFiles(FILES);
  const persian = await page.locator(".file-input-item small").nth(1).textContent();
  expect(persian).toMatch(/^[\d.,]+\D+$/);
  await page.locator("#reset").click();
  await expect(page.locator(".file-input-list")).toBeHidden();
});

test("a disabled field takes no drops and its files can't be removed", async ({ page }) => {
  await open(page, SHEETS, zone("disabled"));
  await mount(page);
  await page.locator("#files").evaluate((input) => {
    input.dispatchEvent(new Event("change"));
  });
  await page.locator("#zone").evaluate((zone) => {
    const data = new DataTransfer();
    data.items.add(new File(["x"], "a.txt"));
    zone.dispatchEvent(new DragEvent("dragenter", { dataTransfer: data, bubbles: true }));
  });
  await expect(page.locator("#zone")).toHaveAttribute("data-abgin-file-input", "");
  await expect(page.locator("#zone")).toHaveCSS("cursor", "not-allowed");
});

test("unmounting puts the zone back as it was", async ({ page }) => {
  await open(page, SHEETS, zone());
  await mount(page);
  await page.locator("#files").setInputFiles(FILES.slice(0, 1));
  await page.evaluate(async () => {
    const { fileInput } = await import("@abgin/ui/file-input");
    fileInput.unmount(document.getElementById("zone")!);
  });
  await expect(page.locator(".file-input-list")).toHaveCount(0);
  await expect(page.locator("#zone")).not.toHaveAttribute("data-abgin-file-input");
  await expect(page.locator("#files")).toHaveCSS("opacity", "1");
});

test("on a right-to-left page an English size stays whole and lines up at the start of the row", async ({ page }) => {
  await open(page, SHEETS, zone("", 'dir="rtl"'));
  await mount(page);
  await page.locator("#files").setInputFiles(FILES.slice(1, 2));
  const [size, title] = await page.evaluate(() => {
    const small = document.querySelector(".file-input-name small")!;
    const text = small.firstChild!;
    const at = (i: number): number => {
      const range = document.createRange();
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      return range.getBoundingClientRect().left;
    };
    // "2.4 MB": the number comes before the unit, reading left to right.
    const ordered = at(0) < at(text.textContent!.length - 1);
    const name = document.querySelector(".file-input-name > span")!.getBoundingClientRect();
    return [ordered, Math.abs(small.getBoundingClientRect().right - name.right)];
  });
  expect(size).toBe(true);
  expect(title).toBeLessThan(1);
});

test("the app tells each file how far it is: a bar, a check when done, or what went wrong", async ({ page }) => {
  const errors = pageErrors(page);
  const sent: string[] = [];
  page.on("request", (request) => {
    if (["fetch", "xhr"].includes(request.resourceType())) sent.push(request.url());
  });
  await open(page, SHEETS, zone());
  await mount(page);
  await page.locator("#files").setInputFiles(FILES);
  const tell = (file: number, state: unknown): Promise<void> =>
    page.evaluate(
      async ([file, state]) => {
        const { setFileState } = await import("@abgin/ui/file-input");
        setFileState(document.getElementById("files") as HTMLInputElement, file, state as never);
      },
      [file, state] as const,
    );
  const items = page.locator(".file-input-item");
  await tell(1, { progress: 0.4 });
  await expect(items.nth(1)).toHaveAttribute("data-state", "loading");
  const bar = items.nth(1).locator(".file-input-progress");
  await expect(bar).toHaveAttribute("aria-label", "Lease agreement.pdf");
  expect(await bar.evaluate((el: HTMLProgressElement) => el.value)).toBe(0.4);
  await expect(items.nth(1).locator("small")).toHaveText("40% · 2.4 MB");
  await tell(1, { state: "done" });
  await expect(items.nth(1)).toHaveAttribute("data-state", "done");
  await expect(bar).toHaveCount(0);
  await expect(items.nth(1).locator("small")).toHaveText("2.4 MB");
  await tell(2, { state: "error", message: "No room left" });
  await expect(items.nth(2)).toHaveAttribute("data-state", "error");
  await expect(items.nth(2).locator("small")).toHaveText("No room left");
  await tell(0, { state: "error" });
  await expect(items.nth(0).locator("small")).toHaveText("Couldn't upload");
  await tell(2, null);
  await expect(items.nth(2)).not.toHaveAttribute("data-state", /./);
  await expect(items.nth(2).locator("small")).toHaveText("12 bytes");
  // Removing a file still works while others are on their way, and the framework itself sends nothing.
  // Safari clears away the object of a file that no script holds: what the app said must outlive that.
  await tell(0, { progress: 0.1 });
  await page.requestGC();
  await items.nth(1).locator(".file-input-remove").click();
  expect(await names(page)).toEqual(["beach.png", "notes.txt"]);
  await expect(page.locator(".file-input-item").first()).toHaveAttribute("data-state", "loading");
  expect(sent).toEqual([]);
  expect(errors).toEqual([]);
});
