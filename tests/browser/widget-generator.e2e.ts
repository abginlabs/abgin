// The widget generator (apps/playground/widget-generator.html), built as it ships. For every widget: its code draws what
// the preview shows, every field changes the code, and one step back brings it back. Then the page itself: a press on a
// piece leads to its field, a picture of one's own stays in the browser and keeps the words readable, a widget people have
// can be pasted, and the design is still there after a reload. A widget that is new is in these tests by itself.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { DRAWINGS } from "../../apps/playground/src/widget-drawings.ts";
import { ABOUTS, type WidgetName } from "../../packages/widgets/about/index.ts";
import { pageErrors } from "./helpers.ts";

// Wide enough for the six styles side by side.
test.use({ viewport: { width: 1440, height: 900 } });

const PAGE = "/apps/playground/dist/widget-generator.html";
const NAMES = Object.keys(ABOUTS) as WidgetName[];
const titleOf = (name: WidgetName): string => ABOUTS[name].title;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Opens the page; its clocks stand still, so what is measured twice is the same. */
async function open(page: Page): Promise<string[]> {
  const errors = pageErrors(page);
  await page.goto(PAGE);
  await expect(page.locator("#page")).not.toHaveAttribute("aria-busy");
  await expect(page.locator("#stage .widget")).toBeVisible();
  return errors;
}
/** A press without the way of the pointer to it: these tests make hundreds of them. */
const press = (target: Locator): Promise<void> =>
  target.evaluate((element: HTMLElement) => {
    element.click();
  });
/** Every widget and design has its button in the list; those of the designs show in a search. */
const kind = (page: Page, name: WidgetName): Locator =>
  page.locator("#widgets .g-kind").getByRole("button", { name: titleOf(name), exact: true, includeHidden: true });
const choose = (page: Page, name: WidgetName): Promise<void> => press(kind(page, name));
const code = async (page: Page): Promise<string> => (await page.locator("#code").textContent()) ?? "";
const tab = (page: Page, name: string): Promise<void> => press(page.locator(`#panel-tabs input[value="${name}"]`));

/** The widgets in a few tests that run beside each other. */
const PARTS = 8;
const part = (n: number): WidgetName[] => NAMES.filter((_, i) => i % PARTS === n);

for (let n = 0; n < PARTS; n++)
  test(`the code draws what the preview shows, part ${n + 1}`, async ({ page }) => {
    const errors = await open(page);
    for (const name of part(n)) {
      await choose(page, name);
      const html = (await code(page)).replace(
        /src="([\w-]+\.jpg)"/g,
        (_, file: string) => `src="${DRAWINGS[file] ?? file}"`,
      );
      await page.locator("#stage").evaluate((stage, text) => {
        const twin = document.createElement("div");
        twin.className = "g-live";
        twin.id = "twin";
        twin.innerHTML = text;
        twin.dataset["size"] = "m";
        twin.style.cssText = "position: absolute; inset: 0; margin: auto; block-size: max-content";
        stage.after(twin);
      }, html);
      // Both at the same moment, once their scripts have run and what moves has come to rest.
      const differs = (): Promise<string[]> =>
        page.evaluate(() => {
          const [shown = [], copied = []] = ["#stage", "#twin"].map((id) => {
            const widget = document.querySelector(`${id} .widget`);
            const from = widget?.getBoundingClientRect() ?? new DOMRect();
            return [widget, ...(widget?.querySelectorAll("*") ?? [])]
              .filter((piece) => piece?.getClientRects().length)
              .map((piece) => {
                const box = piece?.getBoundingClientRect() ?? new DOMRect();
                const sides = [box.left - from.left, box.top - from.top, box.width, box.height];
                return [piece?.localName, ...sides.map(Math.round)].join(" ");
              });
          });
          if (!copied.length || shown.length !== copied.length) return [`${shown.length} parts, not ${copied.length}`];
          return shown.flatMap((box, i) => (box === copied[i] ? [] : [`${box}, not ${copied[i] ?? "there"}`]));
        });
      await expect.poll(differs, name).toEqual([]);
      await page.locator("#twin").evaluate((twin) => {
        twin.remove();
      });
    }
    expect(errors).toEqual([]);
  });

/**
 * Uses every field of the panel once, and takes one step back after each. Returns the ones that changed nothing, and the
 * ones that a step back did not undo.
 */
const useAll = (page: Page): Promise<string[]> =>
  page.locator("#panel").evaluate(async (panel) => {
    const wrong: string[] = [];
    const wait = (): Promise<void> => new Promise((done) => setTimeout(done));
    const written = (): string => document.querySelector("#code")?.textContent ?? "";
    /** Opens the folds, and of each list only the first row. */
    const unfold = async (): Promise<void> => {
      const folds = "details:not([open], .g-row + .g-row, .g-row + .g-row *)";
      for (const row of panel.querySelectorAll<HTMLDetailsElement>(".g-row + .g-row[open]")) row.open = false;
      while (panel.querySelector(folds)) {
        for (const fold of panel.querySelectorAll<HTMLDetailsElement>(folds)) fold.open = true;
        await wait();
      }
    };
    /** Opens or closes the part of the panel that a control is in, if it has a button for that. */
    const press = (control: Element | undefined): void => {
      const editor = control?.closest(".g-editor");
      editor?.parentElement?.querySelector<HTMLElement>("[aria-expanded]")?.click();
    };
    const TYPED: Record<string, string> = {
      date: "2027-03-04",
      time: "07:15",
      "datetime-local": "2027-03-04T07:15",
    };
    /** What a hand would do with it; false if there is nothing to do. */
    const use = (control: HTMLElement): boolean => {
      const say = (...types: string[]): true => {
        for (const type of types) control.dispatchEvent(new Event(type, { bubbles: true }));
        return true;
      };
      if (control instanceof HTMLSelectElement) {
        control.selectedIndex = control.selectedIndex === 0 ? 1 : 0;
        return say("change");
      }
      if (control instanceof HTMLTextAreaElement) {
        control.value = control.placeholder.startsWith("<svg")
          ? '<svg viewBox="0 0 9 9"><path d="M1 1h7"/></svg>'
          : `${control.value} more`;
        return say("input", "change");
      }
      if (!(control instanceof HTMLInputElement) || control.type === "checkbox") {
        control.click();
        return true;
      }
      if (control.type === "radio" && control.checked) return false;
      if (control.type === "search") {
        // The search is over the icons: one of them is taken.
        control.closest(".g-editor")?.querySelector<HTMLElement>(".g-icons > :nth-child(7)")?.click();
        return true;
      }
      if (control.type === "radio") control.click();
      else if (control.type === "range") control.value = control.value === control.max ? control.min : control.max;
      else if (control.matches(".g-code-field")) control.value = "#336699";
      else if (TYPED[control.type]) control.value = TYPED[control.type]!;
      else if (/^[\d.,\s-]+$/.test(control.value)) control.value = control.value === "3" ? "4" : "3";
      else control.value += " x";
      return control.type === "radio" || say("input", "change");
    };
    // A button that opens something is not a field. A few days of a month stand for all of them, and so do the first
    // three rows of a table of numbers.
    const skipped = [
      "[aria-expanded], .g-lock, .g-icons > *, .g-dots > :nth-child(5n + 1)",
      ":is(.g-series, .g-grid tbody) > :nth-child(n + 4) *",
      ".g-more > :nth-child(n + 5) *",
    ].join();
    const all = (): HTMLElement[] =>
      [...panel.querySelectorAll<HTMLElement>("input:not([type=file]), select, textarea, button")].filter(
        (control) => !control.matches(skipped),
      );
    await unfold();
    for (let i = 0; i < all().length; i++) {
      const closed = all()[i]?.closest(".g-editor[hidden]");
      if (closed) press(all()[i]);
      const control = all()[i];
      if (!control?.getClientRects().length || control.matches("[disabled]")) continue;
      const before = written();
      const near = control.closest(".g-field, .g-section")?.querySelector(".field-label, .g-color-name, .g-heading");
      const label = [near, control].map((el) => el?.getAttribute("aria-label") ?? el?.textContent).join(" / ");
      // What was chosen already changes nothing.
      const chosen = control.getAttribute("aria-pressed") === "true";
      if (!use(control)) continue;
      await wait();
      if (written() === before) {
        if (!chosen) wrong.push(`nothing changed: ${label}`);
      } else {
        const undo = document.querySelector<HTMLButtonElement>("#undo");
        for (let steps = 0; steps < 3 && written() !== before; steps++) undo?.click();
        if (written() !== before) wrong.push(`not undone: ${label}`);
      }
      if (closed) press(all()[i]);
      await unfold();
    }
    return wrong;
  });

// What a field writes is the same in every browser, so one of them tries all of them.
for (let n = 0; n < PARTS; n++)
  test(`every field of the content works, part ${n + 1}`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium");
    test.slow();
    const errors = await open(page);
    await tab(page, "content");
    for (const name of part(n)) {
      await choose(page, name);
      expect([name, await useAll(page)]).toEqual([name, []]);
    }
    expect(errors).toEqual([]);
  });

for (const ground of ["Page", "Color", "Glow", "Gradient", "Picture", "Theme"])
  test(`every field of the look works on ${ground.toLowerCase()}`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium");
    test.slow();
    const errors = await open(page);
    await page.locator(".g-tile", { hasText: ground }).click();
    // An edge and a shadow have fields of their own.
    await page.locator("summary", { hasText: "Shape" }).click();
    await page.getByRole("switch", { name: "Edge of your own" }).check({ force: true });
    await page.getByRole("combobox", { name: "Shadow" }).selectOption("Soft");
    expect(await useAll(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

test("a press on a piece of the widget leads to its field, and so does one in a closed row", async ({ page }) => {
  await open(page);
  await page.locator("#stage").getByText("Sales today").click();
  const title = page.locator("#panel").getByRole("textbox", { name: "Title" });
  await expect(title).toBeFocused();
  await title.fill("Orders today");
  await expect(page.locator("#stage .widget-title")).toHaveText("Orders today");
  // A bar follows the number beside it.
  await page.locator("#stage").getByText("$7,740").click();
  const number = page.locator("#panel .g-row[open]").getByRole("textbox").nth(1);
  await expect(number).toBeFocused();
  const bar = (): Promise<string | null> => page.locator("#stage meter").first().getAttribute("value");
  const before = await bar();
  await number.fill("$1,000");
  expect(Number(await bar())).toBeLessThan(Number(before));
  expect(await code(page)).toContain("Orders today");
});

test("the look goes along to another widget once it was changed, and each widget keeps its words", async ({ page }) => {
  await open(page);
  await page.locator("#stage").getByText("Sales today").click();
  await page.getByRole("textbox", { name: "Title" }).fill("Orders");
  await choose(page, "goal");
  expect(await code(page)).toContain(ABOUTS.goal.look?.[1] ?? "missing");
  await tab(page, "look");
  await page.getByRole("button", { name: "Teal" }).click();
  await choose(page, "number");
  expect(await code(page)).toMatch(/--ab-widget-color: oklch\(45% 0.085 200\)[\s\S]*Orders/);
});

test("a design takes the words, the numbers and the colors along", async ({ page }) => {
  await open(page);
  const design = (name: string): Promise<void> =>
    page.getByRole("group", { name: "Design" }).getByRole("button", { name, exact: true }).click();
  await page.locator("#stage").getByText("Sales today").click();
  await page.getByRole("textbox", { name: "Title" }).fill("Orders");
  await page.locator("#stage .widget-value").click();
  await page.locator("#panel :focus").fill("1,250");
  await tab(page, "look");
  await page.getByRole("button", { name: "Teal" }).click();
  await design("Big");
  const widget = page.locator("#stage .widget");
  await expect(widget).toHaveClass(/widget-number-big/);
  await expect(widget.locator(".widget-title")).toHaveText("Orders");
  await expect(widget.locator(".widget-value")).toHaveText("1,250");
  expect(await code(page)).toContain("--ab-widget-color: oklch(45% 0.085 200)");
  // A word that nobody changed is the design's own, and the way back is one step.
  await page.locator("#undo").click();
  await expect(widget).not.toHaveClass(/widget-number-big/);
  await expect(widget.locator(".widget-title")).toHaveText("Orders");
  // The numbers of a chart go along to a design that draws the same ones.
  await choose(page, "bars");
  await tab(page, "content");
  await page.getByRole("textbox", { name: "Number 1", exact: true }).fill("77");
  await tab(page, "look");
  await design("Tracks");
  await expect(page.locator("#stage .chart")).toHaveAttribute("data-values", /^77\D/);
});

test("a search finds the designs too", async ({ page }) => {
  await open(page);
  const seen = page.locator("#widgets .g-kind:visible");
  const types = NAMES.filter((name) => !ABOUTS[name].design);
  await expect(seen).toHaveCount(types.length);
  await page.locator("#find").fill("candle");
  await expect(seen).toHaveCount(1);
  await seen.getByRole("button").click();
  await expect(page.locator("#name")).toHaveText(titleOf("trend-candles"));
  await expect(seen).toHaveAttribute("data-on");
  await page.locator("#find").fill("");
  // Without a search its widget stands for it.
  await expect(page.locator("#widgets [data-on]:visible")).toHaveText(new RegExp(titleOf("trend")));
});

test("a picture of one's own stays in the browser, and the words on it can be read", async ({ page }) => {
  await open(page);
  await page.locator(".g-tile", { hasText: "Picture" }).click();
  // Half black and half white: no color of the words reads on it without a shade.
  const buffer = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width: 400, height: 200 });
    const pen = canvas.getContext("2d")!;
    for (const [color, x] of [
      ["black", 0],
      ["white", 200],
    ] as const) {
      pen.fillStyle = color;
      pen.fillRect(x, 0, 200, 200);
    }
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  await page
    .locator("#panel input[type=file]")
    .setInputFiles({ name: "Our Shop (1).png", mimeType: "image/png", buffer: Buffer.from(buffer, "base64") });
  await expect(page.locator("#code")).toContainText("url(our-shop-1.png)");
  await expect(page.locator("#read")).toHaveText("Every word reads well");
  expect(await code(page)).not.toContain("data:");
  await page.locator("#code-tabs").getByText("CSS files").click();
  await expect(page.locator("#code")).toContainText("beside your page: our-shop-1.png");
  await page.locator("#undo").click();
  await page.locator("#code-tabs").getByText("HTML").click();
  await expect(page.locator("#code")).toContainText("url(photo.jpg)");
});

test("Surprise me gives readable looks, and leaves what is locked", async ({ page }) => {
  await open(page);
  for (const name of ["list", "bars", "month", "people"] as const) {
    await choose(page, name);
    for (let i = 0; i < 4; i++) {
      await press(page.locator("#surprise"));
      const style = await page.locator("#stage .widget").getAttribute("style");
      await expect(page.locator("#read"), `${name} ${style ?? ""}`).toHaveText("Every word reads well");
    }
  }
  const color = async (): Promise<string | undefined> => /--ab-widget-(?:color|bg): [^;"]*/.exec(await code(page))?.[0];
  const before = await color();
  await page.getByRole("button", { name: "Surprise me leaves the color and background" }).click();
  for (let i = 0; i < 3; i++) await press(page.locator("#surprise"));
  expect(await color()).toBe(before);
});

test("a widget people have can be pasted, and nothing in it runs", async ({ page }) => {
  await open(page);
  await choose(page, "agenda");
  await page.getByRole("button", { name: "Violet" }).click();
  const html = await code(page);
  await page.locator("#over").click();
  await choose(page, "number");
  await page.locator("#paste").click();
  const dialog = page.locator("#paste-box");
  await dialog.getByRole("textbox").fill("<p>Hello</p>");
  await dialog.getByRole("button", { name: "Use it" }).click();
  await expect(dialog.getByRole("alert")).toContainText("no Abgin widget");
  const bad = html
    .replace('<h3 class="widget-title">', "<script>window.ran = 1</script>$&")
    .replace("<ul", '<ul onclick="ran = 1"');
  await dialog.getByRole("textbox").fill(bad);
  await dialog.getByRole("button", { name: "Use it" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("#name")).toHaveText(titleOf("agenda"));
  expect(await code(page)).toBe(html);
  expect(await page.evaluate(() => "ran" in window)).toBe(false);
  // The design is still here after a reload, and the page around it too.
  await page.locator("#styles").getByText("Clay").click();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.locator("#name")).toHaveText(titleOf("agenda"));
  await expect(page.locator("#page")).toHaveAttribute("data-style", "clay");
  expect(await code(page)).toBe(html);
});

test("the copy button gives the HTML, whatever the code shows", async ({ page }) => {
  await page.addInitScript(() => {
    const writes: string[] = [];
    Object.assign(window, { writes });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: (text: string) => Promise.resolve(void writes.push(text)) },
    });
  });
  await open(page);
  const html = await code(page);
  await page.locator("#code-tabs").getByText("CSS files").click();
  const css = await code(page);
  await page.locator("#copy").click();
  await expect(page.locator("#said")).toHaveText("Copied.");
  await page.locator("#copy-this").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { writes: string[] }).writes)).toEqual([html, css]);
});

test("names stylesheets and scripts that exist", async ({ page }) => {
  await open(page);
  await page.locator("#styles").getByText("Jelly").click();
  await page.locator("#page-theme").selectOption({ index: 2 });
  const exported = Object.fromEntries(
    ["css", "styles", "widgets", "ui"].map((name) => {
      const file = new URL(`../../packages/${name}/package.json`, import.meta.url);
      return [name, JSON.parse(readFileSync(file, "utf8")) as { exports: Record<string, unknown> }];
    }),
  );
  // All widgets in one go in the page: a call for each press would take most of the time of the test.
  const shown = await page.evaluate(() => {
    const read = (): string => document.querySelector("#code")?.textContent ?? "";
    const tab = (value: string): HTMLElement | null => document.querySelector(`#code-tabs input[value="${value}"]`);
    tab("css")?.click();
    return [...document.querySelectorAll<HTMLElement>("#widgets .g-kind > button")].map((press) => {
      press.click();
      const css = read();
      const script = tab("js");
      script?.click();
      const js = script ? read() : "";
      tab("css")?.click();
      return { title: press.textContent, css, js };
    });
  });
  expect(shown.map(({ title, js }) => [title, js !== ""]).sort()).toEqual(
    Object.values(ABOUTS)
      .map((about) => [about.title, Boolean(about.script)])
      .sort(),
  );
  const used = shown.flatMap(({ css, js }) => [...`${css}${js}`.matchAll(/"(@abgin\/[^"]+)"/g)]);
  const seen = new Set(used.map(([, path = ""]) => path));
  const missing = [...seen].filter((path) => {
    const [, name = "", rest] = /^@abgin\/(\w+)(?:\/(.*))?$/.exec(path) ?? [];
    const own = exported[name]?.exports ?? {};
    return rest?.endsWith(".css")
      ? !existsSync(new URL(`../../packages/${name}/dist/${rest}`, import.meta.url))
      : !((rest ? `./${rest}` : ".") in own);
  });
  expect(missing).toEqual([]);
  expect(seen.size).toBeGreaterThan(NAMES.length + 8);
});

test("fits a phone, one thing at a time under the preview", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await open(page);
  const wide = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const tabs = page.locator("#tabs");
  await expect(page.locator("#widgets")).toBeVisible();
  await kind(page, "trend").click();
  await expect(page.locator("#panel")).toBeVisible();
  expect(await wide()).toBe(0);
  for (const [name, id] of [
    ["Content", "panel"],
    ["Code", "code"],
    ["Widget", "widgets"],
  ] as const) {
    await tabs.getByText(name, { exact: true }).click();
    await expect(page.locator(`#${id}`)).toBeVisible();
    await expect(page.locator("#stage .widget")).toBeInViewport();
    expect(await wide()).toBe(0);
  }
  // With more room the list and the code stand beside the panel, which goes back to its own two tabs.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator("#panel-tabs input:checked")).toHaveValue("look");
  await expect(page.locator("#panel")).toBeVisible();
  expect(errors).toEqual([]);
});

test("cuts no button at any width", async ({ page }) => {
  await open(page);
  for (const width of [1600, 1366, 1280, 1200, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 800 });
    const cut = (): Promise<string[]> =>
      page.evaluate(() =>
        ["html", ".g-top", ".g-around", ".g-styles", ".g-under", ".g-code-top"].filter((name) => {
          const bar = document.querySelector(name);
          if (!bar) return false;
          // The top bar keeps its edge free too; only Firefox counts that edge in scrollWidth.
          const end = bar.getBoundingClientRect().right - parseFloat(getComputedStyle(bar).paddingInlineEnd);
          const over = name === ".g-top" && bar.lastElementChild!.getBoundingClientRect().right > end + 0.5;
          return over || bar.scrollWidth > bar.clientWidth;
        }),
      );
    await expect.poll(cut, `${String(width)} pixels wide`).toEqual([]);
  }
});

for (const style of ["standard", "glass", "clay", "jelly", "skeuo", "neumorphism"])
  test(`has no accessibility problems in ${style}`, async ({ page }) => {
    await open(page);
    // The widgets themselves are tested in widgets-static.e2e.ts. The small ones of the list are taken off the page,
    // for all of them are drawn again at each change of the style.
    await page.locator(".g-thumb").evaluateAll((thumbs) => {
      for (const thumb of thumbs) thumb.replaceWith(thumb.cloneNode(false));
    });
    await page.locator(`#styles input[value="${style}"]`).check({ force: true });
    await page.addStyleTag({ content: "*, ::before, ::after { transition: none !important }" });
    for (const [name, now] of [
      ["trend", "look"],
      ["list", "content"],
    ] as const) {
      await choose(page, name);
      await tab(page, now);
      await page.locator("#panel").evaluate((panel) => {
        for (const fold of panel.querySelectorAll("details")) fold.open = true;
      });
      for (let mode = 0; mode < 2; mode++) {
        await page.locator("#mode").click();
        const axe = new AxeBuilder({ page })
          .options({ resultTypes: ["violations"] })
          .withTags(TAGS)
          .exclude("#stage");
        const { violations } = await axe.analyze();
        expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html, nodes[0]?.any[0]?.message])).toEqual([]);
      }
    }
  });
