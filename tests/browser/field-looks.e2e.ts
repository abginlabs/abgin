// The looks of a field (docs/components/field.md#looks): one class on a control, a group, a .field or a whole form; a look
// inside another starts clean; the label that moves into the gap of field-outline; the light from the point where the
// field was touched; the nudge of a wrong field, which reduced motion keeps still; the controls that keep their own look.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { TokenData } from "../../packages/css/src/theme.ts";
import { themeFileCss, type ThemeFile } from "../../packages/css/src/theme-file.ts";
import { CSS, open, pointerAway } from "./helpers.ts";

const SHEETS = [
  CSS.all,
  "/packages/css/dist/components/input-group.css",
  "/packages/styles/dist/glass/input-group.css",
];
const STYLES = ["neumorphism", "clay", "jelly", "skeuo"];
const LOOKS = ["box", "filled", "outline", "underline", "ghost", "solo", "solo-filled", "solo-inverted"];
/** What a look changes: the fill, the edge, the depth and the corners. */
const DRAWN = [
  "background-color",
  "background-image",
  "border-top-color",
  "border-bottom-color",
  "border-bottom-width",
  "box-shadow",
  "border-top-left-radius",
] as const;
const STILL = "<style>*, ::before, ::after { transition: none !important; animation: none !important }</style>";

const drawn = (page: Page, selector: string): Promise<string[]> =>
  page
    .locator(selector)
    .evaluateAll(
      (all, names) => all.map((el) => names.map((name) => getComputedStyle(el).getPropertyValue(name)).join(" | ")),
      [...DRAWN],
    );

const designs = async (page: Page, design: string, theme = "light"): Promise<void> => {
  if (STYLES.includes(design)) await page.addStyleTag({ url: `/packages/styles/dist/${design}.css` });
  await page.locator("html").evaluate(
    (el, [d, t]) => {
      el.setAttribute("data-style", d!);
      el.setAttribute("data-theme", t!);
    },
    [design, theme],
  );
  await pointerAway(page);
};

for (const design of ["standard", "glass", ...STYLES])
  test(`a look on a control, a group, a .field or a form draws every field in it the same, in ${design}`, async ({
    page,
  }) => {
    const places = (look: string): string => `
      <input class="input field-${look}" data-look="${look}" aria-label="On the control">
      <div class="field-${look}"><input class="input" data-look="${look}" aria-label="In a group"></div>
      <div class="field field-${look}"><label class="field-label" for="f-${look}">In a field</label>
        <input class="input" id="f-${look}" data-look="${look}"></div>
      <form class="field-${look}"><div class="field"><label class="field-label" for="g-${look}">In a form</label>
        <input class="input" id="g-${look}" data-look="${look}"></div></form>`;
    await open(
      page,
      SHEETS,
      `<main>${LOOKS.map(places).join("")}<input class="input" id="plain" aria-label="Plain">
      <form class="field-underline"><div class="field-box"><input class="input" id="nested" aria-label="Nested"></div></form>
      </main>${STILL}`,
    );
    await designs(page, design);
    const [plain] = await drawn(page, "#plain");
    const seen = new Map<string, string>();
    for (const look of LOOKS) {
      const each = await drawn(page, `[data-look="${look}"]`);
      // On a failure the message lists what each place drew, property by property, to show which one differs.
      expect(new Set(each).size, `${look}: the same in every place\n${[...new Set(each)].join("\n")}`).toBe(1);
      seen.set(look, each[0]!);
    }
    // The look without a class is the box; a look inside another starts clean.
    expect(seen.get("box")).toBe(plain);
    expect((await drawn(page, "#nested"))[0]).toBe(plain);
    // Every look is a look of its own, in every style.
    for (const look of LOOKS.slice(1)) expect(seen.get(look), look).not.toBe(plain);
  });

test("a look changes the fields only: checkbox, radio, switch and range keep theirs", async ({ page }) => {
  const controls = (id: string): string => `
    <input class="checkbox" type="checkbox" checked aria-label="Check" data-c="${id}">
    <input class="radio" type="radio" checked aria-label="Radio" data-c="${id}">
    <input class="toggle" type="checkbox" role="switch" checked aria-label="Switch" data-c="${id}">
    <input class="range" type="range" aria-label="Range" data-c="${id}">`;
  await open(
    page,
    SHEETS,
    `<form>${controls("plain")}</form>${LOOKS.map((look) => `<form class="field-${look}">${controls(look)}</form>`).join("")}${STILL}`,
  );
  const look = (id: string): Promise<string[]> =>
    page.locator(`[data-c="${id}"]`).evaluateAll((all) =>
      all.map((el) => {
        const s = getComputedStyle(el);
        const before = getComputedStyle(el, "::before");
        return [
          s.backgroundColor,
          s.borderTopColor,
          s.boxShadow,
          s.borderRadius,
          s.blockSize,
          before.backgroundColor,
        ].join();
      }),
    );
  const plain = await look("plain");
  for (const name of LOOKS) expect(await look(name), name).toEqual(plain);
});

for (const dir of ["ltr", "rtl"])
  test(`in field-outline the label moves into a gap in the edge, as wide as the label, ${dir}`, async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<form class="field-outline" dir="${dir}"><div class="input input-group" id="box">
        <label class="input-float"><span id="label">Work email</span><input id="mail" placeholder=" "></label></div></form>
       <div class="input input-group" id="over"><label class="input-float"><span id="up">Name</span><input id="name" placeholder=" "></label></div>${STILL}`,
    );
    await page.evaluate(async () => {
      const { inputGroup } = await import("@abgin/ui/input-group");
      for (const el of document.querySelectorAll<HTMLElement>(".input-group")) inputGroup.mount(el);
    });
    const box = page.locator("#box");
    // The script measures the label: 0.8 of it, the size it has up there.
    await expect
      .poll(() => box.evaluate((el) => el.style.getPropertyValue("--ab-input-label-size")))
      .toMatch(/^\d+(\.\d+)?px$/);
    const measured = await page.evaluate(() => {
      const label = document.getElementById("label")!;
      const box = document.getElementById("box")!;
      return [parseFloat(box.style.getPropertyValue("--ab-input-label-size")), label.offsetWidth * 0.8];
    });
    expect(measured[0]).toBeCloseTo(measured[1]!, 0);
    const gap = (): Promise<string> => box.evaluate((el) => getComputedStyle(el, "::before").clipPath);
    const shut = await gap();
    await page.locator("#mail").focus();
    const open_ = await gap();
    expect(open_).not.toBe(shut);
    // The label sits across the edge, over the gap; elsewhere it moves over the text, inside the box.
    const where = await page.evaluate(() => {
      const [label, box, up, over] = ["label", "box", "up", "over"].map((id) =>
        document.getElementById(id)!.getBoundingClientRect(),
      );
      return {
        across: label!.top < box!.top && label!.bottom > box!.top,
        inside: up!.top >= over!.top,
      };
    });
    expect(where).toEqual({ across: true, inside: true });
    // It stays up while there is text, and the gap with it.
    await page.locator("#mail").fill("mina@example.com");
    await page.locator("#mail").blur();
    expect(await gap()).toBe(open_);
  });

test("the light spreads from the point where the field was touched, and from the middle with the keyboard", async ({
  page,
}) => {
  await open(
    page,
    SHEETS,
    `<div class="field"><label class="field-label" for="a">Name</label><input class="input" id="a" style="inline-size: 300px"></div>
     <div class="field"><label class="field-label" for="b">City</label><input class="input" id="b" style="inline-size: 300px"></div>`,
  );
  await page.evaluate(async () => {
    const { field } = await import("@abgin/ui/field");
    for (const el of document.querySelectorAll<HTMLElement>(".field")) field.mount(el);
  });
  const a = page.locator("#a");
  const box = (await a.boundingBox())!;
  await page.mouse.click(box.x + 60, box.y + box.height / 2);
  await expect(a).toBeFocused();
  expect(await a.evaluate((el) => el.style.getPropertyValue("--ab-field-x"))).toBe("60px");
  await page.keyboard.press("Tab");
  await expect(page.locator("#b")).toBeFocused();
  expect(await page.locator("#b").evaluate((el) => el.style.getPropertyValue("--ab-field-x"))).toBe("");
});

for (const motion of ["no-preference", "reduce"] as const)
  test(`a field left with a wrong text gives one nudge, and keeps still with reduced motion (${motion})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await open(
      page,
      SHEETS,
      `<input class="input" id="mail" type="email" aria-label="Email"><button type="button">Next</button>`,
    );
    await page.locator("#mail").fill("mina@");
    await page.locator("button").focus();
    const nudge = await page.locator("#mail").evaluate((el) =>
      el
        .getAnimations()
        .filter((a) => a instanceof CSSAnimation && a.animationName === "ab-field-nudge")
        .map((a) => Number(a.effect?.getComputedTiming().duration ?? 0)),
    );
    if (motion === "reduce") expect(nudge.every((ms) => ms === 0)).toBe(true);
    else expect(nudge.length === 1 && nudge[0]! > 0).toBe(true);
  });

test("a label inside moves up for a value the browser fills in", async ({ page }) => {
  await open(page, SHEETS, "");
  // No browser lets a page fill in for it, so the rule is read: a filled-in field counts as one with text.
  const found = await page.evaluate(() => {
    const rules: string[] = [];
    const walk = (list: CSSRuleList): void => {
      for (const rule of list)
        if (rule instanceof CSSStyleRule) rules.push(rule.selectorText);
        else if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules);
    };
    for (const sheet of document.styleSheets) walk(sheet.cssRules);
    return {
      supported: window.CSS.supports("selector(:autofill)"),
      rule: rules.some((s) => s.includes("input-float") && s.includes(":placeholder-shown") && s.includes(":autofill")),
    };
  });
  expect(found).toEqual({ supported: true, rule: true });
});

for (const design of ["standard", "glass", ...STYLES])
  for (const theme of ["light", "dark"])
    test(`every look passes axe in ${design}, ${theme}`, async ({ page }) => {
      await open(
        page,
        SHEETS,
        `<main>${LOOKS.map(
          (look) => `<div class="field field-${look}"><div class="input input-group">
            <label class="input-float"><span>Email, ${look}</span><input value="mina@example.com"></label></div>
            <p class="field-hint">We write once a month.</p></div>`,
        ).join("")}</main>${STILL}`,
      );
      await designs(page, design, theme);
      const results = await new AxeBuilder({ page }).include("main").analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" ")}`)).toEqual([]);
    });

for (const name of ["gallery", "gestalt"])
  test(`the ${name} page shows each field once, in the look of its Field look dial`, async ({ page }) => {
    // The page draws thirteen thousand elements anew for each of the looks, which takes half a minute without a GPU.
    test.setTimeout(90_000);
    await page.goto(`/apps/playground/dist/${name}.html?field=outline${name === "gallery" ? "&only=input" : ""}`);
    const dial = page.locator("#dial-field");
    await expect(dial).toHaveValue("outline");
    const classes = (): Promise<string[]> =>
      page.evaluate(() =>
        [...document.querySelectorAll('[class*="field-"]')].flatMap((el) =>
          [...el.classList].filter((c) => /^field-(?:box|filled|outline|underline|ghost|solo)/.test(c)),
        ),
      );
    // One look for the whole page: on the root and on the theme columns, on no field of its own.
    expect(new Set(await classes())).toEqual(new Set(["field-outline"]));
    for (const look of LOOKS) {
      await dial.selectOption(look);
      await expect(page).toHaveURL(look === "box" ? /^(?!.*field=)/ : new RegExp(`field=${look}(?:&|$)`));
      expect(new Set(await classes())).toEqual(new Set(look === "box" ? [] : [`field-${look}`]));
    }
  });

// A theme file can pick the look (THEMES.md, "field"): from its CSS alone every field in the theme takes the look a
// field-* class on the form would give, in every style and mode, with the style's own material. A look set on a form
// inside still wins, a style can wear a look of its own, and a theme that leaves it out changes nothing.
const TOKENS = JSON.parse(
  readFileSync(new URL("../../packages/css/dist/tokens.json", import.meta.url), "utf8"),
) as TokenData;
const CONTROLS = `
  <div class="field"><label class="field-label" for="c-name">Name</label><input class="input" id="c-name" value="Mina" /></div>
  <div class="field"><label class="field-label" for="c-city">City</label><select class="select" id="c-city"><option>Shiraz</option></select></div>
  <div class="field"><label class="field-label" for="c-note">Note</label><textarea class="textarea" id="c-note"></textarea></div>
  <div class="input input-group"><input aria-label="Find" /><button type="button" class="btn">Go</button></div>
  <div class="search"><input class="search-input" type="search" aria-label="Search" /></div>
  <div class="stepper"><button type="button" class="stepper-button" aria-label="Less">−</button><input class="stepper-input" type="number" value="2" aria-label="Count" /><button type="button" class="stepper-button" aria-label="More">+</button></div>
  <div class="field"><label class="field-label" for="c-bad">Email</label><input class="input" id="c-bad" aria-invalid="true" value="mina@" /></div>`;
const PARTS = "#c-name, #c-city, #c-note, .input-group, .search, .stepper, #c-bad";
const themed = (field?: string, styles?: Record<string, { field: string }>): string =>
  themeFileCss(
    {
      name: "t",
      light: { primary: "oklch(55% 0.2 262)" },
      ...(field ? { field } : {}),
      ...(styles ? { styles } : {}),
    } as ThemeFile,
    TOKENS,
  );

for (const design of ["standard", "glass", ...STYLES])
  test(`a theme's field look draws every field as the class does, in ${design}, light and dark`, async ({ page }) => {
    await open(page, SHEETS, `<main>${CONTROLS}</main>${STILL}`);
    await designs(page, design, "t");
    const theme = await page.addStyleTag({ content: themed() });
    const look = async (): Promise<string[]> => drawn(page, PARTS);
    for (const mode of ["t-light", "t-dark"]) {
      await page.locator("html").evaluate((el, t) => {
        el.setAttribute("data-theme", t);
      }, mode);
      await page.locator("main").evaluate((el) => {
        el.setAttribute("class", "field-box");
      });
      const box = await look();
      await page.locator("main").evaluate((el) => {
        el.removeAttribute("class");
      });
      for (const field of LOOKS) {
        // The class on the form, with a theme that leaves the look out.
        await theme.evaluate((el, css) => (el.textContent = css), themed());
        await page.locator("main").evaluate((el, f) => {
          el.setAttribute("class", `field-${f}`);
        }, field);
        const byClass = await look();
        // The theme alone.
        await page.locator("main").evaluate((el) => {
          el.removeAttribute("class");
        });
        await theme.evaluate((el, css) => (el.textContent = css), themed(field));
        expect(await look(), `${design} ${mode} ${field}`).toEqual(byClass);
        // A look on the form still wins over the theme's.
        await page.locator("main").evaluate((el) => {
          el.setAttribute("class", "field-box");
        });
        expect(await look(), `${design} ${mode} ${field}: a form's look wins`).toEqual(box);
        await page.locator("main").evaluate((el) => {
          el.removeAttribute("class");
        });
      }
      // A style can wear a look of its own; the others keep the theme's.
      await theme.evaluate(
        (el, [css]) => (el.textContent = css!),
        [themed("underline", { [design]: { field: "filled" } })],
      );
      await page.locator("main").evaluate((el) => {
        el.setAttribute("class", "field-filled");
      });
      const filled = await look();
      await page.locator("main").evaluate((el) => {
        el.removeAttribute("class");
      });
      expect(await look(), `${design} ${mode}: its own look`).toEqual(filled);
    }
  });

test("a theme with no field look writes nothing about fields", () => {
  expect(themed()).not.toContain("--ab-field-");
  expect(themed("box")).toBe(themed());
});

// The text typed in a field: the page's own font (--ab-field-font) first, then the theme's text font, then the style's,
// then Segoe UI with its capitals in the middle of the line where Windows has it, from the system and never downloaded.
// A Mac's own font comes before that face.
test("a field types in Segoe UI with its capitals in the middle, from the system, and a font of its own wins", async ({
  page,
}) => {
  const fonts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "font") fonts.push(request.url());
  });
  await open(
    page,
    SHEETS,
    `<div class="input input-group"><input id="a" value="Hello"></div> <input class="input" id="b" value="Hello">
     <select class="select" id="c"><option>Hello</option></select> <textarea class="textarea" id="d">Hello</textarea>
     <div data-style="clay"><input class="input" id="e" value="Hello"></div>
     <div style="--ab-field-font: Georgia, serif"><input class="input" id="f" value="Hello"></div>
     <div style="--ab-theme-font-text: Georgia, serif"><input class="input" id="g" value="Hello"></div>
     <div data-style="clay" style="--ab-theme-font-text: Georgia, serif"><input class="input" id="h" value="Hello"></div>
     <div style="--ab-theme-font-text: Georgia, serif; --ab-field-font: Arial"><input class="input" id="i" value="Hello"></div>`,
  );
  await page.addStyleTag({ url: "/packages/styles/dist/clay.css" });
  const family = (id: string) => page.locator(`#${id}`).evaluate((el) => getComputedStyle(el).fontFamily);
  for (const id of ["a", "b", "c", "d"])
    expect(await family(id), id).toMatch(/^-apple-system, "?Abgin Field"?, system-ui/);
  expect(await family("e")).toMatch(/^"?Abgin Nunito"?, Nunito/);
  for (const id of ["f", "g", "h"]) expect(await family(id), id).toBe("Georgia, serif");
  expect(await family("i")).toBe("Arial");

  // Where Segoe UI is installed the face is there, and its capitals have as much room above as the baseline has below.
  const face = await page.evaluate(async () => {
    await document.fonts.ready;
    const status = [...document.fonts]
      .filter((f) => f.family.replaceAll('"', "") === "Abgin Field")
      .map((f) => f.status);
    const context = document.createElement("canvas").getContext("2d")!;
    context.font = '400 16px "Abgin Field"';
    const m = context.measureText("H");
    return { status, above: m.fontBoundingBoxAscent - m.actualBoundingBoxAscent, below: m.fontBoundingBoxDescent };
  });
  if (process.platform === "win32") {
    expect(face.status).toContain("loaded");
    expect(Math.abs(face.above - face.below)).toBeLessThanOrEqual(0.5);
  }
  expect(fonts).toEqual([]);
});
