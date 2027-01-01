// A server that draws the page anew in place, as Livewire, Turbo and htmx do with a morph: it takes away what a script wrote
// on the elements and the parts it added. What `@abgin/ui/auto` mounted starts again then (docs/INSTALLATION.md).

import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const PARTS = `
  <div class="toolbar" role="toolbar" aria-label="Text"><button class="btn">Bold</button><button class="btn">Italic</button></div>
  <div class="calendar"><input type="date" value="2026-03-12" aria-label="Day"></div>
  <div class="chart chart-bar" data-chart aria-label="Visits"><div class="chart-mark" data-value="4">Mon</div><div class="chart-mark" data-value="7">Tue</div></div>
  <div class="code-entry"><input class="input" inputmode="numeric" maxlength="6" aria-label="Code"></div>
  <div class="date-field"><input class="input" type="date" value="2026-03-12" aria-label="Due"></div>
  <div class="tabs"><div class="tabs-list" role="tablist"><button class="tab" role="tab">One</button><button class="tab" role="tab">Two</button></div>
    <div class="tabs-panel" role="tabpanel">First</div><div class="tabs-panel" role="tabpanel">Second</div></div>
  <button class="btn" data-theme-switch aria-label="Theme">Theme</button>`;
const FORM = `
  <div class="combobox"><input class="input" id="city" list="cities" aria-label="City"><datalist id="cities"><option>Lisbon</option><option>London</option></datalist></div>
  <input class="input input-format" id="price" data-format="money" data-currency="EUR" lang="en" type="number" step="0.01" aria-label="Price">`;

/** Mounts everything on `html`, and gives the page a `redraw()` that brings it back to `html` the way a morph does. */
async function show(page: Page, html: string): Promise<void> {
  await open(page, [CSS.all], `<main id="page">${html}</main>`);
  await page.evaluate(async (html) => {
    const morph = (from: Element, to: Element): void => {
      for (const { name } of [...from.attributes]) if (!to.hasAttribute(name)) from.removeAttribute(name);
      for (const { name, value } of to.attributes)
        if (from.getAttribute(name) !== value) from.setAttribute(name, value);
      let at = from.firstChild;
      for (const next of [...to.childNodes]) {
        if (at?.nodeName === next.nodeName) {
          if (at instanceof Element) morph(at, next as Element);
          else if (at.nodeValue !== next.nodeValue) at.nodeValue = next.nodeValue;
          at = at.nextSibling;
        } else from.insertBefore(next.cloneNode(true), at);
      }
      while (at) {
        const after = at.nextSibling;
        at.remove();
        at = after;
      }
    };
    Object.assign(window, {
      redraw() {
        const next = document.createElement("main");
        next.id = "page";
        next.innerHTML = html;
        morph(document.querySelector("#page") as Element, next);
      },
    });
    const [{ autoInit }, { createScope }] = await Promise.all([
      import("@abgin/ui/auto"),
      import("@abgin/core/lifecycle"),
    ]);
    await autoInit(createScope()).ready;
  }, html);
}
const redraw = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (window as unknown as { redraw(): void }).redraw();
  });
/** Every element of the page with its attributes in order, without the numbers in the ids. */
const drawn = (page: Page): Promise<string> =>
  page.locator("#page *").evaluateAll((all) =>
    all
      .map((each) => {
        const own = [...each.attributes].filter(({ name }) => name !== "data-abgin-on");
        const attributes = own.map(({ name, value }) => `${name}="${value}"`).sort();
        return `${each.localName} ${attributes.join(" ")} ${each.children.length ? "" : each.textContent}`;
      })
      .join("\n")
      .replace(/ab(?:gin)?-[a-z-]+-\d+/g, "id"),
  );

test("components are whole again after a server drew the page anew", async ({ page }) => {
  await show(page, PARTS);
  await expect(page.locator(".date-field-button")).toBeVisible();
  await expect(page.getByRole("grid")).toBeVisible();
  await page.getByRole("tab", { name: "Two" }).click();
  await expect(page.locator(".tabs-indicator[data-moving]")).toHaveCount(1);
  const before = await drawn(page);
  await redraw(page);
  await expect.poll(() => drawn(page)).toBe(before);
  await redraw(page);
  await expect.poll(() => drawn(page), "and every time after that").toBe(before);
});

test("someone who types goes on typing: the list stays open, the number and the caret stay", async ({ page }) => {
  await show(page, FORM);
  await page.locator("#city").pressSequentially("Lis");
  await expect(page.getByRole("option", { name: "Lisbon" })).toBeVisible();
  await redraw(page);
  await page.keyboard.type("b");
  await expect(page.getByRole("option", { name: "Lisbon" })).toBeVisible();
  await expect(page.locator("#city")).toHaveValue("Lisb");

  const price = page.locator("#price");
  await expect(price).toHaveAttribute("type", "text");
  await price.click();
  await page.keyboard.type("1234");
  await expect(price).toHaveValue("1,234");
  await redraw(page);
  await expect(price).toHaveValue("1,234");
  await page.keyboard.type("5");
  await expect(price).toHaveValue("12,345");
});

test("a framework that wakes up late or writes its own values again finds everything as people left it", async ({
  page,
}) => {
  await show(
    page,
    `<section data-abgin-wait><div class="tabs" id="late"><div class="tabs-list" role="tablist"><button class="tab" role="tab">One</button></div>
      <div class="tabs-panel" role="tabpanel">First</div></div></section>
    <nav class="sidebar" id="side" aria-label="Side"><a class="sidebar-item" href="#a">A</a></nav>
    <div class="input-group"><input class="input" id="secret" type="password" value="open" aria-label="Password">
      <button type="button" class="btn input-group-password" aria-label="Show"></button></div>
    <div popover class="navbar-items" id="links"><a href="#b">B</a></div>${FORM}`,
  );
  // Nothing is written into a part that waits, and it starts when the framework is there.
  const late = page.locator("#late");
  await expect(page.locator("#price")).toHaveAttribute("type", "text");
  await expect(late).not.toHaveAttribute("data-abgin-on");
  await expect(late.locator("[role=tab]")).not.toHaveAttribute("aria-selected");
  await page.locator("section").evaluate((part) => {
    part.removeAttribute("data-abgin-wait");
  });
  await expect(late.locator("[role=tab]")).toHaveAttribute("aria-selected", "true");

  // React writes the type of a field again at every update, and all classes when one changes.
  await page.locator("#price").pressSequentially("1234");
  await page.locator("#price").evaluate((input: HTMLInputElement) => (input.type = "number"));
  await expect(page.locator("#price")).toHaveAttribute("type", "text");
  await expect(page.locator("#price")).toHaveValue("1,234");
  await page.evaluate(async () => {
    const { setCollapsed } = await import("@abgin/ui/sidebar");
    const side = document.getElementById("side") as HTMLElement;
    setCollapsed(side, true);
    side.className = "sidebar sidebar-sticky";
  });
  await expect(page.locator("#side")).toHaveClass("sidebar sidebar-sticky sidebar-collapsed");

  // A link in the panel of a phone changes the page without loading it.
  await page.locator("#links").evaluate((panel: HTMLElement) => {
    panel.showPopover();
  });
  await page.locator("#links a").click();
  await expect(page.locator("#links:popover-open")).toHaveCount(0);
});
