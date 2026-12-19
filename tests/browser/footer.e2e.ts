// Footer (docs/components/footer.md): the band at the end of a page. The name at the start, columns of links at the far
// end that wrap under it when there isn't room, and the small print on the last line. No script.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/footer.css"];

const FOOTER = (classes = "", width = "60rem"): string => `<footer class="footer ${classes}" id="footer"
  style="inline-size: ${width}">
  <div class="footer-brand" id="brand"><a href="#footer" id="name">Cove</a><p>Shared notes for small teams.</p></div>
  <nav class="footer-nav" id="nav" aria-label="Footer">
    <div id="product">
      <h2 class="footer-title" id="title">Product</h2>
      <ul><li><a href="#footer" id="features">Features</a></li><li><a href="#footer">Pricing</a></li></ul>
    </div>
    <div id="company">
      <h2 class="footer-title">Company</h2>
      <ul><li><a href="#footer">About</a></li><li><a href="#footer">Jobs</a></li></ul>
    </div>
    <div id="help">
      <h2 class="footer-title">Help</h2>
      <ul><li><a href="#footer">Support</a></li><li><a href="#footer">Contact us</a></li></ul>
    </div>
  </nav>
  <div class="footer-bottom" id="bottom">
    <small id="small">© 2026 Cove</small>
    <ul id="legal"><li><a href="#footer">Privacy</a></li><li><a href="#footer">Terms</a></li></ul>
  </div>
</footer>`;

type Box = { x: number; y: number; width: number; height: number };
const box = async (page: Page, selector: string): Promise<Box> => (await page.locator(selector).boundingBox())!;
const style = (page: Page, selector: string, property: string): Promise<string> =>
  page.locator(selector).evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);

test("the name sits at the start and the columns of links at the far end, on one line", async ({ page }) => {
  const errors = pageErrors(page);
  for (const dir of ["ltr", "rtl"]) {
    await open(page, SHEETS, `<div dir="${dir}">${FOOTER()}</div>`);
    const footer = await box(page, "#footer");
    const brand = await box(page, "#brand");
    const nav = await box(page, "#nav");
    const columns = await Promise.all(["#product", "#company", "#help"].map((id) => box(page, id)));
    expect(nav.y).toBeCloseTo(brand.y, 0);
    if (dir === "ltr") {
      expect(brand.x).toBeCloseTo(footer.x, 0);
      expect(nav.x + nav.width).toBeCloseTo(footer.x + footer.width, 0);
      expect(columns[1]!.x).toBeGreaterThan(columns[0]!.x);
    } else {
      expect(brand.x + brand.width).toBeCloseTo(footer.x + footer.width, 0);
      expect(nav.x).toBeCloseTo(footer.x, 0);
      expect(columns[1]!.x).toBeLessThan(columns[0]!.x);
    }
    // Side by side, each at least 9rem wide.
    for (const column of columns) {
      expect(column.y).toBeCloseTo(columns[0]!.y, 0);
      expect(column.width).toBeGreaterThanOrEqual(9 * 16 - 0.5);
    }
  }
  expect(errors).toEqual([]);
});

test("on a phone the columns wrap under the name and start at the start", async ({ page }) => {
  await open(page, SHEETS, FOOTER("", "22rem"));
  const footer = await box(page, "#footer");
  const brand = await box(page, "#brand");
  const [product, company, help] = await Promise.all(["#product", "#company", "#help"].map((id) => box(page, id)));
  expect(product!.y).toBeGreaterThan(brand.y + brand.height);
  expect(product!.x).toBeCloseTo(footer.x, 0);
  // Two columns fit on the line; the third starts the next one.
  expect(company!.y).toBeCloseTo(product!.y, 0);
  expect(help!.y).toBeGreaterThan(product!.y + product!.height);
  expect(help!.x).toBeCloseTo(footer.x, 0);
});

test("the last line spans the footer, with a line above it, and its links in a row", async ({ page }) => {
  await open(page, SHEETS, FOOTER());
  const footer = await box(page, "#footer");
  const nav = await box(page, "#nav");
  const bottom = await box(page, "#bottom");
  expect(bottom.width).toBeCloseTo(footer.width, 0);
  expect(bottom.y).toBeGreaterThan(nav.y + nav.height);
  expect(await style(page, "#bottom", "border-top-style")).toBe("solid");
  const links = await page.locator("#legal li").evaluateAll((items) => items.map((li) => li.getBoundingClientRect().y));
  expect(links[1]).toBeCloseTo(links[0]!, 0);
  // The small print is as big as the rest of the footer.
  expect(await style(page, "#small", "font-size")).toBe(await style(page, "#footer", "font-size"));
});

test("a list straight inside the nav is one row of links", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<footer class="footer"><nav class="footer-nav" aria-label="Footer"><ul id="row">
      <li><a href="#row">Features</a></li><li><a href="#row">Pricing</a></li><li><a href="#row">Questions</a></li>
    </ul></nav></footer>`,
  );
  const ys = await page.locator("#row li").evaluateAll((items) => items.map((li) => li.getBoundingClientRect().y));
  expect(new Set(ys.map(Math.round)).size).toBe(1);
  expect(await style(page, "#row", "list-style-type")).toBe("none");
});

test("links are quiet until you point at them, and links and lists with a class of their own keep their look", async ({
  page,
}) => {
  const own = (id: string): string =>
    `<a class="link" href="#footer" id="${id}-link">Own</a><ul class="menu" id="${id}-menu"><li>x</li></ul>`;
  await open(page, SHEETS, `${FOOTER()}<div id="outside">${own("out")}</div>`);
  await page.evaluate((html) => {
    document.querySelector("#bottom")!.insertAdjacentHTML("beforeend", html);
  }, own("in"));
  const quiet = await style(page, "#features", "color");
  const strong = await style(page, "#title", "color");
  expect(quiet).not.toBe(strong);
  expect(await style(page, "#features", "text-decoration-line")).toBe("none");
  // The name stands out like the headings.
  expect(await style(page, "#name", "color")).toBe(strong);
  await page.locator("#features").hover();
  await expect.poll(() => style(page, "#features", "color")).toBe(strong);
  expect(await style(page, "#features", "text-decoration-line")).toBe("underline");
  for (const [part, properties] of [
    ["link", ["color", "text-decoration-line"]],
    ["menu", ["display", "padding-top", "padding-left", "list-style-type"]],
  ] as const)
    for (const property of properties)
      expect(await style(page, `#in-${part}`, property), `${part} ${property}`).toBe(
        await style(page, `#out-${part}`, property),
      );
});

test("footer-center puts everything on one centered column", async ({ page }) => {
  await open(page, SHEETS, FOOTER("footer-center"));
  const footer = await box(page, "#footer");
  const middle = footer.x + footer.width / 2;
  for (const id of ["#brand", "#nav"]) {
    const part = await box(page, id);
    expect(part.x + part.width / 2, id).toBeCloseTo(middle, 0);
  }
  // The last line keeps its things side by side, centered together.
  const small = await box(page, "#small");
  const legal = await box(page, "#legal");
  expect((small.x + legal.x + legal.width) / 2).toBeCloseTo(middle, 0);
  const brand = await box(page, "#brand");
  const nav = await box(page, "#nav");
  expect(nav.y).toBeGreaterThan(brand.y + brand.height);
});

test("the sizes grow the text and the room around it", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["xs", "sm", "md", "lg", "xl"]
      .map((size) => `<footer class="footer footer-${size}"><h2 class="footer-title">x</h2></footer>`)
      .join(""),
  );
  const sizes = await page.locator(".footer").evaluateAll((footers) =>
    footers.map((footer) => ({
      font: parseFloat(getComputedStyle(footer).fontSize),
      padding: parseFloat(getComputedStyle(footer).paddingTop),
    })),
  );
  for (let i = 1; i < sizes.length; i++) {
    expect(sizes[i]!.font).toBeGreaterThanOrEqual(sizes[i - 1]!.font);
    expect(sizes[i]!.padding).toBeGreaterThan(sizes[i - 1]!.padding);
  }
  expect(sizes[4]!.font).toBeGreaterThan(sizes[0]!.font);
});

test("a footer has no glass of its own: it scrolls with the page, like the content", async ({ page }) => {
  await open(page, SHEETS, FOOTER());
  await page.evaluate(() => {
    document.documentElement.dataset["appearance"] = "glass";
  });
  expect(await style(page, "#footer", "backdrop-filter")).toBe("none");
  expect(await style(page, "#footer", "background-color")).toBe("rgba(0, 0, 0, 0)");
});

for (const appearance of ["standard", "glass"] as const)
  for (const theme of ["light", "dark"] as const)
    test(`footers meet automated accessibility checks (${appearance}, ${theme})`, async ({ page }) => {
      await open(page, SHEETS);
      await page.evaluate(
        ([appearance, theme, html]) => {
          Object.assign(document.documentElement.dataset, { appearance, theme });
          document.body.innerHTML = html!;
        },
        [appearance, theme, `<main><h1>Cove</h1></main>${FOOTER()}`],
      );
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
