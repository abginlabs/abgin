// The gallery (apps/playground/gallery.html): every component once, with a bar of its own settings built from its data in
// components.json. A setting changes the card's specimen and the address, a link opens a card as it was shown, Reset puts
// it back, the field looks are offered where they change something, and on a phone the bar opens in a sheet.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import registry from "../../packages/css/dist/components.json" with { type: "json" };
import { pageErrors } from "./helpers.ts";

const PAGE = "/apps/playground/dist/gallery.html";

async function open(page: Page, query = ""): Promise<string[]> {
  const errors = pageErrors(page);
  await page.goto(`${PAGE}${query}`);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  return errors;
}
const card = (page: Page, name: string) => page.locator(`article#${name}`);
const classesIn = (page: Page, name: string, selector: string): Promise<string[]> =>
  card(page, name)
    .locator(`.g-theme ${selector}`)
    .evaluateAll((all) => all.map((element) => element.getAttribute("class") ?? ""));

test("each card shows its component once in each theme, with the controls its data offers", async ({ page }) => {
  const errors = await open(page);
  for (const name of ["button", "badge", "checkbox", "tooltip"]) {
    const c = registry.components.find((each) => each.name === name);
    if (!c) throw new Error(name);
    const bar = card(page, name).locator(".g-card-bar");
    await expect(card(page, name).locator(".g-theme"), name).toHaveCount(2);
    await expect(card(page, name).locator(".g-theme > .g-cell"), name).toHaveCount(2);
    await expect(bar.locator('[data-key="color"]'), name).toHaveCount(c.modifiers.color ? 1 : 0);
    await expect(bar.locator('[data-key="size"] input'), name).toHaveCount(c.modifiers.size.length);
    const variants = await bar
      .locator('[data-key="variant"] option')
      .evaluateAll((all) => all.map((option) => (option as HTMLOptionElement).value).filter(Boolean));
    expect(variants, name).toEqual(c.modifiers.variant);
  }
  expect(errors).toEqual([]);
});

test("the field look is offered on the cards whose component it changes, found from the CSS", async ({ page }) => {
  await open(page);
  const offered = page.locator('.g-card-bar [data-key="field"]:not([hidden])');
  await expect(offered.first()).toBeAttached();
  const cards = await offered.evaluateAll((all) =>
    all.map((element) => element.closest<HTMLElement>(".g-card-bar")?.dataset["card"]),
  );
  expect(cards).toEqual(expect.arrayContaining(["input", "select", "textarea", "field", "input-group", "code-entry"]));
  for (const plain of ["checkbox", "radio", "toggle", "range", "button"]) expect(cards, plain).not.toContain(plain);
});

test("a setting changes the card and the address, a link opens it so, and Reset puts it back", async ({ page }) => {
  // The page opens more than once here, and it holds every component.
  test.setTimeout(120_000);
  await open(page, "?theme=light");
  const button = card(page, "button");
  await button.locator('input[value="error"]').check();
  await button.locator('label:has(input[value="lg"])').click();
  await button.locator("select[aria-label=Variant]").selectOption("outline");
  expect(await classesIn(page, "button", ".btn")).toEqual(["btn btn-error btn-lg btn-outline"]);
  expect(new URL(page.url()).hash).toBe("#button?color=error&size=lg&variant=outline");
  // Only this card changed.
  expect(await classesIn(page, "fab", ".btn")).not.toContain("btn-error");

  await open(page, "#button?color=success&size=sm&theme=dark");
  await expect(button.locator(".g-theme")).toHaveAttribute("data-theme", "dark");
  expect(await classesIn(page, "button", ".btn")).toEqual(["btn btn-success btn-sm"]);
  await expect(button.locator('input[value="success"]')).toBeChecked();
  await expect(button).toBeInViewport();

  await button.locator("[data-reset]").click();
  await expect(button.locator(".g-theme")).toHaveCount(2);
  expect(new URL(page.url()).hash).toBe("#button");
  await expect(button.locator("[data-reset]")).toBeHidden();
  expect(await classesIn(page, "button", ".btn")).not.toContain("btn btn-success btn-sm");
});

test("a card's field look and theme are its own: the page's dials change the others", async ({ page }) => {
  // The page opens more than once here, and it holds every component.
  test.setTimeout(120_000);
  await open(page, "?field=underline");
  const input = card(page, "input");
  await input.locator("select[aria-label='Field look']").selectOption("outline");
  for (const column of await input.locator(".g-theme").all()) await expect(column).toHaveClass(/\bfield-outline\b/);
  await expect(card(page, "select").locator(".g-theme").first()).toHaveClass(/\bfield-underline\b/);
  await input.locator('label:has(input[value="dark"])').click();
  await expect(input.locator(".g-theme")).toHaveCount(1);
  // The page goes to light and dark side by side: the card stays dark.
  await page.locator('#dials label:has(input[name="theme"][value="light"])').click();
  await expect(card(page, "select").locator(".g-theme")).toHaveCount(1);
  await expect(input.locator(".g-theme")).toHaveAttribute("data-theme", "dark");
});

test("the More settings open beside their button and change the card", async ({ page }) => {
  await open(page, "?theme=light");
  const button = card(page, "button");
  await button.getByRole("button", { name: "More" }).click();
  const more = page.locator("#cs-button-more");
  await expect(more).toBeVisible();
  await more.locator("select[aria-label=Shape]").selectOption("pill");
  expect(await classesIn(page, "button", ".btn")).toEqual([expect.stringMatching(/\bbtn-pill\b/)]);
});

test("on a phone a card's settings open in a sheet and go back to the card", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "?theme=light");
  const input = card(page, "input");
  await expect(input.locator(".g-card-bar")).toBeHidden();
  await input.locator("[data-tune]").click();
  const sheet = page.locator("#card-sheet");
  await expect(sheet).toBeVisible();
  await sheet.locator('label:has(input[value="lg"])').click();
  expect(await classesIn(page, "input", ".input")).toEqual(["input input-lg"]);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(input.locator(".card-body > .g-card-bar")).toHaveCount(1);
});

test("the bars pass the automated accessibility checks", async ({ page }) => {
  await open(page, "?category=actions&theme=light");
  const results = await new AxeBuilder({ page }).include(".g-card-bar").analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" ")}`)).toEqual([]);
});

// Every specimen fits its column: centered content never goes past the start edge, two themes that don't fit side by side
// stack, and a card that is still too wide takes the whole row. What scrolls or clips on purpose inside its own box (a
// carousel, a data table) shows what it hides itself; a code entry's field reaches past its boxes and is clear there.
for (const width of [1440, 390])
  for (const design of ["standard", "skeuo"])
    for (const dir of ["ltr", "rtl"])
      test(`every specimen fits its column: ${design}, ${String(width)} px, ${dir}`, async ({ page }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        // Menus, popovers and dialogs shown open in place, so what they hold is checked too.
        await open(page, `?theme=both&design=${design}&dir=${dir}&open=on`);
        // Cards out of view are laid out once they are scrolled to; a moment for the sizes to settle. What opens there
        // starts its entrance only then (an alert pops in from a little larger), so a transition still running is
        // taken to its end: the column is measured as it settles. A few cards at a time: all of them at once make one
        // page of thousands of elements that is laid out anew after each of their scripts.
        const cards = await page.locator(".g-component").count();
        const cut: string[] = [];
        for (let from = 0; from < cards; from += 12)
          cut.push(
            ...(await page.evaluate(async (start) => {
              const group = [...document.querySelectorAll<HTMLElement>(".g-component")].slice(start, start + 12);
              for (const article of group) article.style.contentVisibility = "visible";
              await new Promise((done) => setTimeout(done, 500));
              for (const motion of document.getAnimations()) if (motion instanceof CSSTransition) motion.finish();
              const found: string[] = [];
              for (const column of group.flatMap((article) => [...article.querySelectorAll<HTMLElement>(".g-theme")])) {
                const box = column.getBoundingClientRect();
                let out = column.scrollWidth - column.clientWidth;
                for (const element of column.querySelectorAll("*")) {
                  if (
                    element.closest("[popover]:not(:popover-open), dialog:not([open]), [hidden], .code-entry > input")
                  )
                    continue;
                  let inside = element.parentElement;
                  while (inside && inside !== column && getComputedStyle(inside).overflowX === "visible")
                    inside = inside.parentElement;
                  if (inside !== column) continue;
                  const r = element.getBoundingClientRect();
                  if (r.width && r.height) out = Math.max(out, box.left - r.left, r.right - box.right);
                }
                if (out > 1) found.push(`${column.closest("article")?.id ?? "?"} ${String(Math.round(out))} px`);
              }
              for (const article of group) article.style.contentVisibility = "";
              return [...new Set(found)];
            }, from)),
          );
        expect(cut).toEqual([]);
      });

// No text under 11 px (--ab-text-min), at the smallest size of every component, in every style: the words in a
// specimen, and the gallery's own controls, which are components too.
for (const design of ["standard", "glass", "neumorphism", "clay", "jelly", "skeuo"])
  test(`${design}: no text is under 11 px, every component at its smallest size`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the sizes are the same CSS in every browser");
    test.setTimeout(120_000);
    const errors = await open(page, `?design=${design}&theme=light`);
    await page.locator('[data-key="size"] input[value="xs"]').evaluateAll((inputs) => {
      for (const input of inputs) (input as HTMLInputElement).click();
    });
    // Every frame loads, and every card is laid out.
    await page.locator("iframe").evaluateAll((frames) => {
      for (const frame of frames) frame.removeAttribute("loading");
    });
    await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight);
    });
    await page.waitForTimeout(1500);
    const small: string[] = [];
    for (const frame of page.frames()) {
      await frame.waitForLoadState().catch(() => undefined);
      const found = await frame
        .evaluate(() => {
          const out: string[] = [];
          for (const element of document.body.querySelectorAll("*")) {
            const own = [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());
            if (!own || !element.getClientRects().length) continue;
            const size = Number.parseFloat(getComputedStyle(element).fontSize);
            // A text hidden by a size of 0, such as the name of a key drawn as a sign, is not read.
            if (size > 0 && size < 10.95)
              out.push(
                `${element.closest("article")?.id ?? location.search} ${element.className} ${size.toFixed(1)} px`,
              );
          }
          return out;
        })
        .catch(() => [] as string[]);
      small.push(...found);
    }
    expect([...new Set(small)]).toEqual([]);
    expect(errors).toEqual([]);
  });
