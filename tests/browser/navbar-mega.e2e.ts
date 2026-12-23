// Mega menu (docs/components/navbar-mega.md, its own navbar-mega.css): an item of the bar opens a wide panel under the
// whole bar, with the site's pages in groups side by side. The panel is a popover, so the browser opens and closes it: one at a time,
// with Escape and a tap outside. In a narrow bar it opens over the opened list, as one column. The words stay readable
// in every style.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

/** The bar, and the mega menu's own stylesheet. */
const SHEETS = ["/packages/css/dist/components/navbar.css", "/packages/css/dist/components/navbar-mega.css"];
const group = (id: string, title: string, links: readonly (readonly [string, string?])[]): string =>
  `<section class="navbar-mega-group" aria-labelledby="${id}"><h2 class="navbar-mega-title" id="${id}">${title}</h2>
    <ul class="navbar-mega-list">${links
      .map(
        ([name, note]) =>
          `<li><a class="navbar-mega-link" href="#${name.toLowerCase()}"${name === "Styles" ? ' aria-current="page"' : ""}><span>${name}</span>${note ? ` <span class="navbar-mega-note">${note}</span>` : ""}</a></li>`,
      )
      .join("")}</ul></section>`;
const BAR = (attributes = ""): string => `<nav class="navbar" aria-label="Main" ${attributes}>
  <a class="navbar-brand" href="#">Abgin</a>
  <button type="button" class="btn btn-ghost navbar-toggle" popovertarget="links" aria-label="Menu">=</button>
  <ul class="navbar-items" id="links" popover>
    <li><button type="button" class="navbar-link navbar-mega" id="products-button" popovertarget="products">Products</button>
      <div class="navbar-mega-panel" popover id="products">
        ${group("build", "Build", [
          ["Components", "Parts ready to use"],
          ["Styles", "Six looks for one page"],
        ])}
        ${group("learn", "Learn", [["Documentation", "Start here"], ["Examples"]])}
        ${group("company", "Company", [["About"], ["Contact"]])}
      </div></li>
    <li><button type="button" class="navbar-link navbar-mega" id="help-button" popovertarget="help">Help</button>
      <div class="navbar-mega-panel" popover id="help">${group("support", "Support", [["Questions"], ["Status"]])}</div></li>
    <li><a class="navbar-link" href="#pricing">Pricing</a></li>
  </ul>
</nav><main style="block-size: 1200px"></main>`;

const openPanel = async (page: Page, id = "products"): Promise<void> => {
  await page.locator(`#${id}-button`).click();
  await expect(page.locator(`#${id}`)).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
};
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;
/** A gap token in pixels, as the bar sees it. */
const gap = (page: Page, name: string): Promise<number> =>
  page.locator(".navbar").evaluate((bar, n) => {
    const probe = document.createElement("div");
    probe.style.inlineSize = `var(${n})`;
    bar.append(probe);
    const px = probe.getBoundingClientRect().width;
    probe.remove();
    return px;
  }, name);

test.describe("mega menu", () => {
  test.use({ viewport: { width: 1100, height: 700 } });

  test("opens a panel under the whole bar, its groups side by side", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all, ...SHEETS], BAR());
    await expect(page.locator("#products")).toBeHidden();
    await openPanel(page);
    const bar = await box(page, ".navbar");
    const panel = await box(page, "#products");
    const related = await gap(page, "--ab-gap-related");
    // A related gap under the bar, and as wide as the bar.
    expect(panel.y).toBeCloseTo(bar.y + bar.height + related, 0);
    expect(panel.x).toBeCloseTo(bar.x, 0);
    expect(panel.x + panel.width).toBeCloseTo(bar.x + bar.width, 0);
    const tops = await page
      .locator("#products .navbar-mega-group")
      .evaluateAll((gs) => new Set(gs.map((g) => Math.round(g.getBoundingClientRect().top))).size);
    expect(tops).toBe(1);
    expect(errors).toEqual([]);
  });

  test("it stays under a bar that is not at the top of the page", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], `<div style="block-size: 120px"></div>${BAR()}`);
    await openPanel(page);
    const bar = await box(page, ".navbar");
    const panel = await box(page, "#products");
    expect(panel.y).toBeGreaterThan(bar.y + bar.height);
    expect(panel.y).toBeLessThan(bar.y + bar.height + 20);
  });

  test("one at a time: Escape and a tap outside close it, and its button gets the focus back", async ({
    page,
    browserName,
  }) => {
    await open(page, [CSS.all, ...SHEETS], BAR());
    await openPanel(page);
    // Safari doesn't focus a button you click, and gives the focus back only to a button that had it: there it opens
    // from the keyboard.
    if (browserName === "webkit") {
      await page.locator("#help-button").focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#help")).toBeVisible();
    } else await openPanel(page, "help");
    await expect(page.locator("#products")).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(page.locator("#help")).toBeHidden();
    await expect(page.locator("#help-button")).toBeFocused();
    await openPanel(page);
    await page.mouse.click(500, 650);
    await expect(page.locator("#products")).toBeHidden();
  });

  test("the chevron turns over while the panel is open", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, [CSS.all, ...SHEETS], BAR());
    const turn = (): Promise<number> =>
      page.locator("#products-button").evaluate((b) => {
        const m = new DOMMatrix(getComputedStyle(b, "::before").transform);
        return Math.round(Math.abs((Math.atan2(m.b, m.a) * 180) / Math.PI));
      });
    expect(await turn()).toBe(0);
    await openPanel(page);
    expect(await turn()).toBe(180);
  });

  test("by keyboard: Enter opens it, Tab goes through the groups in order, then on along the bar", async ({
    page,
    browserName,
  }) => {
    await open(page, [CSS.all, ...SHEETS], BAR());
    await page.locator("#products-button").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#products")).toBeVisible();
    const order: string[] = [];
    if (browserName === "webkit") {
      // Safari leaves links out of Tab unless its setting or Option says otherwise, and Playwright's WebKit can't hold
      // Option: there the order is the one of the page, which Safari's Tab with links follows.
      order.push(
        ...(await page.evaluate(() => {
          const all = [...document.querySelectorAll<HTMLElement>("a[href], button")];
          const from = all.indexOf(document.activeElement as HTMLElement);
          return all.slice(from + 1, from + 8).map((el) => el.textContent.trim().split(/\s+/)[0] ?? "");
        })),
      );
      expect(order).toEqual(["Components", "Styles", "Documentation", "Examples", "About", "Contact", "Help"]);
      return;
    }
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      order.push(await page.evaluate(() => document.activeElement?.textContent.trim().split(/\s+/)[0] ?? ""));
    }
    expect(order).toEqual(["Components", "Styles", "Documentation", "Examples", "About", "Contact"]);
    await page.keyboard.press("Tab");
    await expect(page.locator("#help-button")).toBeFocused();
  });

  test("a screen reader hears the button expanded, and each group by its title", async ({ page, browserName }) => {
    await open(page, [CSS.all, ...SHEETS], BAR());
    expect(
      await page.locator("#products-button").evaluate((b) => (b as HTMLButtonElement).popoverTargetElement?.id),
    ).toBe("products");
    await openPanel(page);
    if (browserName === "chromium") {
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as {
        nodes: {
          name?: { value?: string };
          role?: { value?: string };
          properties?: { name: string; value: { value: unknown } }[];
        }[];
      };
      const button = nodes.find((n) => n.role?.value === "button" && n.name?.value === "Products");
      expect(button?.properties?.find((p) => p.name === "expanded")?.value.value).toBe(true);
    }
    for (const title of ["Build", "Learn", "Company"])
      await expect(page.getByRole("region", { name: title })).toBeVisible();
    await expect(page.getByRole("region", { name: "Build" }).getByRole("link")).toHaveCount(2);
    await expect(page.getByRole("link", { name: /Styles/ })).toHaveAttribute("aria-current", "page");
  });

  test("from right to left the groups start on the right", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], BAR('dir="rtl"'));
    await openPanel(page);
    const [first, second] = await page
      .locator("#products .navbar-mega-group")
      .evaluateAll((gs) => gs.map((g) => g.getBoundingClientRect().left));
    expect(first).toBeGreaterThan(second!);
    const bar = await box(page, ".navbar");
    const panel = await box(page, "#products");
    expect(panel.x).toBeCloseTo(bar.x, 0);
    expect(panel.x + panel.width).toBeCloseTo(bar.x + bar.width, 0);
  });

  test("it fades in and drops into place, and with reduced motion opens at once", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], BAR());
    const motion = async (): Promise<number> => {
      await page.locator("#products-button").click();
      const found = await page
        .locator("#products")
        .evaluate((panel) => Number(panel.getAnimations()[0]?.effect?.getComputedTiming().duration ?? 0));
      await page.keyboard.press("Escape");
      return found;
    };
    expect(await motion()).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await motion()).toBe(0);
  });

  for (const style of STYLES)
    for (const theme of THEMES)
      test(`the titles, the links and their notes stay readable, ${style}, ${theme}`, async ({ page }) => {
        await inStyle(page, style, theme, SHEETS, BAR());
        await openPanel(page);
        const contrast = await wordContrast(
          page,
          "#products .navbar-mega-title, #products .navbar-mega-link > span:first-child, #products .navbar-mega-note",
        );
        for (const [name, ratio] of Object.entries(contrast)) expect(ratio, name).toBeGreaterThanOrEqual(4.5);
      });
});

test.describe("mega menu in a narrow bar", () => {
  test.use({ viewport: { width: 390, height: 760 } });

  test("it opens over the opened list, as one column", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], BAR());
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(page.locator("#links")).toBeVisible();
    await openPanel(page);
    // The list stays open under it.
    await expect(page.locator("#links")).toBeVisible();
    const lefts = await page
      .locator("#products .navbar-mega-group")
      .evaluateAll((gs) => new Set(gs.map((g) => Math.round(g.getBoundingClientRect().left))).size);
    expect(lefts).toBe(1);
    const panel = await box(page, "#products");
    const bar = await box(page, ".navbar");
    expect(panel.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(panel.x).toBeGreaterThan(0);
    expect(panel.x + panel.width).toBeLessThan(390);
    // It fits on the screen, and scrolls inside when it is taller.
    expect(panel.y + panel.height).toBeLessThanOrEqual(760);
  });
});
