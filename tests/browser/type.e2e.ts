// The text classes (@abgin/css/type.css) and the type of each style (DESIGN_TOKENS.md, "Text classes" and "The type of
// each style"). A class draws its tokens; nothing is under the 11 px floor; type-headings gives h1 to h6 their styles,
// with prose in either order; each style draws the type the owner chose, and a region of another style inside it draws
// its own; a theme's font wins over a style's; the lighter titles still read; Arabic-script text keeps its letters
// joined; Skeuo's small capitals follow the language.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { TokenData } from "../../packages/css/src/theme.ts";
import { themeFileCss, type ThemeFile } from "../../packages/css/src/theme-file.ts";
import { CSS, open } from "./helpers.ts";

const TYPE = "/packages/css/dist/type.css";
const EMPTY_STATE = "/packages/css/dist/components/empty-state.css";
const PROSE = "/packages/css/dist/prose.css";
const PACKS = ["neumorphism", "clay", "jelly", "skeuo"];
const STYLES = ["standard", "glass", ...PACKS];
const NAMED = [
  "large-title",
  "title-1",
  "title-2",
  "title-3",
  "headline",
  "body",
  "callout",
  "subheadline",
  "footnote",
  "caption-1",
  "caption-2",
] as const;
const TOKENS = JSON.parse(
  readFileSync(new URL("../../packages/css/dist/tokens.json", import.meta.url), "utf8"),
) as TokenData;

/** The type the owner chose for each style on the typography page: Title 1 and Body as each draws them. */
const CHOSEN: Record<string, { weight: number; tracking: number; leading: number; body: number; bodyLeading: number }> =
  {
    standard: { weight: 700, tracking: -0.018, leading: 1.21, body: 400, bodyLeading: 1.29 },
    glass: { weight: 700, tracking: -0.012, leading: 1.21, body: 500, bodyLeading: 1.29 },
    neumorphism: { weight: 600, tracking: -0.01, leading: 1.21 * 1.06, body: 400, bodyLeading: 1.29 * 1.08 },
    clay: { weight: 800, tracking: -0.022, leading: 1.21, body: 500, bodyLeading: 1.29 },
    jelly: { weight: 900, tracking: -0.028, leading: 1.21 * 0.95, body: 500, bodyLeading: 1.29 },
    skeuo: { weight: 600, tracking: -0.006, leading: 1.21, body: 400, bodyLeading: 1.29 * 1.04 },
  };

const SAMPLES = `${NAMED.map((n) => `<p class="type-${n}" data-type="${n}">Morning ferry to the old town</p>`).join("")}
  <p class="type-lead" data-type="lead">At ten each evening a white ferry leaves the harbor.</p>
  <p class="type-label" data-type="label">Coming up</p>
  <p class="type-body type-muted" data-type="muted">Times are local to where you go.</p>
  <p class="type-footnote type-muted" data-type="muted-footnote">Synced a minute ago</p>`;

async function style(page: Page, name: string, theme = "light"): Promise<void> {
  if (PACKS.includes(name)) await page.addStyleTag({ url: `/packages/styles/dist/${name}.css` });
  await page.locator("html").evaluate(
    (el, [s, t]) => {
      el.setAttribute("data-style", s!);
      el.setAttribute("data-theme", t!);
    },
    [name, theme],
  );
}

/** What a piece of text draws: its size, weight, line height and letter spacing as shares of its size, and its font. */
const drawn = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const s = getComputedStyle(el);
      const size = parseFloat(s.fontSize);
      return {
        size,
        weight: Number(s.fontWeight),
        leading: parseFloat(s.lineHeight) / size,
        tracking: s.letterSpacing === "normal" ? 0 : parseFloat(s.letterSpacing) / size,
        font: s.fontFamily,
        caps: s.fontVariantCaps,
        color: s.color,
      };
    });

test("each class draws the four tokens of its text style, and nothing is under 11 px in any style", async ({
  page,
}) => {
  await open(page, [CSS.all, TYPE], `<main>${SAMPLES}</main>`);
  const token = (name: string): Promise<string> =>
    page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
  const rem = parseFloat(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize));
  for (const name of NAMED) {
    const got = await drawn(page, `[data-type="${name}"]`);
    expect(got.size, name).toBeCloseTo(parseFloat(await token(`--ab-type-${name}-size`)) * rem, 2);
    expect(got.weight, name).toBe(Number(await token(`--ab-type-${name}-weight`)));
    expect(got.leading, name).toBeCloseTo(Number(await token(`--ab-type-${name}-leading`)), 2);
    expect(got.tracking, name).toBeCloseTo(Number(await token(`--ab-type-${name}-tracking`)), 3);
  }
  const muted = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--ab-color-muted)";
    document.body.append(probe);
    return getComputedStyle(probe).color;
  });
  expect((await drawn(page, '[data-type="muted"]')).color).toBe(muted);
  expect((await drawn(page, '[data-type="label"]')).weight).toBe(600);

  for (const name of STYLES) {
    await style(page, name);
    const sizes = await page
      .locator("main [data-type]")
      .evaluateAll((all) => all.map((el) => [el.getAttribute("data-type"), parseFloat(getComputedStyle(el).fontSize)]));
    expect(
      sizes.filter(([, size]) => (size as number) < 11),
      name,
    ).toEqual([]);
  }
});

test("type-headings gives h1 to h6 their text styles, with prose on the same part in either order", async ({
  page,
}) => {
  const headings = `<h1>One</h1><p>Text</p><h2>Two</h2><p>Text</p><h3>Three</h3><h4>Four</h4><h5>Five</h5><h6>Six</h6>`;
  const as = ["title-1", "title-2", "title-3", "headline", "subheadline", "footnote"];
  for (const sheets of [
    [CSS.all, TYPE, PROSE],
    [CSS.all, PROSE, TYPE],
  ])
    for (const classes of ["type-headings", "prose type-headings", "type-headings prose"]) {
      await open(
        page,
        sheets,
        `<main>${as.map((n) => `<p class="type-${n}" data-type="${n}">x</p>`).join("")}<article class="${classes}">${headings}</article></main>`,
      );
      for (const [i, name] of as.entries()) {
        const heading = await drawn(page, `article h${i + 1}`);
        const style = await drawn(page, `[data-type="${name}"]`);
        const where = `h${i + 1} in ${classes}, ${sheets.join(" then ")}`;
        expect(heading.size, where).toBeCloseTo(style.size, 2);
        expect(heading.leading, where).toBeCloseTo(style.leading, 2);
        expect(heading.weight, where).toBe(i < 4 ? style.weight : 600);
      }
      // A heading sits closer to what it opens than to what came before it.
      const gaps = await page.locator("article h2").evaluate((h) => {
        const s = getComputedStyle(h);
        return [parseFloat(s.marginBlockStart), parseFloat(s.marginBlockEnd)];
      });
      expect(gaps[0]).toBeGreaterThanOrEqual(2 * gaps[1]!);
    }
  // Without the class, a heading keeps the browser's own look.
  await open(page, [CSS.all, TYPE], `<main><h2>Two</h2><p class="type-title-2">x</p></main>`);
  expect((await drawn(page, "h2")).size).not.toBeCloseTo((await drawn(page, ".type-title-2")).size, 1);
});

for (const name of STYLES)
  test(`${name} draws the type that was chosen for it, and a region of another style inside it draws its own`, async ({
    page,
  }) => {
    await open(
      page,
      [CSS.all, EMPTY_STATE, TYPE],
      `<main>${SAMPLES}</main>
       <section data-style="${name === "standard" ? "clay" : "standard"}" id="inner">
         <h2 class="type-title-1">Inside</h2><p class="type-body">Inside</p></section>
       <div class="empty-state"><h2 class="empty-state-title">Nothing yet</h2></div>`,
    );
    await style(page, name);
    if (name === "standard") await page.addStyleTag({ url: "/packages/styles/dist/clay.css" });
    const want = CHOSEN[name]!;
    const title = await drawn(page, 'main [data-type="title-1"]');
    const body = await drawn(page, 'main [data-type="body"]');
    expect(title.weight).toBe(want.weight);
    expect(title.tracking).toBeCloseTo(want.tracking, 3);
    expect(title.leading).toBeCloseTo(want.leading, 2);
    expect(body.weight).toBe(want.body);
    expect(body.leading).toBeCloseTo(want.bodyLeading, 2);
    if (name === "clay" || name === "jelly") expect(title.font).toMatch(/^"?Abgin Nunito/);
    else if (name === "skeuo") expect(title.font).toMatch(/^ui-serif/);
    else expect(title.font).not.toMatch(/Nunito|ui-serif/);
    if (name === "skeuo") {
      const label = await drawn(page, '[data-type="label"]');
      expect(label.caps).toBe("all-small-caps");
      expect(label.tracking).toBeCloseTo(0.06, 3);
    }
    // The empty state's title is Title 2 in the style's weight.
    const empty = await drawn(page, ".empty-state-title");
    const title2 = await drawn(page, 'main [data-type="title-2"]');
    expect(empty.weight).toBe(title2.weight);
    expect(empty.leading).toBeCloseTo(title2.leading, 2);

    // The region inside draws as its own style does.
    const inner = name === "standard" ? CHOSEN["clay"]! : CHOSEN["standard"]!;
    const innerTitle = await drawn(page, "#inner .type-title-1");
    expect(innerTitle.weight).toBe(inner.weight);
    expect(innerTitle.tracking).toBeCloseTo(inner.tracking, 3);
    expect((await drawn(page, "#inner .type-body")).weight).toBe(inner.body);
  });

test("a Glass region inside another style keeps Glass's type", async ({ page }) => {
  await open(
    page,
    [CSS.all, TYPE],
    `<section data-style="glass" id="glass"><h2 class="type-title-1">Glass</h2><p class="type-body">Glass</p></section>`,
  );
  for (const pack of PACKS) {
    await style(page, pack);
    const title = await drawn(page, "#glass .type-title-1");
    expect(title.tracking, pack).toBeCloseTo(CHOSEN["glass"]!.tracking, 3);
    expect((await drawn(page, "#glass .type-body")).weight, pack).toBe(CHOSEN["glass"]!.body);
  }
});

test("a theme's title font, then its text font, wins over a style's title font", async ({ page }) => {
  // The theme is the page's, as an app sets it.
  await open(page, [CSS.all, TYPE], `<main>${SAMPLES}</main>`);
  await style(page, "skeuo", "t-light");
  const theme = await page.addStyleTag({ content: " " });
  const use = (file: Partial<ThemeFile>): Promise<void> =>
    theme.evaluate(
      (el, css) => {
        el.textContent = css;
      },
      themeFileCss({ name: "t", light: { primary: "oklch(55% 0.2 262)" }, ...file }, TOKENS),
    );
  await use({});
  expect((await drawn(page, '[data-type="title-1"]')).font).toMatch(/^ui-serif/);
  await use({ font: { title: "mono" } });
  expect((await drawn(page, '[data-type="title-1"]')).font).toMatch(/^ui-monospace/);
  await use({ font: { text: "rounded" } });
  expect((await drawn(page, '[data-type="title-1"]')).font).toMatch(/^"?Abgin Nunito/);
  expect((await drawn(page, '[data-type="body"]')).font).toMatch(/^"?Abgin Nunito/);
});

for (const mode of ["light", "dark"])
  test(`every class reads, the lighter titles and the muted words too, in each style, ${mode}`, async ({ page }) => {
    await open(page, [CSS.all, TYPE], `<main>${SAMPLES}</main>`);
    for (const name of STYLES) {
      await style(page, name, mode);
      const result = await new AxeBuilder({ page }).include("main").withRules(["color-contrast"]).analyze();
      expect(
        result.violations.flatMap((v) => v.nodes.map((n) => n.target.join(" "))),
        name,
      ).toEqual([]);
    }
  });

test("text in Arabic script keeps its letters joined: no letter spacing, in each style", async ({ page }) => {
  await open(
    page,
    [CSS.all, TYPE],
    `<main dir="rtl" lang="fa">
       <h1 class="type-large-title" id="fa">سفر شبانه با کشتی</h1>
       <p class="type-label" id="label">در راه</p>
       <article class="type-headings"><h2 id="h2">پیش از سوار شدن</h2></article>
       <p class="type-title-1" lang="ar" id="ar">العبّارة الليلية</p>
       <p class="type-title-1" lang="en" id="en">Night ferry</p>
     </main>`,
  );
  for (const name of STYLES) {
    await style(page, name);
    for (const id of ["fa", "label", "h2", "ar"])
      expect((await drawn(page, `#${id}`)).tracking, `${name} #${id}`).toBe(0);
    // A Latin title in the same page keeps its spacing.
    expect((await drawn(page, "#en")).tracking, name).toBeCloseTo(CHOSEN[name]!.tracking, 3);
  }
});

test("Skeuo's small capitals follow the language of the label", async ({ page }) => {
  await open(
    page,
    [CSS.all, TYPE],
    `<main><p class="type-label" lang="tr" id="tr">istanbul</p><p class="type-label" lang="en" id="en">istanbul</p></main>`,
  );
  await style(page, "skeuo");
  for (const id of ["tr", "en"]) expect((await drawn(page, `#${id}`)).caps).toBe("all-small-caps");
  // The browser maps the letters by the language: Turkish i becomes a dotted capital, which is no wider than the
  // English one. Both lines keep their own language, so the browser can.
  expect(await page.locator("#tr").evaluate((el) => (el as HTMLElement).lang)).toBe("tr");
});
