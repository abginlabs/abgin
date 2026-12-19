// Hero (docs/components/hero.md): the big opening section of a page. The text and the picture sit side by side, or one
// above the other when there isn't room; hero-center makes one centered column; hero-cover lays the text over the
// picture. No script.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/hero.css"];

// A picture with a size of its own, so the tests don't wait for an image to load. Ids start with `id`, so a page can
// hold two heroes.
const HERO = (classes = "", width = "60rem", id = ""): string => `<section class="hero ${classes}" id="${id}hero"
  aria-labelledby="${id}title" style="inline-size: ${width}">
  <div class="hero-content" id="${id}content">
    <h1 class="hero-title" id="${id}title">Wake up somewhere new.</h1>
    <p class="hero-lead" id="${id}lead">Quiet cabins in the hills, two hours from the city.</p>
    <div class="hero-actions" id="${id}actions">
      <button type="button" class="btn btn-primary">Find a cabin</button>
      <button type="button" class="btn">Gift a stay</button>
    </div>
  </div>
  <svg class="hero-media" id="${id}media" viewBox="0 0 400 300" role="img" aria-label="Hills">
    <rect width="400" height="300" fill="#4f3f6e" />
  </svg>
</section>`;

type Box = { x: number; y: number; width: number; height: number };
const box = async (page: Page, selector: string): Promise<Box> => (await page.locator(selector).boundingBox())!;

test("the text and the picture sit side by side when there is room, the text first", async ({ page }) => {
  const errors = pageErrors(page);
  for (const dir of ["ltr", "rtl"]) {
    await open(page, SHEETS, `<div dir="${dir}">${HERO()}</div>`);
    const content = await box(page, "#content");
    const media = await box(page, "#media");
    // On one line: they overlap from top to bottom.
    expect(media.y).toBeLessThan(content.y + content.height);
    expect(content.y).toBeLessThan(media.y + media.height);
    if (dir === "ltr") expect(media.x).toBeGreaterThanOrEqual(content.x + content.width);
    else expect(media.x + media.width).toBeLessThanOrEqual(content.x);
    // The text wants a little more room than the picture.
    expect(content.width).toBeGreaterThan(media.width);
  }
  expect(errors).toEqual([]);
});

test("on a narrow screen the picture goes under the text, as wide as the hero", async ({ page }) => {
  await open(page, SHEETS, HERO("", "22rem"));
  const hero = await box(page, "#hero");
  const content = await box(page, "#content");
  const media = await box(page, "#media");
  expect(media.y).toBeGreaterThanOrEqual(content.y + content.height);
  expect(media.width).toBeCloseTo(hero.width, 0);
  // The buttons wrap rather than run off the side.
  const actions = await box(page, "#actions");
  expect(actions.x + actions.width).toBeLessThanOrEqual(hero.x + hero.width + 0.5);
});

test("the lead keeps a comfortable width and a softer color than the title", async ({ page }) => {
  await open(page, SHEETS, HERO("hero-center", "70rem"));
  const lead = await box(page, "#lead");
  expect(lead.width).toBeLessThanOrEqual(34 * 16 + 0.5);
  const [title, soft] = await page.evaluate(() =>
    ["#title", "#lead"].map((id) => getComputedStyle(document.querySelector(id)!).color),
  );
  expect(soft).not.toBe(title);
});

test("hero-center puts everything on one centered column, the picture under the text", async ({ page }) => {
  await open(page, SHEETS, HERO("hero-center"));
  const hero = await box(page, "#hero");
  const title = await box(page, "#title");
  const actions = await box(page, "#actions");
  const media = await box(page, "#media");
  const middle = hero.x + hero.width / 2;
  expect(title.x + title.width / 2).toBeCloseTo(middle, 0);
  expect(actions.x + actions.width / 2).toBeCloseTo(middle, 0);
  expect(await page.locator("#title").evaluate((el) => getComputedStyle(el).textAlign)).toBe("center");
  expect(media.y).toBeGreaterThanOrEqual(title.y + title.height);
  expect(media.width).toBeCloseTo(hero.width, 0);
});

test("hero-cover fills the section with the picture and sets the text on it, at the bottom", async ({ page }) => {
  for (const theme of ["light", "dark"]) {
    await open(page, SHEETS);
    await page.evaluate(
      ([html, theme]) => {
        document.documentElement.dataset["theme"] = theme;
        document.body.innerHTML = html!;
      },
      [HERO("hero-cover"), theme],
    );
    const hero = await box(page, "#hero");
    const media = await box(page, "#media");
    const content = await box(page, "#content");
    // Safari places the picture a few millionths of a pixel off (its scroll-linked drift, at rest).
    for (const side of ["x", "y", "width", "height"] as const) expect(media[side], side).toBeCloseTo(hero[side], 1);
    expect(hero.height).toBeGreaterThanOrEqual(Math.min(0.8 * page.viewportSize()!.height, 42 * 16) - 0.5);
    // At the bottom, with the room of the padding below it.
    const below = hero.y + hero.height - (content.y + content.height);
    expect(below).toBeGreaterThan(0);
    expect(below).toBeLessThan(content.y - hero.y);
    // The text is on top of the picture and its shade, and near white in both themes.
    const top = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x!, y!)?.id,
      [content.x + 4, (await box(page, "#title")).y + 10],
    );
    expect(top).toBe("title");
    const [r, g, b] = await page.locator("#title").evaluate((el) => window.probe.rgba(getComputedStyle(el).color));
    expect(Math.min(r, g, b)).toBeGreaterThan(240);
    // The shade lies between the picture and the text, and doesn't catch clicks.
    const shade = await page.locator("#hero").evaluate((el) => {
      const style = getComputedStyle(el, "::after");
      return { image: style.backgroundImage, events: style.pointerEvents, z: style.zIndex };
    });
    expect(shade.image).toContain("gradient");
    expect(shade.events).toBe("none");
    expect(shade.z).toBe("-1");
  }
});

test("hero-cover with hero-center puts the text in the middle", async ({ page }) => {
  await open(page, SHEETS, HERO("hero-cover hero-center"));
  const hero = await box(page, "#hero");
  const content = await box(page, "#content");
  expect(content.y + content.height / 2).toBeCloseTo(hero.y + hero.height / 2, 0);
  expect(content.x + content.width / 2).toBeCloseTo(hero.x + hero.width / 2, 0);
});

test("a cover's picture lags behind as you scroll past, but not with reduced motion", async ({ page }) => {
  await open(page, SHEETS);
  test.skip(
    !(await page.evaluate(() => globalThis.CSS.supports("animation-timeline: view()"))),
    "no scroll-driven animations in this browser",
  );
  const lag = async (motion: string): Promise<number> => {
    await page.evaluate(
      ([html, motion]) => {
        if (motion) document.documentElement.dataset["motion"] = motion;
        else delete document.documentElement.dataset["motion"];
        document.body.innerHTML = `${html}<div style="block-size: 200vh"></div>`;
        window.scrollTo(0, 0);
      },
      [HERO("hero-cover"), motion],
    );
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const before = (await box(page, "#media")).y - (await box(page, "#hero")).y;
    await page.evaluate(() => {
      window.scrollTo(0, 200);
    });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const after = (await box(page, "#media")).y - (await box(page, "#hero")).y;
    return after - before;
  };
  // The picture moves down inside the hero while the hero goes up: it moves up more slowly than the page.
  expect(await lag("")).toBeGreaterThan(5);
  expect(await lag("reduced")).toBeCloseTo(0, 0);
});

test("the sizes grow the title and the room above and below", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["xs", "sm", "md", "lg", "xl"]
      .map((size) => `<section class="hero hero-${size}"><h2 class="hero-title">x</h2></section>`)
      .join(""),
  );
  const sizes = await page.locator(".hero").evaluateAll((heroes) =>
    heroes.map((hero) => ({
      font: parseFloat(getComputedStyle(hero.firstElementChild!).fontSize),
      padding: parseFloat(getComputedStyle(hero).paddingTop),
    })),
  );
  for (let i = 1; i < sizes.length; i++) {
    expect(sizes[i]!.font).toBeGreaterThan(sizes[i - 1]!.font);
    expect(sizes[i]!.padding).toBeGreaterThan(sizes[i - 1]!.padding);
  }
  // md is the hero without a size.
  await open(page, SHEETS, `<section class="hero" id="plain"><h2 class="hero-title">x</h2></section>`);
  expect(await page.locator("#plain .hero-title").evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBe(
    sizes[2]!.font,
  );
});

test("in Windows high contrast a cover lays a plain backdrop under the text", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, SHEETS, HERO("hero-cover"));
  const shade = await page.locator("#hero").evaluate((el) => getComputedStyle(el, "::after").backgroundImage);
  expect(shade).toBe("none");
});

for (const appearance of ["standard", "glass"] as const)
  for (const theme of ["light", "dark"] as const)
    test(`heroes meet automated accessibility checks (${appearance}, ${theme})`, async ({ page }) => {
      await open(page, SHEETS);
      await page.evaluate(
        ([appearance, theme, html]) => {
          Object.assign(document.documentElement.dataset, { appearance, theme });
          document.body.innerHTML = html!;
        },
        [
          appearance,
          theme,
          `<main>${HERO()}${HERO("hero-cover", "60rem", "cover-").replace("Wake up", "Slow down")}</main>`,
        ],
      );
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
