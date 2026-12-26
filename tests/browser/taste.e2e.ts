// A taste on a page (packages/taste/README.md, @abgin/taste): Nowruz on ordinary components. The rules that keep it
// polite: its pictures cover no word, dress no error, move nothing, say nothing to a screen reader and catch no click;
// one figure and one dressed button in a view; the effect stops by itself; people who ask for less motion, print or
// high contrast get what they asked for. And each part of it can be turned off alone.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors, settled } from "./helpers.ts";
import { STYLES, THEMES, wordContrast } from "./readable.ts";

const TASTE = "/packages/taste/dist/nowruz.css";
const SHEETS = [
  CSS.all,
  ...["neumorphism", "clay", "jelly", "skeuo"].map((style) => `/packages/styles/dist/${style}.css`),
  ...["empty-state", "hero"].map((name) => `/packages/css/dist/components/${name}.css`),
  "/packages/css/dist/themes/caspian.css",
];

const card = (id: string, title: string, inside = "", classes = ""): string =>
  `<article class="card ${classes}" id="${id}"><div class="card-body"><h2 class="card-title">${title}</h2>${inside}</div></article>`;
const PAGE = `
  <style>
    body { margin: 0; }
    header, .grid { margin: 1rem 2rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); gap: 3.5rem 1.5rem; padding-block-start: 2.5rem; }
    .hero { padding: 3rem 2rem 7rem; }
  </style>
  <header><nav class="navbar" aria-label="Main"><a class="navbar-brand" href="#stay">Plum House</a></nav></header>
  <main>
    <section class="hero"><div class="hero-content"><h1 class="hero-title">Your room is ready</h1>
      <p class="hero-lead">Seven rooms and one long table.</p>
      <div class="hero-actions"><a class="btn btn-soft" href="#stay">See your week</a></div></div></section>
    <div class="grid">
      ${card(
        "stay",
        "The garden room",
        `<p>Three nights, breakfast at the long table.</p>
         <label for="warm">Room temperature</label><input class="range" type="range" id="warm" value="50">
         <label class="field-inline"><input class="toggle" type="checkbox" role="switch" checked><span class="field-label">Light the stove</span></label>
         <button type="button" class="btn btn-primary btn-block">Confirm</button>`,
      )}
      ${card("week", "This week", `<p>Friday to Monday.</p><button type="button" class="btn btn-primary">Change</button>`)}
      ${card("bill", "Your bill", `<p>The last payment did not go through.</p>`, "card-error")}
      ${card("nested", "Rooms", card("inner", "The attic"))}
      <div data-taste="off">${card("report", "Report", `<p>Two rooms are free.</p>`)}</div>
    </div>
    <div class="grid" id="empty">
      ${card("letters", "Letters", `<div class="empty-state"><h3 class="empty-state-title">No letters yet</h3><p>They arrive here.</p></div>`)}
    </div>
  </main>`;

interface Options {
  readonly style?: string;
  readonly theme?: string;
  readonly effect?: boolean;
}
/** Opens the page and puts the taste on, as an app does: with one import. */
async function wear(page: Page, { style = "standard", theme = "light", effect = false }: Options = {}): Promise<void> {
  await open(page, SHEETS, PAGE);
  await page.evaluate(
    async ([look, scheme, falls]) => {
      const root = document.documentElement;
      root.dataset["style"] = look;
      root.dataset["theme"] = scheme;
      if (!falls) root.dataset["tasteEffect"] = "off";
      await import("@abgin/taste/nowruz");
    },
    [style, theme, effect] as const,
  );
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");
}
const root = (page: Page, name: string, value: string | null): Promise<void> =>
  page.evaluate(
    ([attribute, to]) => {
      if (to === null) document.documentElement.removeAttribute(attribute);
      else document.documentElement.setAttribute(attribute, to);
    },
    [name, value] as const,
  );
const primary = (page: Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ab-color-primary"));
/** What a free layer of a part shows: `none` when the taste doesn't use it. */
const layer = (page: Page, selector: string, which: "::before" | "::after"): Promise<string> =>
  page.locator(selector).evaluate((el, pseudo) => getComputedStyle(el, pseudo).content, which);

test("one import dresses the page: grass on the cards, one figure, one button, one garden", async ({ page }) => {
  const errors = pageErrors(page);
  await wear(page);
  const dressed = await page.locator("[data-taste-edge]").evaluateAll((cards) => cards.map((one) => one.id));
  expect(dressed, "no error, no card in a card, and nothing in a part that turned it off").toEqual([
    "stay",
    "week",
    "nested",
    "letters",
  ]);
  await expect(page.locator("[data-taste-sitter]")).toHaveCount(1);
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-sitter");
  await expect(page.locator("[data-taste-lead]")).toHaveCount(1);
  await expect(page.locator("#stay .btn-primary")).toHaveAttribute("data-taste-lead", "beside");
  await expect(page.locator(".hero")).toHaveAttribute("data-taste-scene");
  expect(await layer(page, ".navbar", "::after")).not.toBe("none");
  expect(errors).toEqual([]);
});

for (const style of STYLES) {
  test(`nothing moves when it goes on, in ${style} and every shape`, async ({ page }) => {
    await wear(page, { style });
    const places = (): Promise<string[]> =>
      page.locator("main *, header *").evaluateAll((parts) =>
        parts
          // The empty state is the exception: its picture is taller than its icon. A slider has room for a larger
          // handle inside its own line.
          .filter((el) => !el.closest("#empty, .range"))
          .map((el) => {
            const box = el.getBoundingClientRect();
            return `${el.id || el.getAttribute("class") || el.tagName} ${[box.x, box.y, box.width, box.height].map((v) => v.toFixed(1)).join(" ")}`;
          }),
      );
    for (const shape of [null, "square", "soft", "regular", "round"]) {
      await root(page, "data-shape", shape);
      await root(page, "data-taste", null);
      await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");
      const on = await places();
      await root(page, "data-taste", "off");
      await expect(page.locator("[data-taste-edge]")).toHaveCount(0);
      expect(on, shape ?? "its own shape").toEqual(await places());
    }
  });

  for (const theme of THEMES)
    test(`every word stays readable in ${style}, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 1600 });
      await wear(page, { style, theme });
      await settled(page);
      const words = ".navbar-brand, .hero-title, .hero-lead, .card-title, .card p, label[for], .empty-state-title";
      for (const [word, contrast] of Object.entries(await wordContrast(page, words)))
        expect(contrast, word).toBeGreaterThanOrEqual(4.5);
      // The words of a hero stay clear of the garden from the other side too, and on a phone.
      for (const width of [360, 760]) {
        await page.setViewportSize({ width, height: 900 });
        await root(page, "dir", width === 360 ? null : "rtl");
        // Some browsers keep a scroll bar beside the page, so the garden is as wide as what is left.
        const room = await page.evaluate(() => document.documentElement.clientWidth);
        await expect(page.locator(".hero")).toHaveAttribute("data-taste-scene", new RegExp(`^${String(room)}-`));
        await settled(page);
        for (const [word, contrast] of Object.entries(await wordContrast(page, ".hero-title, .hero-lead")))
          expect(contrast, `${word} at ${String(width)}`).toBeGreaterThanOrEqual(4.5);
      }
    });
}

test("a screen reader hears the same page, and every click reaches what is under the pictures", async ({ page }) => {
  await wear(page);
  const heard = await page.locator("body").ariaSnapshot();
  const axe = await new AxeBuilder({ page }).include("main").disableRules(["heading-order"]).analyze();
  expect(axe.violations).toEqual([]);
  for (const selector of ["#stay .btn-primary", ".navbar-brand", "#warm", "#stay .toggle"])
    await page.locator(selector).click({ trial: true });
  const under = await page.locator("#stay").evaluate((el) => {
    const box = el.getBoundingClientRect();
    scrollTo(0, box.y + scrollY - 200);
    const now = el.getBoundingClientRect();
    return document.elementsFromPoint(now.right - 60, now.top - 20).includes(el);
  });
  expect(under, "the fish on the card isn't part of what a pointer finds").toBe(false);
  await root(page, "data-taste", "off");
  await expect(page.locator("[data-taste-edge]")).toHaveCount(0);
  expect(await page.locator("body").ariaSnapshot()).toBe(heard);
});

test("each part can be turned off alone, before or after the import", async ({ page }) => {
  await wear(page);
  const nowruz = await primary(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme-over", "nowruz");
  await page.evaluate(async () => {
    (await import("@abgin/core/config")).configure({ tasteTemplate: "off" });
  });
  await expect(page.locator("html")).not.toHaveAttribute("data-theme-over");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const own = await primary(page);
  expect(own).not.toBe(nowruz);
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");

  await page.evaluate(async () => {
    (await import("@abgin/core/config")).configure({ tasteTemplate: null, taste: "off" });
  });
  await expect(
    page.locator("[data-taste-edge], [data-taste-sitter], [data-taste-lead], [data-taste-scene]"),
  ).toHaveCount(0);
  expect(await primary(page)).toBe(own);
  expect(await layer(page, ".navbar", "::after")).toBe("none");

  await open(page, SHEETS, PAGE);
  await page.evaluate(async () => {
    document.documentElement.dataset["taste"] = "off";
    await import("@abgin/taste/nowruz");
    await new Promise((done) => setTimeout(done, 100));
  });
  await expect(page.locator("[data-taste-edge], [data-theme-over], canvas")).toHaveCount(0);
});

for (const style of STYLES)
  test(`the template lies over any theme in ${style}, and gives it back`, async ({ page }) => {
    await wear(page, { style });
    const light = await primary(page);
    await root(page, "data-theme", "caspian");
    expect(await primary(page)).toBe(light);
    await root(page, "data-theme", "caspian-dark");
    const dark = await primary(page);
    expect(dark).not.toBe(light);
    await root(page, "data-theme", "dark");
    expect(await primary(page)).toBe(dark);
    await root(page, "data-theme", "auto");
    await page.emulateMedia({ colorScheme: "dark" });
    expect(await primary(page)).toBe(dark);
    await page.emulateMedia({ colorScheme: "light" });
    expect(await primary(page)).toBe(light);
    // A part with a theme of its own keeps it, and a dark part gets the dark side of the template.
    const part = (theme: string): Promise<string> =>
      page.locator("#week").evaluate((el, name) => {
        el.dataset["theme"] = name;
        return getComputedStyle(el).getPropertyValue("--ab-color-primary");
      }, theme);
    expect(await part("dark")).toBe(dark);
    const caspian = await part("caspian");
    expect([light, dark]).not.toContain(caspian);
    await root(page, "data-theme", "caspian");
    await root(page, "data-taste-template", "off");
    await expect.poll(() => primary(page)).toBe(caspian);
  });

test("the blossom falls once, for five seconds, and only on the first page of a visit", async ({ page }) => {
  await page.clock.install();
  await wear(page, { effect: true });
  await page.clock.runFor(200);
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toHaveAttribute("aria-hidden", "true");
  await page.clock.runFor(4000);
  await expect(canvas).toHaveCount(1);
  await page.clock.runFor(1200);
  await expect(canvas).toHaveCount(0);
  await expect(page.locator("[data-taste-air]")).toHaveCount(0);

  const play = (): Promise<void> =>
    page.evaluate(async () => {
      (await import("@abgin/taste/nowruz")).default.play();
    });
  await play();
  await expect(canvas).toHaveCount(1);
  await root(page, "data-taste-effect", "off");
  await expect(canvas).toHaveCount(0);
  await play();
  await expect(canvas).toHaveCount(0);

  // From one page of the site to the next.
  await page.evaluate(() => {
    const next = Object.assign(document.createElement("a"), { href: `${location.pathname}?next`, textContent: "Next" });
    document.body.replaceChildren(next);
  });
  await page.getByText("Next").click();
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  await page.evaluate(async () => {
    document.body.innerHTML = '<article class="card" style="inline-size: 20rem; block-size: 10rem"></article>';
    await import("@abgin/taste/nowruz");
  });
  await page.clock.runFor(300);
  await expect(page.locator(".card")).toHaveAttribute("data-taste-edge");
  await expect(canvas).toHaveCount(0);
});

test("less motion keeps the pictures and stops the movement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await wear(page, { effect: true });
  await expect(page.locator("canvas")).toHaveCount(0);
  const moving = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((one) => (one as CSSAnimation).animationName.startsWith("ab-taste"))
      .map((one) => Number(one.effect?.getComputedTiming().endTime)),
  );
  for (const time of moving) expect(time).toBeLessThan(20);
});

test("print shows no picture", async ({ page }) => {
  await wear(page);
  await page.emulateMedia({ media: "print" });
  for (const [part, which] of [
    [".navbar", "::after"],
    ["#stay", "::before"],
    ["#stay", "::after"],
    [".hero", "::before"],
  ] as const)
    expect(await layer(page, part, which), `${part}${which}`).toBe("none");
});

test("high contrast shows no picture", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "WebKit has no forced colors.");
  await page.emulateMedia({ forcedColors: "active" });
  await wear(page);
  expect(await layer(page, ".navbar", "::after")).toBe("none");
  expect(await layer(page, "#stay", "::after")).toBe("none");
});

test("follows the page: a card that comes, one that grows, and a taste that goes", async ({ page }) => {
  await wear(page);
  await page
    .locator(".grid")
    .first()
    .evaluate((grid) => {
      grid.insertAdjacentHTML(
        "beforeend",
        '<article class="card" id="late"><div class="card-body"><p>New</p></div></article>',
      );
    });
  const late = page.locator("#late");
  await expect(late).toHaveAttribute("data-taste-edge");
  await late.evaluate((el) => {
    el.style.inlineSize = "200px";
  });
  await expect(late).toHaveAttribute("data-taste-edge", /^200-/);
  await page.evaluate(async () => {
    (await import("@abgin/taste/nowruz")).default.remove();
  });
  await expect(page.locator("[data-taste-edge], [data-taste-scene], [data-theme-over]")).toHaveCount(0);
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
});

test("a page with the stylesheet in its own CSS wears it before the script, and only once", async ({ page }) => {
  await open(page, [...SHEETS, TASTE], PAGE);
  await root(page, "data-theme-over", "nowruz");
  const before = await primary(page);
  expect(await layer(page, ".navbar", "::after")).not.toBe("none");
  await page.evaluate(async () => {
    await import("@abgin/taste/nowruz");
  });
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");
  expect(await primary(page)).toBe(before);
  // The script adds its drawings, not the stylesheet again.
  const again = (): boolean =>
    document.adoptedStyleSheets.some((sheet) =>
      [...sheet.cssRules].some((rule) => rule.cssText.includes("--ab-taste:")),
    );
  expect(await page.evaluate(again)).toBe(false);
});
