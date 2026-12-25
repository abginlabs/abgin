// Tree view (docs/components/tree.md): folders that open and close, made of <details>, with links or buttons for files.
// Without a script every row is a Tab stop of its own; @abgin/ui/tree makes the tree one Tab stop with arrow keys.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors, pointsTo } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/tree.css"];

/** A project: src (open) with main.ts and a closed lib folder, a closed docs folder, and README.md. */
const TREE = (extra = "", attributes = ""): string =>
  `<style>body { margin: 0; padding: 20px } #t { inline-size: 320px }</style>
   <button type="button" class="btn" id="before">Before</button>
   <ul class="tree ${extra}" id="t" aria-label="Project" ${attributes}>
     <li>
       <details id="src" open>
         <summary class="tree-item" id="src-row">src</summary>
         <ul>
           <li><button type="button" class="tree-item" id="main" aria-current="true">main.ts</button></li>
           <li>
             <details id="lib">
               <summary class="tree-item" id="lib-row">lib</summary>
               <ul>
                 <li><button type="button" class="tree-item" id="format">format.ts</button></li>
                 <li><button type="button" class="tree-item" id="fetch">fetch.ts</button></li>
               </ul>
             </details>
           </li>
         </ul>
       </details>
     </li>
     <li>
       <details id="docs">
         <summary class="tree-item" id="docs-row">docs</summary>
         <ul><li><button type="button" class="tree-item" id="guide">guide.md</button></li></ul>
       </details>
     </li>
     <li><button type="button" class="tree-item" id="readme">README.md</button></li>
   </ul>
   <button type="button" class="btn" id="after">After</button>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { tree } = await import("@abgin/ui/tree");
    tree.mount(document.getElementById("t")!);
  });
const focused = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.id ?? "");
const isOpen = (page: Page, id: string): Promise<boolean> =>
  page.locator(`#${id}`).evaluate((folder) => (folder as HTMLDetailsElement).open);
/** Where the name of a row starts, from the left of the tree. */
const nameAt = (page: Page, id: string): Promise<number> =>
  page.locator(`#${id}`).evaluate((row) => {
    const range = document.createRange();
    range.selectNodeContents(row);
    const tree = document.getElementById("t")!.getBoundingClientRect();
    return Math.round(range.getBoundingClientRect().left - tree.left);
  });
/** Where a row's chevron points on the screen: 0 right, 90 down, 180 left. */
const chevron = (page: Page, id: string): Promise<number> => pointsTo(page.locator(`#${id}`));

test("without a script, a click opens and closes a folder, and every row is a Tab stop of its own", async ({
  page,
}) => {
  await open(page, SHEETS, TREE());
  await expect(page.locator("#format")).toBeHidden();
  await page.locator("#lib-row").click();
  expect(await isOpen(page, "lib")).toBe(true);
  await expect(page.locator("#format")).toBeVisible();
  await page.locator("#src-row").click();
  expect(await isOpen(page, "src")).toBe(false);
  await expect(page.locator("#main")).toBeHidden();
  // No row is taken out of the Tab order.
  expect(await page.locator("#t [tabindex]").count()).toBe(0);
});

test("the chevron points at the name while a folder is closed and turns down when it opens", async ({ page }) => {
  await open(page, SHEETS, `<style>*, *::before { transition: none !important }</style>${TREE()}`);
  // src is open, so its chevron points down; lib is closed, so it points at its name.
  expect(await chevron(page, "src-row")).toBe(90);
  expect(await chevron(page, "lib-row")).toBe(0);
  // A file has no chevron.
  expect(await page.locator("#readme").evaluate((row) => getComputedStyle(row, "::before").content)).toBe("none");
});

test("names line up: a file's name with a folder's, and a folder's rows sit in under its name", async ({ page }) => {
  await open(page, SHEETS, TREE());
  const folder = await nameAt(page, "docs-row");
  expect(await nameAt(page, "readme")).toBe(folder);
  // The rows inside a folder start where the folder's name does, so their chevrons sit under it.
  const inside = await page.locator("#lib-row").evaluate((row) => {
    const tree = document.getElementById("t")!.getBoundingClientRect();
    return Math.round(
      row.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(row).paddingLeft) - tree.left,
    );
  });
  expect(Math.abs(inside - (await nameAt(page, "src-row")))).toBeLessThanOrEqual(1);
});

test("rows are easy to hit: at least the smallest target, and taller where the pointer is a finger", async ({
  page,
}) => {
  await open(page, SHEETS, TREE());
  const height = (): Promise<number> =>
    page.locator("#readme").evaluate((row) => Math.round(row.getBoundingClientRect().height));
  expect(await height()).toBeGreaterThanOrEqual(24);
  const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
  if (coarse) expect(await height()).toBeGreaterThanOrEqual(44);
});

test("the current file gets a soft wash of the color and a heavier weight; a color class changes it", async ({
  page,
}) => {
  await open(page, SHEETS, `<style>*, *::before { transition: none !important }</style>${TREE()}`);
  const look = (id: string): Promise<{ background: string; weight: string }> =>
    page.locator(`#${id}`).evaluate((row) => {
      const style = getComputedStyle(row);
      return { background: style.backgroundColor, weight: style.fontWeight };
    });
  const plain = await look("readme");
  const current = await look("main");
  expect(plain.background).toBe("rgba(0, 0, 0, 0)");
  expect(current.background).not.toBe(plain.background);
  expect(Number(current.weight)).toBeGreaterThan(Number(plain.weight));
  await page.locator("#t").evaluate((tree) => {
    tree.classList.add("tree-success");
  });
  expect((await look("main")).background).not.toBe(current.background);
});

test("tree-lines draws a hairline beside a folder's rows, on the side the text starts", async ({ page }) => {
  await open(page, SHEETS, TREE("tree-lines"));
  const inner = page.locator("#src > ul");
  expect(await inner.evaluate((list) => getComputedStyle(list).borderLeftStyle)).toBe("solid");
  // The line runs down from the middle of the folder's chevron.
  const [line, middle] = await page.evaluate(() => {
    const list = document.querySelector("#src > ul")!;
    const row = document.getElementById("src-row")!;
    const width = Number.parseFloat(getComputedStyle(list).borderLeftWidth);
    const size = Number.parseFloat(getComputedStyle(row, "::before").width);
    const start = row.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(row).paddingLeft);
    return [list.getBoundingClientRect().left + width / 2, start + size / 2];
  });
  expect(Math.abs(line - middle)).toBeLessThanOrEqual(1);
  await page.locator("#t").evaluate((tree) => {
    tree.setAttribute("dir", "rtl");
  });
  expect(await inner.evaluate((list) => getComputedStyle(list).borderRightStyle)).toBe("solid");
  expect(await inner.evaluate((list) => getComputedStyle(list).borderLeftStyle)).toBe("none");
});

test("the sizes grow from xs to xl", async ({ page }) => {
  await open(page, SHEETS, TREE());
  const sizes: { text: number; height: number }[] = [];
  for (const size of ["xs", "sm", "md", "lg", "xl"]) {
    sizes.push(
      await page.locator("#t").evaluate((tree, word) => {
        tree.setAttribute("class", `tree tree-${word}`);
        const style = getComputedStyle(document.getElementById("readme")!);
        return { text: Number.parseFloat(style.fontSize), height: Number.parseFloat(style.minBlockSize) };
      }, size),
    );
  }
  for (const [i, size] of sizes.entries()) {
    const before = sizes[i - 1];
    if (!before) continue;
    expect(size.text).toBeGreaterThanOrEqual(before.text);
    expect(size.height).toBeGreaterThanOrEqual(before.height);
    expect(size.text + size.height).toBeGreaterThan(before.text + before.height);
  }
});

test("with the script the tree is one Tab stop, on the current file", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, TREE());
  await mount(page);
  await expect(page.locator("#t")).toHaveAttribute("data-abgin-tree", "");
  expect(await page.locator('#t [tabindex="0"]').evaluateAll((rows) => rows.map((row) => row.id))).toEqual(["main"]);
  // The other rows that show are out of the Tab order; rows in closed folders can't be reached anyway.
  expect(await page.locator('#t [tabindex="-1"]').count()).toBe(4);
  // The rows of a folder that opens leave the Tab order too.
  await page.locator("#lib-row").click();
  await expect(page.locator("#format")).toHaveAttribute("tabindex", "-1");
  await expect(page.locator("#fetch")).toHaveAttribute("tabindex", "-1");
  await expect(page.locator('#t [tabindex="0"]')).toHaveCount(1);
  await page.evaluate(async () => {
    const { tree } = await import("@abgin/ui/tree");
    tree.unmount(document.getElementById("t")!);
  });
  expect(await page.locator("#t [tabindex]").count()).toBe(0);
  await expect(page.locator("#t")).not.toHaveAttribute("data-abgin-tree", "");
  expect(errors).toEqual([]);
});

test("up and down go from row to row past closed folders, and Home and End to the ends", async ({ page }) => {
  await open(page, SHEETS, TREE());
  await mount(page);
  await page.locator("#main").focus();
  await page.keyboard.press("ArrowDown");
  expect(await focused(page)).toBe("lib-row");
  // lib is closed, so its files are skipped.
  await page.keyboard.press("ArrowDown");
  expect(await focused(page)).toBe("docs-row");
  await page.keyboard.press("ArrowDown");
  expect(await focused(page)).toBe("readme");
  // No wrapping at the ends.
  await page.keyboard.press("ArrowDown");
  expect(await focused(page)).toBe("readme");
  await page.keyboard.press("Home");
  expect(await focused(page)).toBe("src-row");
  await page.keyboard.press("End");
  expect(await focused(page)).toBe("readme");
  await page.keyboard.press("ArrowUp");
  expect(await focused(page)).toBe("docs-row");
  await expect(page.locator("#docs-row")).toHaveAttribute("tabindex", "0");
});

test("the arrow toward the end of the line opens a folder and then goes in; the other one closes it and goes up", async ({
  page,
}) => {
  await open(page, SHEETS, TREE());
  await mount(page);
  await page.locator("#lib-row").focus();
  await page.keyboard.press("ArrowRight");
  expect(await isOpen(page, "lib")).toBe(true);
  expect(await focused(page)).toBe("lib-row");
  await page.keyboard.press("ArrowRight");
  expect(await focused(page)).toBe("format");
  // On a file, the arrow toward the end does nothing.
  await page.keyboard.press("ArrowRight");
  expect(await focused(page)).toBe("format");
  await page.keyboard.press("ArrowLeft");
  expect(await focused(page)).toBe("lib-row");
  await page.keyboard.press("ArrowLeft");
  expect(await isOpen(page, "lib")).toBe(false);
  expect(await focused(page)).toBe("lib-row");
  await page.keyboard.press("ArrowLeft");
  expect(await focused(page)).toBe("src-row");
  // On a closed folder at the top, there is nowhere to go up to.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  expect(await isOpen(page, "src")).toBe(false);
  expect(await focused(page)).toBe("src-row");
  // Enter opens a folder as it does without the script.
  await page.keyboard.press("Enter");
  expect(await isOpen(page, "src")).toBe(true);
});

test("right to left, the arrows swap and a closed folder's chevron points left", async ({ page }) => {
  await open(page, SHEETS, `<style>*, *::before { transition: none !important }</style>${TREE("", 'dir="rtl"')}`);
  await mount(page);
  expect(await chevron(page, "lib-row")).toBe(180);
  await page.locator("#lib-row").focus();
  await page.keyboard.press("ArrowLeft");
  expect(await isOpen(page, "lib")).toBe(true);
  await page.keyboard.press("ArrowLeft");
  expect(await focused(page)).toBe("format");
  await page.keyboard.press("ArrowRight");
  expect(await focused(page)).toBe("lib-row");
  await page.keyboard.press("ArrowRight");
  expect(await isOpen(page, "lib")).toBe(false);
});

test("closing a folder that holds the Tab stop hands it to the folder's row", async ({ page }) => {
  await open(page, SHEETS, TREE());
  await mount(page);
  await page.locator("#main").focus();
  await page.locator("#src").evaluate((folder) => {
    (folder as HTMLDetailsElement).open = false;
  });
  await expect(page.locator("#src-row")).toHaveAttribute("tabindex", "0");
  await expect(page.locator("#main")).toHaveAttribute("tabindex", "-1");
});

test("once a folder closes, the arrows go past its rows at once", async ({ page }) => {
  await open(page, SHEETS, TREE());
  await mount(page);
  await page.locator("#src-row").focus();
  await page.keyboard.press("ArrowLeft");
  expect(await isOpen(page, "src")).toBe(false);
  await page.keyboard.press("ArrowDown");
  expect(await focused(page)).toBe("docs-row");
});

test("typing the first letters of a name goes there; the same letter again goes on to the next", async ({ page }) => {
  await open(page, SHEETS, TREE());
  await mount(page);
  await page.locator("#lib").evaluate((folder) => {
    (folder as HTMLDetailsElement).open = true;
  });
  await page.locator("#main").focus();
  await page.keyboard.type("f");
  expect(await focused(page)).toBe("format");
  await page.keyboard.type("f");
  expect(await focused(page)).toBe("fetch");
  await page.waitForTimeout(600);
  await page.keyboard.type("re");
  expect(await focused(page)).toBe("readme");
  // Letters that match nothing leave focus where it is.
  await page.waitForTimeout(600);
  await page.keyboard.type("z");
  expect(await focused(page)).toBe("readme");
});

test("a folder that can't be opened stays shut from the keyboard", async ({ page }) => {
  await open(page, SHEETS, TREE());
  await page.locator("#docs-row").evaluate((row) => {
    row.setAttribute("aria-disabled", "true");
  });
  await mount(page);
  await page.locator("#docs-row").focus();
  await page.keyboard.press("ArrowRight");
  expect(await isOpen(page, "docs")).toBe(false);
  expect(await page.locator("#docs-row").evaluate((row) => getComputedStyle(row).cursor)).toBe("not-allowed");
});

test("a tree inside a row is a tree of its own", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<ul class="tree" id="t" aria-label="Outer">
       <li><button type="button" class="tree-item" id="one">One</button>
         <ul class="tree" id="inner" aria-label="Inner"><li><button type="button" class="tree-item" id="two">Two</button></li></ul>
       </li>
       <li><button type="button" class="tree-item" id="three">Three</button></li>
     </ul>`,
  );
  await mount(page);
  await page.locator("#one").focus();
  await page.keyboard.press("ArrowDown");
  expect(await focused(page)).toBe("three");
});

test("forced colors outline the current file", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Playwright emulates forced colors in Chromium");
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, SHEETS, TREE());
  expect(await page.locator("#main").evaluate((row) => getComputedStyle(row).outlineStyle)).toBe("solid");
});

test("in the navigation example, a file opens from the keyboard and the status names it", async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto("/tests/browser/.generated/navigation.html");
  const files = page.getByRole("list", { name: "Release files" });
  await expect(files).toHaveAttribute("data-abgin-tree", "");
  await files.getByRole("button", { name: "summary.md" }).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("#tree-status")).toHaveText("Showing notes/translations/fa.md");
  await expect(files.getByRole("button", { name: "fa.md" })).toHaveAttribute("aria-current", "true");
  await expect(files.getByRole("button", { name: "summary.md" })).not.toHaveAttribute("aria-current", /.*/);
  expect(errors).toEqual([]);
});

for (const design of ["standard", "glass"] as const)
  for (const theme of ["light", "dark"] as const)
    test(`the tree meets automated accessibility checks (${design}, ${theme})`, async ({ page }) => {
      await open(page, SHEETS);
      await page.evaluate(
        ([design, theme]) => {
          Object.assign(document.documentElement.dataset, { design, theme });
        },
        [design, theme] as const,
      );
      await page.evaluate((html) => {
        document.body.innerHTML = `<main>${html}</main>`;
      }, TREE("tree-lines"));
      await mount(page);
      await page.locator("#lib-row").click();
      // The colors of the row are still changing for a moment, and in between they read less well.
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
      const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
      expect(results.violations).toEqual([]);
    });
