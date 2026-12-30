// Split (docs/components/split.md): people move the lines by hand and by keys, panes close and open, the sizes stay, and
// a narrow window closes what does not fit.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/split.css"];
const FILES = `<nav class="split-pane" id="files" aria-label="Files" data-split-closes style="--ab-split-size: 200px; --ab-split-min: 100px; --ab-split-max: 300px"><a href="#x">One</a></nav>`;

async function show(page: Page, body: string, width = 802): Promise<void> {
  await open(page, SHEETS, `<div id="place" style="inline-size: ${String(width)}px">${body}</div>`);
  await page.evaluate(async () => {
    const { split } = await import("@abgin/ui/split");
    const told: unknown[] = [];
    Object.assign(window, { told });
    document.addEventListener("abgin:split", (event) => {
      told.push((event as CustomEvent<{ closed: boolean[] }>).detail.closed);
    });
    for (const each of document.querySelectorAll<HTMLElement>(".split")) split.mount(each);
  });
}
/** The sizes of the panes, once nothing moves any more. */
const sizes = async (page: Page, selector = "#split") => {
  await expect(page.locator("[data-split-moving]")).toHaveCount(0);
  let last = "";
  await expect
    .poll(async () => {
      const before = last;
      last = await page
        .locator(`${selector} > .split-pane`)
        .evaluateAll((list) =>
          list.map((each) => `${String(each.clientWidth)}x${String(each.clientHeight)}`).join(" "),
        );
      return last === before;
    })
    .toBe(true);
  return last.split(" ").map((each) => each.split("x").map(Number));
};
const widths = async (page: Page) => (await sizes(page)).map(([width]) => width);
async function drag(page: Page, selector: string, dx: number, dy = 0): Promise<void> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error("There is no line.");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
}

test("people drag a line to its ends and shut, and keys and a button do the same", async ({ page }) => {
  const errors = pageErrors(page);
  await show(
    page,
    `<button type="button" id="button" data-split-toggle="files">Files</button>
<div class="split card" id="split" style="block-size: 300px">${FILES}<main class="split-pane" aria-label="Code" style="--ab-split-min: 150px">Code</main><aside class="split-pane" aria-label="Notes" style="--ab-split-size: 25%; --ab-split-min: 100px">Notes</aside></div>`,
    806,
  );
  const line = page.getByRole("separator", { name: "Resize Files" });
  const first = "#split > .split-handle >> nth=0";
  expect(await widths(page)).toEqual([200, 401, 201]);
  await expect(line).toHaveAttribute("aria-valuenow", "25");
  await expect(line).toHaveAttribute("aria-controls", "files");

  await drag(page, first, 60);
  await page.mouse.up();
  expect(await widths(page)).toEqual([260, 341, 201]);
  await drag(page, first, 500);
  await page.mouse.up();
  expect(await widths(page), "no larger than its largest size").toEqual([300, 301, 201]);
  await drag(page, first, -290);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await widths(page), "Escape puts it back").toEqual([300, 301, 201]);
  await drag(page, first, -290);
  await page.mouse.up();
  expect(await widths(page), "past its smallest size it closes").toEqual([0, 601, 201]);
  await expect(page.locator("#button")).toHaveAttribute("aria-expanded", "false");

  await page.locator("#button").click();
  expect(await widths(page)).toEqual([300, 301, 201]);
  await line.focus();
  await page.keyboard.press("ArrowLeft");
  expect(await widths(page)).toEqual([284, 317, 201]);
  await page.keyboard.press("Home");
  expect(await widths(page)).toEqual([100, 501, 201]);
  await page.locator("#files a").focus();
  await page.locator("#button").evaluate((button: HTMLElement) => {
    button.click();
  });
  expect(await widths(page)).toEqual([0, 601, 201]);
  await expect(line, "the focus leaves a pane that closes").toBeFocused();
  await page.keyboard.press("Enter");
  expect(await widths(page)).toEqual([100, 501, 201]);
  await line.dblclick();
  expect(await widths(page), "two presses go back to the stylesheet").toEqual([200, 401, 201]);

  expect(await page.evaluate(() => (window as unknown as { told: boolean[][] }).told.map((each) => each[0]))).toEqual([
    false,
    false,
    true,
    false,
    false,
    false,
    true,
    false,
    false,
  ]);
  expect(errors).toEqual([]);
});

test("a corner moves two lines, right to left too, and panes close in a narrow window", async ({ page }) => {
  await show(
    page,
    `<div class="split" id="split" dir="rtl" style="block-size: 301px">${FILES}<div class="split split-vertical split-pane" id="inner" aria-label="Code" style="--ab-split-min: 150px"><div class="split-pane" aria-label="Top">Top</div><div class="split-pane" aria-label="Terminal">Terminal</div></div></div>`,
  );
  expect(await sizes(page, "#inner")).toEqual([
    [601, 150],
    [601, 150],
  ]);
  const line = await page.locator("#split > .split-handle").boundingBox();
  const cross = await page.locator("#inner > .split-handle").boundingBox();
  if (!line || !cross) throw new Error("There is no line.");
  await page.mouse.move(cross.x + cross.width - 3, cross.y);
  await page.mouse.down();
  await page.mouse.move(cross.x + cross.width - 53, cross.y + 40, { steps: 5 });
  await page.mouse.up();
  expect(await widths(page), "the first pane is on the right and grows to the left").toEqual([250, 551]);
  expect(await sizes(page, "#inner")).toEqual([
    [551, 190],
    [551, 110],
  ]);

  const place = page.locator("#place");
  await place.evaluate((element) => {
    element.style.inlineSize = "240px";
  });
  expect(await widths(page), "both no longer fit").toEqual([0, 239]);
  await place.evaluate((element) => {
    element.style.inlineSize = "602px";
  });
  expect(await widths(page), "the unit of a pane stays").toEqual([250, 351]);
});

test("the browser remembers, a framework may draw again, and an app sets the sizes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const body = `<div class="split" id="split" data-persist="test" style="block-size: 200px">${FILES}<main class="split-pane" aria-label="Code">Code</main></div>`;
  await show(page, body);
  await page.evaluate(async () => {
    const { splitTo } = await import("@abgin/ui/split");
    splitTo(document.querySelector("#files") as HTMLElement, "150px");
  });
  expect(await widths(page)).toEqual([150, 651]);
  await show(page, body);
  expect(await widths(page)).toEqual([150, 651]);

  await page.locator("#files").evaluate((pane) => {
    pane.setAttribute("style", "--ab-split-size: 200px; --ab-split-min: 100px");
  });
  expect(await widths(page), "the size is written again").toEqual([150, 651]);
  await page.evaluate(() => {
    const pane = document.createElement("div");
    pane.className = "split-pane";
    pane.setAttribute("aria-label", "New");
    document.querySelector("#split")?.append(pane);
  });
  await expect(page.locator("#split > .split-handle")).toHaveCount(2);
  await page.evaluate(async () => {
    const { setSplit } = await import("@abgin/ui/split");
    document.querySelector("#split > .split-pane:last-of-type")?.remove();
    setSplit(document.querySelector("#split") as HTMLElement, ["120px", "1fr"], [false, false]);
  });
  await expect(page.locator("#split > .split-handle")).toHaveCount(1);
  expect(await widths(page)).toEqual([120, 681]);
});

test("Tab reaches a pane that scrolls and holds nothing to stop at", async ({ page }) => {
  const long = `<p style="block-size: 400px">Text</p>`;
  await show(
    page,
    `<div class="split card" id="split" style="block-size: 200px"><section class="split-pane" id="text" aria-label="Text">${long}</section><section class="split-pane" id="link" aria-label="Link"><a href="#x">One</a>${long}</section><section class="split-pane" id="short" aria-label="Short">Text</section></div>`,
  );
  await expect(page.locator("#text")).toHaveAttribute("tabindex", "0");
  await expect(page.locator("#link")).not.toHaveAttribute("tabindex");
  await expect(page.locator("#short")).not.toHaveAttribute("tabindex");
  // With room for all of it, it is no stop any more.
  await page.locator("#split").evaluate((each) => {
    each.style.blockSize = "600px";
  });
  await expect(page.locator("#text")).not.toHaveAttribute("tabindex");
});

test("panes come with half of their neighbor and give it back, and an outer pane keeps room for the inner ones", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const pane = (id: string) =>
    `<div class="split-pane" id="${id}" style="--ab-split-min: 120px"><button>${id}</button></div>`;
  await show(page, `<div class="split" id="split" style="block-size: 200px">${pane("a")}${pane("b")}</div>`, 801);
  /** Rounded, as half of an odd number of pixels is drawn one way here and another way there. */
  const tens = async (page: Page) => (await widths(page)).map((width) => Math.round((width ?? 0) / 10) * 10);
  const add = (html: string, before: string) =>
    page.evaluate(
      ([html, before]) => {
        document.getElementById(before!)!.insertAdjacentHTML("afterend", html!);
      },
      [html, before],
    );
  await drag(page, "#split > .split-handle", 100);
  await page.mouse.up();
  expect(await tens(page)).toEqual([500, 300]);
  await add(pane("c"), "b");
  await expect.poll(() => tens(page)).toEqual([500, 150, 150]);
  // The one that an app names gives its half.
  await add(pane("d").replace("<div", '<div data-split-new="a"'), "a");
  await expect.poll(() => tens(page)).toEqual([250, 250, 150, 150]);
  await page.locator("#d button").focus();
  await page.evaluate(async () => {
    const { removePane } = await import("@abgin/ui/split");
    await removePane(document.getElementById("d")!);
  });
  expect(await tens(page)).toEqual([500, 150, 150]);
  await expect(page.locator("#a button")).toBeFocused();

  // One in the place of another has its size. A split inside knows what its panes need.
  await page.evaluate(
    async ([one, two]) => {
      const { split } = await import("@abgin/ui/split");
      document.getElementById("a")!.outerHTML = `<div class="split split-pane" id="in">${one!}${two!}</div>`;
      split.mount(document.getElementById("in")!);
    },
    [pane("e"), pane("f")],
  );
  await expect.poll(() => tens(page)).toEqual([500, 150, 150]);
  await page.locator("#split > .split-handle").first().press("Home");
  expect((await tens(page))[0]).toBe(240);
  expect(errors).toEqual([]);
});

test("one pane has all the room for a while, through the splits around it", async ({ page }) => {
  const errors = pageErrors(page);
  await show(
    page,
    `<button data-split-large="code">Large</button><div class="split" id="split" style="block-size: 300px">${FILES}
     <div class="split split-vertical split-pane" id="right"><div class="split-pane" id="code" aria-label="Code">Code</div>
     <div class="split-pane" id="out" aria-label="Output" style="--ab-split-size: 30%">Out</div></div></div>`,
  );
  const button = page.getByRole("button", { name: "Large" });
  const before = [await sizes(page), await sizes(page, "#right")];
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#files")).toBeHidden();
  await expect(page.locator("#out")).toBeHidden();
  expect(await page.locator("#code").evaluate((el) => [el.clientWidth, el.clientHeight])).toEqual([802, 300]);
  await button.click();
  await expect(page.locator("#out")).toBeVisible();
  expect([await sizes(page), await sizes(page, "#right")]).toEqual(before);
  await expect(button).toHaveAttribute("aria-pressed", "false");
  expect(errors).toEqual([]);
});

test("a split in a split: the outer line follows the hand all the way", async ({ page }) => {
  // The least size of the inner panes goes with the width of their split, which the outer line changes.
  await show(
    page,
    `<div class="split" id="split" style="block-size: 300px">${FILES}<div class="split-pane split"><main class="split-pane" aria-label="Code" style="--ab-split-min: 20%">Code</main><aside class="split-pane" aria-label="Terminal" style="--ab-split-min: 20%">Terminal</aside></div></div>`,
  );
  await drag(page, "#split > .split-handle", 20);
  const x = await page.locator("#split > .split-handle").evaluate((line) => {
    const { left, width } = line.getBoundingClientRect();
    return left + width / 2;
  });
  for (let step = 1; step < 4; step++) {
    // Everything measures itself anew while the hand goes on.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.mouse.move(x + step * 20, 150);
  }
  await page.mouse.up();
  expect((await widths(page))[0]).toBe(280);
});
