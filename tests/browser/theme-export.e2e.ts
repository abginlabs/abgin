// The two files the theme builder gives (apps/playground/src/theme-export.ts): Simple, only what you changed, and
// Advanced, every option written out. Both make the same theme: every component looks the same with either, in all six
// styles, light and dark. And each opens again as the theme it was.

import { expect, test, type Page } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import type { TokenData } from "../../packages/css/src/theme.ts";
import { checkThemeFile, themeFileCss, type ThemeFile } from "../../packages/css/src/theme-file.ts";
import { advancedFile, simpleFile } from "../../apps/playground/src/theme-export.ts";
import { CSS, open } from "./helpers.ts";

const DIST = new URL("../../packages/css/dist/", import.meta.url);
const TOKENS = JSON.parse(readFileSync(new URL("tokens.json", DIST), "utf8")) as TokenData;
const THEMES: Record<string, ThemeFile> = Object.fromEntries(
  readdirSync(new URL("themes/", DIST))
    .filter((file) => file.endsWith(".theme.json"))
    .map((file) => {
      const theme = JSON.parse(readFileSync(new URL(`themes/${file}`, DIST), "utf8")) as ThemeFile;
      return [theme.name, theme];
    }),
);
const STYLES = ["standard", "glass", "neumorphism", "clay", "jelly", "skeuo"];
/** Themes as the builder makes them: from nothing, from a template with changes, one mode only, a style of its own. */
const DRAFTS: Record<string, ThemeFile> = {
  plain: { name: "t", light: { primary: "oklch(55% 0.2 262)" } },
  dressed: {
    name: "t",
    light: { primary: "oklch(55% 0.2 30)", "base-100": "oklch(98% 0.01 80)", separator: "primary 13%" },
    dark: { primary: "oklch(70% 0.15 30)" },
    radius: { box: "1.5rem", control: "0.5rem" },
    noise: 0.5,
    font: { title: "serif" },
    field: "underline",
    motion: { speed: 1.4 },
  },
  template: { name: "t", extends: "zarin", radius: { box: "1rem" }, light: { accent: "oklch(70% 0.15 150)" } },
  "light only": { name: "t", light: { primary: "oklch(60% 0.18 300)" }, dark: false, depth: 1.4 },
  "a style of its own": {
    name: "t",
    extends: "sadaf",
    styles: { clay: { light: { primary: "oklch(50% 0.2 280)" }, radius: { box: "2rem" } } },
  },
};
const PAGE = `<main class="t-page">
  <div class="card"><div class="card-body"><h2 class="card-title">Lakeside cabin</h2><p>Two nights by the water.</p>
    <div class="card-actions"><button class="btn btn-primary">Book</button><button class="btn btn-soft btn-secondary">Share</button>
    <button class="btn btn-outline btn-accent">Save</button><button class="btn btn-ghost">Later</button></div></div></div>
  <p class="alert alert-soft alert-info">Check-in opens at 3 pm.</p><p class="alert alert-error">The boat is booked.</p>
  <span class="badge badge-primary">New</span><span class="badge badge-soft badge-success">Paid</span>
  <span class="badge badge-outline">Quiet</span><a class="link" href="#x">Map</a><kbd class="kbd">S</kbd><code>code</code>
  <div class="field"><label class="field-label" for="t-name">Name</label><input class="input" id="t-name" value="Mina"></div>
  <div class="field"><label class="field-label" for="t-room">Room</label><select class="select" id="t-room"><option>Lake</option></select></div>
  <input class="input" aria-invalid="true" aria-label="Phone" value="555"><p class="field-help">Muted help</p>
  <input class="toggle" type="checkbox" checked aria-label="On"><input class="checkbox" type="checkbox" checked aria-label="Yes">
  <progress class="progress progress-primary" value="60" max="100"></progress><hr class="divider">
  <div class="tabs"><div class="tabs-list" role="tablist"><button class="tab" role="tab" aria-selected="true">One</button><button class="tab" role="tab" aria-selected="false">Two</button></div></div>
  <div class="glass-card card" data-material="regular"><div class="card-body"><h3>Glass</h3></div></div>
</main><style>*, ::before, ::after { transition: none !important; animation: none !important }
  /* Firefox runs in a window on GitHub, and the pointer of that screen rests on the select. */
  .t-page { pointer-events: none }</style>`;
const PROPERTIES = [
  "color",
  "background-color",
  "background-image",
  "border-top-color",
  "border-bottom-color",
  "border-top-width",
  "border-top-left-radius",
  "box-shadow",
  "font-family",
  "font-size",
  "font-weight",
  "padding-top",
  "padding-left",
  "height",
  "gap",
  "backdrop-filter",
  "outline-color",
  "text-shadow",
  "transition-duration",
];

/** Every property that draws something, of every element on the page and of the page itself. */
const drawn = (page: Page): Promise<string[]> =>
  page.evaluate((names) => {
    const all = [document.documentElement, document.body, ...document.querySelectorAll("main, main *")];
    return all.map((el) => {
      const style = getComputedStyle(el);
      const after = getComputedStyle(document.documentElement, "::after");
      return `${el.tagName}.${el.className}: ${names.map((n) => style.getPropertyValue(n)).join(" | ")} ${el === document.documentElement ? after.getPropertyValue("opacity") : ""}`;
    });
  }, PROPERTIES);

const show = async (page: Page, css: string, style: string, mode: string): Promise<string[]> => {
  await page.locator("style#t-theme").evaluate((el, text) => (el.textContent = text), css);
  await page.locator("html").evaluate(
    (el, [s, m]) => {
      el.setAttribute("data-style", s!);
      el.setAttribute("data-theme", m!);
    },
    [style, mode],
  );
  return drawn(page);
};

for (const [name, draft] of Object.entries(DRAFTS))
  test(`Simple and Advanced make the same theme: ${name}, in every style, light and dark`, async ({ page }) => {
    const simple = simpleFile(draft, THEMES);
    const advanced = advancedFile(draft, TOKENS, THEMES);
    for (const file of [simple, advanced]) expect(checkThemeFile(file).problems, name).toEqual([]);
    // Simple says less, and keeps the template it starts from.
    expect(JSON.stringify(simple).length).toBeLessThan(JSON.stringify(advanced).length);
    expect(simple.extends).toBe(draft.extends);
    expect(advanced.extends).toBeUndefined();
    const css = {
      simple: themeFileCss(simple, TOKENS, { themes: THEMES }),
      advanced: themeFileCss(advanced, TOKENS, { themes: THEMES }),
    };
    // The same CSS, word for word: the builder shows no choice on its CSS tab.
    expect(css.advanced).toBe(css.simple);
    await open(
      page,
      [CSS.all, ...STYLES.slice(2).map((style) => `/packages/styles/dist/${style}.css`)],
      `${PAGE}<style id="t-theme"></style>`,
    );
    await page.evaluate(() => {
      document.head.append(document.getElementById("t-theme")!);
    });
    const modes = (["light", "dark"] as const).filter((mode) => draft[mode] !== false);
    for (const style of STYLES)
      for (const mode of modes) {
        const as = modes.length === 2 ? `t-${mode}` : "t";
        const one = await show(page, css.simple, style, as);
        const other = await show(page, css.advanced, style, as);
        expect(other, `${name}, ${style}, ${mode}`).toEqual(one);
        // And the theme shows: without it the page looks otherwise.
        if (style === "standard") expect(await show(page, "", style, as)).not.toEqual(one);
      }
  });

test("a file opens again as the theme it was: Simple keeps colors worked out, Advanced has them set", () => {
  for (const draft of Object.values(DRAFTS)) {
    const simple = simpleFile(draft, THEMES);
    const advanced = advancedFile(draft, TOKENS, THEMES);
    // Opened again and given again, each file is itself.
    expect(simpleFile(JSON.parse(JSON.stringify(simple)) as ThemeFile, THEMES)).toEqual(simple);
    expect(advancedFile(JSON.parse(JSON.stringify(advanced)) as ThemeFile, TOKENS, THEMES)).toEqual(advanced);
    // Simple writes only the colors you gave; Advanced every one, with its text and its ink.
    const given = draft.light ? Object.keys(draft.light) : [];
    if (simple.light) expect(Object.keys(simple.light).every((key) => given.includes(key))).toBe(true);
    if (advanced.light) {
      expect(advanced.light["primary-content"]).toMatch(/^oklch\(/);
      expect(typeof advanced.light.ink?.primary).toBe("number");
    }
  }
  // Every default goes from Simple; Advanced writes each, with "style" where the style keeps its own.
  const plain = simpleFile({ ...DRAFTS["plain"]!, radius: { box: "1rem" }, depth: 1, field: "box" }, THEMES);
  expect(plain).toEqual(DRAFTS["plain"]);
  const full = advancedFile(DRAFTS["plain"]!, TOKENS, THEMES);
  expect(full.font).toEqual({ text: "style", title: "style", code: "style" });
  expect(full.field).toBe("box");
  expect(full.radius).toEqual({ small: "0.25rem", control: "0.5rem", box: "1rem" });
});
