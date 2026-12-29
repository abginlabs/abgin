// The components of Phases 10 and 11 in real browsers, without their behaviors. Standard and glass rendering from one markup,
// independent stylesheets, states, keyboard and form behavior, contrast, targets, direction, preferences, and responsive layout.
// Pictures are compared in components-visual.e2e.ts; the surfaces the engine sees in components-glass.e2e.ts; behaviors of
// navigation and overlays in navigation.e2e.ts and overlays.e2e.ts.

import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { SHEET_STYLE, sheet, SHEETS } from "./component-sheets.ts";
import { chooseNext, CSS, open } from "./helpers.ts";

const NAMES = Object.keys(SHEETS);
const ROLES = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"];
const THEMES = ["light", "dark"] as const;
const SIZES = ["xs", "sm", "md", "lg", "xl"] as const;
interface Published {
  name: string;
  base: string;
  css: string;
  optional?: true;
  modifiers: { color: boolean; size: string[]; variant: string[]; shape: string[]; layout: string[]; own: string[] };
  defaults: { color?: string };
}
const required = (
  JSON.parse(readFileSync(new URL("../../packages/css/dist/components.json", import.meta.url), "utf8")) as {
    components: Published[];
  }
).components.filter((component) => !component.optional);

const DIST = "/packages/css/dist";
const still = `<style>*, *::before, *::after { transition: none !important; animation: none !important }</style>`;
const all = (attributes: string, names: readonly string[] = NAMES): string =>
  SHEET_STYLE() + still + names.map((name) => `<div class="sheet" ${attributes}>${SHEETS[name] ?? ""}</div>`).join("");

const PROPS = [
  "background-color",
  "color",
  "border-top-color",
  "border-bottom-color",
  "border-left-color",
  "border-top-width",
  "border-left-width",
  "border-right-width",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-left-radius",
  "padding-left",
  "padding-right",
  "padding-top",
  "margin-top",
  "width",
  "height",
  "font-size",
  "font-weight",
  "text-decoration-line",
  "box-shadow",
  "backdrop-filter",
  "opacity",
  "display",
  "cursor",
];

/** Computed styles of every element inside `selector`, and of its pseudo-elements; colors as sRGB bytes. */
function styles(page: Page, selector: string): Promise<string[]> {
  return page.evaluate(
    ({ selector, props }) => {
      const cache = new Map<string, string>();
      const color = (value: string): string => {
        let bytes = cache.get(value);
        if (bytes === undefined) {
          const [r, g, b, a] = window.probe.rgba(value);
          // Fully transparent colors are all the same.
          bytes = a === 0 ? "none" : [r, g, b, Math.round(a * 255)].join(" ");
          cache.set(value, bytes);
        }
        return bytes;
      };
      const of = (el: Element, pseudo?: string): string => {
        const style = getComputedStyle(el, pseudo);
        if (pseudo && (style.content === "none" || style.content === "normal")) return "";
        return props
          .map((p) => {
            const value = style.getPropertyValue(p);
            return p.endsWith("color") ? color(value) : value;
          })
          .join(" | ");
      };
      return [...document.querySelectorAll(selector)].map((el) =>
        [`${el.localName}.${el.getAttribute("class") ?? ""}`, of(el), of(el, "::before"), of(el, "::after")].join("\n"),
      );
    },
    { selector, props: PROPS },
  );
}

async function emulate(page: Page, media: Parameters<Page["emulateMedia"]>[0]): Promise<void> {
  await page.emulateMedia(media);
}

test.describe("standard design", () => {
  for (const theme of THEMES)
    test(`every component renders the same with and without the glass CSS (${theme})`, async ({ page }) => {
      await open(page, [CSS.standard], all(`data-theme="${theme}"`));
      const standard = await styles(page, ".sheet *");
      expect(standard.length).toBeGreaterThan(300);
      await open(page, [CSS.all], all(`data-theme="${theme}"`));
      expect(await styles(page, ".sheet *")).toEqual(standard);
      // Glass that is switched off by a preference is the standard design in an outer glass region, too.
      await open(
        page,
        [CSS.all],
        `<div data-style="glass">${all(`data-theme="${theme}" data-style="standard"`)}</div>`,
      );
      expect(await styles(page, ".sheet *")).toEqual(standard);
    });

  test("needs no script, no request beyond its stylesheet, and no canvas", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => requests.push(new URL(r.url()).pathname));
    await open(page, [CSS.standard], all(`data-theme="light"`));
    await page.waitForTimeout(200);
    const unexpected = requests.filter(
      (p) =>
        !/\/(blank\.html|probe\.js|standard\.css|favicon\.ico)$/.test(p) &&
        !p.startsWith("data:") &&
        !p.startsWith("image/"),
    );
    expect(unexpected).toEqual([]);
    expect(await page.locator("canvas").count()).toBe(0);
  });

  test("each required component is complete with tokens, base styles, and its own stylesheet", async ({ page }) => {
    test.setTimeout(90_000);
    for (const c of required) {
      // The component's own elements only: what it holds from other components is theirs, and bars and panels give their size
      // and their type to what is in them.
      const hosts = ["navbar", "toolbar", "dropdown", "popover", "toast"].filter((base) => base !== c.base);
      // A field in a look (field-outline around it) takes the look from field.css: that part is the field's.
      const looks = ["filled", "outline", "underline", "ghost", "solo", "solo-filled", "solo-inverted"].map(
        (look) => `.field-${look} *`,
      );
      const around = `:not(${[...hosts.map((base) => `.${base === "dropdown" ? "dropdown-menu" : base} *`), ...looks].join(", ")})`;
      const own =
        c.base === "join"
          ? `.sheet .join${around}` // its items are other components
          : `.sheet :is(.${c.base}, [class^="${c.base}-"], [class*=" ${c.base}-"])${around}`;
      await open(page, [CSS.standard], all(`data-theme="light"`));
      const full = await styles(page, own);
      expect(full.length, c.name).toBeGreaterThan(0);
      await open(page, [`${DIST}/tokens.css`, `${DIST}/base.css`, `${DIST}/${c.css}`], all(`data-theme="light"`));
      const alone = await styles(page, own);
      // Sizes and the display type depend on the components around; colors, spacing, and type do not.
      const comparable = (list: string[]): string[] =>
        list.map((s) =>
          s
            .split("\n")
            .map((line, i) =>
              i === 0
                ? line
                : line
                    .split(" | ")
                    .filter((_, p) => !["width", "height", "display"].includes(PROPS[p] ?? ""))
                    .join(" | "),
            )
            .join("\n"),
        );
      const joined = /join-item|field-inline/; // a group styles the corners of its items
      const keep = (list: string[]): string[] =>
        comparable(list).filter((s) => c.base === "join" || c.base === "field" || !joined.test(s));
      expect(keep(alone), c.name).toEqual(keep(full));
    }
  });

  test("the prefix renames classes and changes nothing else", async ({ page }) => {
    const prefixed = (html: string): string =>
      html
        .replace(/class="([^"]+)"/g, (_, names: string) => {
          const own = (n: string): string => (/^(sheet|row|grid)$/.test(n) ? n : `ab-${n}`);
          return `class="${names.split(/\s+/).map(own).join(" ")}"`;
        })
        .replace(/data-(theme|style|surface)=/g, "data-ab-$1=");
    for (const attributes of [`data-theme="light"`, `data-theme="dark" data-style="glass"`]) {
      await open(page, [CSS.all], all(attributes));
      const plain = await styles(page, ".sheet *");
      await open(page, [CSS.prefixed], prefixed(all(attributes)));
      const renamed = (await styles(page, ".sheet *")).map((s) => {
        const [head = "", ...rest] = s.split("\n");
        return [head.replace(/(?<=[. ])ab-/g, ""), ...rest].join("\n");
      });
      expect(renamed).toEqual(plain);
    }
  });

  test("themes and custom themes reach every component; a component token overrides one component", async ({
    page,
  }) => {
    await open(
      page,
      [CSS.all],
      `<style>[data-theme="brand"] { --ab-color-primary: rgb(120 0 90); --ab-color-primary-content: rgb(255 255 255); --ab-color-base-100: rgb(255 250 240) }</style>
       <div data-theme="brand"><button type="button" class="btn btn-primary" id="solid">A</button>
         <button type="button" class="btn btn-outline btn-primary" id="outline">A</button>
         <input class="checkbox" type="checkbox" checked id="check" aria-label="A"><span class="badge badge-primary" id="badge">A</span>
         <progress class="progress" value="1" id="progress"></progress><div class="card" id="card">A</div>
         <button type="button" class="btn btn-outline btn-primary" id="own" style="--ab-btn-color: rgb(0 90 60)">A</button>
         <span class="badge badge-primary badge-outline" id="text" style="--ab-badge-text: rgb(1 2 3)">A</span></div>`,
    );
    const color = (id: string, property: string): Promise<number[]> =>
      page.evaluate(
        ([id, property]) => {
          const el = document.getElementById(id) as HTMLElement;
          return [...window.probe.rgba(getComputedStyle(el).getPropertyValue(property))].slice(0, 3);
        },
        [id, property] as const,
      );
    const brand = [120, 0, 90];
    expect(await color("solid", "background-color")).toEqual(brand);
    expect(await color("outline", "color")).toEqual(brand);
    expect(await color("check", "background-color")).toEqual(brand);
    expect(await color("badge", "background-color")).toEqual(brand);
    expect(await color("card", "background-color")).toEqual([255, 250, 240]);
    expect(await color("own", "color")).toEqual([0, 90, 60]);
    expect(await color("own", "border-top-color")).toEqual([0, 90, 60]);
    expect(await color("text", "color")).toEqual([1, 2, 3]);
  });
});

test.describe("modifiers", () => {
  test("every modifier of every component changes what it draws", async ({ page }) => {
    // A modifier that computes the same as the base class would be a name without an effect; `md` is the default size.
    const markup = (c: Published, modifier: string): string => {
      const cls = `${c.base}${modifier ? ` ${c.base}-${modifier}` : ""}`;
      const checked = ["checkbox", "radio", "toggle"].includes(c.base);
      if (checked)
        return `<input class="${cls}" type="${c.base === "radio" ? "radio" : "checkbox"}" checked aria-label="x">`;
      if (c.base === "range") return `<input class="${cls}" type="range" aria-label="x">`;
      if (c.base === "input") return `<input class="${cls}" aria-label="x">`;
      if (c.base === "select") return `<select class="${cls}" aria-label="x"><option>x</option></select>`;
      if (c.base === "textarea") return `<textarea class="${cls}" aria-label="x"></textarea>`;
      if (c.base === "progress") return `<progress class="${cls}" value="1" aria-label="x"></progress>`;
      if (c.base === "table")
        return `<table class="${cls}"><tbody><tr><td>x</td></tr><tr><td class="probe">x</td></tr></tbody></table>`;
      if (c.base === "accordion")
        return `<div class="${cls}"><details class="accordion-item"><summary class="probe">x</summary></details></div>`;
      if (c.base === "join")
        return `<div class="${cls}"><button type="button" class="btn join-item probe">x</button><button type="button" class="btn join-item">y</button></div>`;
      if (c.base === "field")
        return `<div class="${cls}"><label class="field-label probe" for="x">x</label><input class="input probe" id="x"><p class="field-error probe">x</p></div>`;
      if (c.base === "card")
        return `<div class="${cls}"><div class="card-body probe"><h3 class="card-title probe">x</h3></div></div>`;
      if (c.base === "menu")
        return `<ul class="${cls}"><li><a class="menu-item probe" href="#x" aria-current="page">x</a></li></ul>`;
      if (c.base === "dropdown")
        return `<div class="${cls}"><button type="button" class="btn probe">x</button><div class="dropdown-menu"><ul class="menu"><li><button type="button" class="menu-item probe">x</button></li></ul></div></div>`;
      if (c.base === "navbar" || c.base === "toolbar")
        return `<div class="${cls}"><button type="button" class="btn probe">x</button></div>`;
      if (c.base === "tabs")
        return `<div class="${cls}"><div class="tabs-list probe" role="tablist"><button type="button" class="tab probe" role="tab" aria-selected="true">x</button></div></div>`;
      if (c.base === "breadcrumbs" || c.base === "pagination")
        return `<nav class="${cls}"><ol class="probe"><li><a href="#x">x</a></li><li class="probe"><a class="probe" href="#x" aria-current="page">y</a></li></ol></nav>`;
      if (c.base === "link") return `<a class="${cls}" href="#x">x</a>`;
      // The script opens a tooltip-open and marks it while the page loads: then it is there without moving.
      if (c.base === "tooltip") return `<div class="${cls}" data-still>x</div>`;
      if (c.base === "btn") return `<button type="button" class="${cls}">xx</button>`;
      return `<div class="${cls}">x</div>`;
    };
    const unchanged: string[] = [];
    let modifiers = 0;
    await open(page, [CSS.standard]);
    const drawn = (c: Published, words: readonly string[]): Promise<string[]> =>
      page.evaluate(
        ({ items, props }) => {
          const read = (html: string): string => {
            document.body.innerHTML = `<div style="inline-size: 40rem">${html}</div>`;
            const root = document.body.firstElementChild?.firstElementChild as HTMLElement;
            const els = [root, ...root.querySelectorAll(".probe")];
            return els
              .map((el) => {
                const style = getComputedStyle(el);
                // The parts of range and progress cannot be computed; their tokens can, resolved by an element.
                const probe = document.createElement("i");
                probe.className = el.className;
                probe.style.cssText =
                  "color: var(--ab-range-color, var(--ab-progress-color)); inline-size: var(--ab-range-size, 0px)";
                root.after(probe);
                const { color, width } = getComputedStyle(probe);
                probe.remove();
                const mark = getComputedStyle(el, "::before");
                return [
                  ...props.map((p) => style.getPropertyValue(p)),
                  color,
                  width,
                  style.flexDirection,
                  style.position,
                  style.inset,
                  mark.borderTopWidth,
                  // The mark of a selected tab or a current menu item, and the lines of a divider, carry the color.
                  mark.borderTopColor,
                  mark.borderBottomColor,
                  mark.borderLeftColor,
                  mark.borderRightColor,
                  // The picture of a separator.
                  mark.maskImage,
                  // Where a row lines up.
                  style.justifyContent,
                  el.hasAttribute("data-still") ? style.transitionProperty : "",
                ].join(";");
              })
              .join("/");
          };
          return items.map(read);
        },
        { items: ["", ...words].map((w) => markup(c, w)), props: PROPS },
      );
    const same: [Published, string][] = [];
    for (const c of required) {
      const m = c.modifiers;
      const words = [...(m.color ? ROLES : []), ...m.size, ...m.variant, ...m.shape, ...m.layout, ...m.own];
      const [base, ...rest] = await drawn(c, words);
      rest.forEach((r, i) => {
        modifiers++;
        const word = words[i] ?? "";
        if (r === base && word !== "md") same.push([c, word]);
        if (word === "md") expect(r, `${c.base}-md is the default size`).toBe(base);
      });
    }
    // A modifier for phones, such as modal-full-phone, changes what it draws on a phone.
    await page.setViewportSize({ width: 375, height: 812 });
    for (const [c, word] of same) {
      const [base, onPhone] = await drawn(c, [word]);
      if (onPhone === base) unchanged.push(`${c.base}-${word}`);
    }
    // The default color of each component looks like no color class (a neutral toast does too, though toasts have none).
    // The box is the look of a field without a class.
    const defaults = [...required.map((c) => `${c.base}-${c.defaults.color ?? ""}`), "toast-neutral", "field-box"];
    expect(modifiers).toBeGreaterThan(150);
    // The parts of a range cannot be computed, so what looks the same up to here is compared as a picture.
    const picture = async (c: Published, word: string): Promise<string> => {
      await page.evaluate(
        (html) => {
          document.body.innerHTML = `<div style="inline-size: 20rem">${html}</div>`;
        },
        markup(c, word),
      );
      return (await page.locator("body > div").screenshot({ animations: "disabled" })).toString("base64");
    };
    const alike: string[] = [];
    for (const [c, word] of same) {
      const name = `${c.base}-${word}`;
      if (!unchanged.includes(name) || defaults.includes(name)) continue;
      if ((await picture(c, "")) === (await picture(c, word))) alike.push(name);
    }
    expect(alike).toEqual([]);
  });

  test("color, size, variant, and shape compose in any order", async ({ page }) => {
    await open(
      page,
      [CSS.standard],
      `<button type="button" class="btn btn-outline btn-error btn-lg btn-pill" id="a">Delete</button>
       <button type="button" class="btn-pill btn-lg btn-error btn-outline btn" id="b">Delete</button>
       <span class="badge badge-soft badge-info badge-sm" id="c">New</span><span class="badge-sm badge-info badge-soft badge" id="d">New</span>
       <input class="input input-sm field-ghost input-warning" id="e" aria-label="x"><input class="input-warning field-ghost input-sm input" id="f" aria-label="x">`,
    );
    const [a, b, c, d, e, f] = await styles(page, "#a, #b, #c, #d, #e, #f");
    const rest = (s: string | undefined): string[] => (s ?? "").split("\n").slice(1);
    expect(rest(a)).toEqual(rest(b));
    expect(rest(c)).toEqual(rest(d));
    expect(rest(e)).toEqual(rest(f));
  });

  test("controls of one size line up: buttons, inputs, and selects have the same height", async ({ page }) => {
    await open(
      page,
      [CSS.standard],
      SIZES.map(
        (s) =>
          `<div class="row"><button type="button" class="btn btn-${s}">A</button><input class="input input-${s}" aria-label="x"><select class="select select-${s}" aria-label="x"><option>x</option></select></div>
           <div class="field-${s} row"><button type="button" class="btn">A</button><input class="input" aria-label="x"></div>
           <div class="join join-${s} row"><button type="button" class="btn join-item">A</button><input class="input join-item" aria-label="x"></div>`,
      ).join(""),
    );
    const heights = await page.evaluate(() =>
      [...document.querySelectorAll(".row")].map((row) =>
        [...row.children].map((el) => Math.round(el.getBoundingClientRect().height)),
      ),
    );
    const expected = [24, 32, 40, 48, 56].flatMap((h) => [
      [h, h, h],
      [h, h],
      [h, h],
    ]);
    expect(heights).toEqual(expected);
  });

  test("a size of a field or a group reaches its controls, and a control's own size wins", async ({ page }) => {
    await open(
      page,
      [CSS.standard],
      `<div class="field field-lg"><label class="field-label" for="a">A</label><input class="input" id="a"></div>
       <div class="field field-lg"><label class="field-label" for="b">B</label><input class="input input-sm" id="b"></div>`,
    );
    const height = (id: string): Promise<number> =>
      page.locator(id).evaluate((el) => el.getBoundingClientRect().height);
    expect(await height("#a")).toBe(48);
    expect(await height("#b")).toBe(32);
  });
});

/** Text of every element against the fill behind it: the nearest opaque background, composited through translucent ones. */
function textContrast(page: Page, within: string): Promise<{ what: string; ratio: number; needed: number }[]> {
  return page.evaluate((within) => {
    const out: { what: string; ratio: number; needed: number }[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(`${within} *`)) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
      const control = el.matches("input:not([type=checkbox], [type=radio], [type=range]), select, textarea");
      if (
        (!own && !control) ||
        el.matches("option, optgroup, style, :disabled, [aria-disabled=true], .visually-hidden")
      )
        continue;
      if (el.closest(":disabled, [aria-disabled=true]") || el.closest("details:not([open]) > :not(summary)")) continue;
      // The label of a disabled control is inactive, too.
      const labelled = el.matches("label[for]") ? document.getElementById((el as HTMLLabelElement).htmlFor) : null;
      if (labelled?.matches(":disabled")) continue;
      const layers: number[][] = [];
      for (let n: Element | null = el; n; n = n.parentElement) {
        const c = [...window.probe.rgba(getComputedStyle(n).backgroundColor)];
        layers.push(c);
        if (c[3] === 1) break;
      }
      let bg = [255, 255, 255];
      for (const c of layers.reverse())
        bg = [0, 1, 2].map((i) => (c[i] ?? 0) * (c[3] ?? 0) + (bg[i] ?? 0) * (1 - (c[3] ?? 0)));
      const style = getComputedStyle(el);
      const fg = [...window.probe.rgba(style.color)];
      const size = Number.parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      out.push({
        what: `${el.localName}.${el.className} "${el.textContent.trim().slice(0, 20)}"`,
        ratio: window.probe.ratio(fg, bg),
        needed: large ? 3 : 4.5,
      });
    }
    return out;
  }, within);
}

test.describe("contrast", () => {
  for (const theme of THEMES) {
    test(`standard: all text of every sheet has 4.5:1 (${theme})`, async ({ page }) => {
      await open(page, [CSS.all], all(`data-theme="${theme}"`));
      const list = await textContrast(page, ".sheet");
      expect(list.length).toBeGreaterThan(120);
      expect(list.filter((x) => x.ratio < x.needed)).toEqual([]);
    });

    test(`standard: the same on base-200 and base-300 (${theme})`, async ({ page }) => {
      for (const base of ["200", "300"]) {
        await open(
          page,
          [CSS.all],
          `${all(`data-theme="${theme}"`)}<style>.sheet { background: var(--ab-color-base-${base}) !important }</style>`,
        );
        const list = await textContrast(page, ".sheet");
        expect(list.filter((x) => x.ratio < x.needed)).toEqual([]);
      }
    });

    test(`standard: hovered and pressed buttons keep 4.5:1 (${theme})`, async ({ page, isMobile }) => {
      test.skip(isMobile);
      const markup = ["", "soft", "outline", "ghost", "link"]
        .flatMap((v) =>
          ["", ...ROLES].map(
            (r) => `<button type="button" class="btn${v ? ` btn-${v}` : ""}${r ? ` btn-${r}` : ""}">Save</button>`,
          ),
        )
        .join("");
      await open(
        page,
        [CSS.all],
        `${still}<div class="sheet" data-theme="${theme}" style="background: var(--ab-color-base-100); padding: 20px">${markup}</div>`,
      );
      for (const button of await page.locator(".btn").all()) {
        await button.hover();
        const cls = await button.getAttribute("class");
        const ratio = async (): Promise<number> => {
          const all = await textContrast(page, ".sheet");
          return Math.min(...all.map((x) => x.ratio));
        };
        expect(await ratio(), `hovered ${cls ?? ""}`).toBeGreaterThanOrEqual(4.5);
      }
    });

    test(`glass: every button variant and color has 4.5:1 over black and over white (${theme})`, async ({ page }) => {
      const markup = ["", "soft", "outline"]
        .flatMap((v) =>
          ["", ...ROLES].map(
            (r) => `<button type="button" class="btn${v ? ` btn-${v}` : ""}${r ? ` btn-${r}` : ""}">Save</button>`,
          ),
        )
        .join("");
      for (const preset of ["regular", "clear", "frosted"]) {
        await open(
          page,
          [CSS.all],
          // Pure glass has no reading help by default (D-132, legibility is the designer's): measure it with
          // data-glass-legible, which brings the floors and the shade back.
          `${still}<div data-theme="${theme}" data-style="glass" data-material="${preset}"${preset === "clear" ? " data-glass-legible" : ""}>${markup}</div>`,
        );
        const measure = (): Promise<{ id: string; alpha: number; worst: number }[]> =>
          page.evaluate(() =>
            [...document.querySelectorAll(".btn")].map((el) => {
              const c = window.probe.textContrast(el);
              return { id: el.className, alpha: c.alpha, worst: Math.min(c.black, c.white) };
            }),
          );
        for (const b of await measure()) {
          // Legible pure glass (D-132): a neutral or outline button has no fill floor; its letters keep 4.5:1 through the
          // shade behind them (clear-letters.e2e.ts).
          if (preset === "clear" && (b.id === "btn" || b.id.includes("btn-outline"))) continue;
          expect(b.worst, `${preset} ${b.id}`).toBeGreaterThanOrEqual(4.5);
          expect(b.alpha, `${preset} ${b.id}`).toBeGreaterThan(0.5);
          expect(b.alpha, `${preset} ${b.id} is translucent`).toBeLessThan(1);
        }
        if (preset !== "regular") continue;
        for (const button of await page.locator(".btn-soft, .btn-outline").all()) {
          await button.hover();
          const worst = await button.evaluate((el) => {
            const c = window.probe.textContrast(el);
            return Math.min(c.black, c.white);
          });
          expect(worst, `hovered ${(await button.getAttribute("class")) ?? ""}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    test(`glass card: all kinds of text have 4.5:1, and controls 3:1, over black and over white (${theme})`, async ({
      page,
    }) => {
      await open(
        page,
        [CSS.all],
        `${still}<div data-theme="${theme}" data-style="glass"><article class="card" data-surface="overlay" id="card"><div class="card-body">
          <h3 class="card-title">Title</h3><p>Text</p><p class="field-hint">Hint</p><p class="field-error">Error</p>
          <a class="link" href="#x">Link</a>${ROLES.map((r) => `<a class="link link-${r}" href="#x">${r}</a> <button type="button" class="btn btn-outline btn-${r}">${r}</button> <button type="button" class="btn btn-ghost btn-${r}">${r}</button> <span class="badge badge-outline badge-${r}">${r}</span>`).join(" ")}
          <label class="field field-inline"><input class="checkbox" type="checkbox" id="check"><span class="field-label">Label</span></label>
          <input class="radio" type="radio" id="radio" aria-label="x"><input class="toggle" type="checkbox" role="switch" id="toggle" aria-label="x">
        </div></article></div>`,
      );
      const result = await page.evaluate(() => {
        const card = document.getElementById("card") as HTMLElement;
        const fill = [...window.probe.rgba(getComputedStyle(card).backgroundColor)];
        const worst = (color: string): number =>
          Math.min(
            ...[0, 255].map((v) => {
              const bg = [0, 1, 2].map((i) => (fill[i] ?? 0) * (fill[3] ?? 0) + v * (1 - (fill[3] ?? 0)));
              return window.probe.ratio([...window.probe.rgba(color)], bg);
            }),
          );
        return {
          alpha: fill[3] ?? 0,
          filter: getComputedStyle(card).backdropFilter,
          texts: [...card.querySelectorAll(".card-title, p, .link, .btn, .badge, .field-label")].map((el) => ({
            what: el.className,
            transparent: window.probe.rgba(getComputedStyle(el).backgroundColor)[3] === 0,
            ratio: worst(getComputedStyle(el).color),
          })),
          borders: ["check", "radio", "toggle"].map((id) =>
            worst(getComputedStyle(document.getElementById(id) as HTMLElement).borderTopColor),
          ),
        };
      });
      expect(result.alpha).toBeGreaterThan(0.6);
      expect(result.alpha).toBeLessThan(0.95);
      expect(result.filter).toContain("blur");
      expect(result.texts.length).toBeGreaterThan(35);
      for (const t of result.texts) {
        expect(t.transparent, `${t.what}: no fill of its own inside glass`).toBe(true);
        expect(t.ratio, t.what).toBeGreaterThanOrEqual(4.5);
      }
      for (const ratio of result.borders) expect(ratio).toBeGreaterThanOrEqual(3);
    });

    test(`boundaries and states of controls have 3:1 (${theme})`, async ({ page }) => {
      await open(page, [CSS.all], all(`data-theme="${theme}"`, ["forms"]));
      const result = await page.evaluate(() => {
        const sheet = document.querySelector(".sheet") as HTMLElement;
        const page = [...window.probe.rgba(getComputedStyle(sheet).backgroundColor)];
        const ratio = (color: string, against: readonly number[] = page): number =>
          window.probe.ratio([...window.probe.rgba(color)], against);
        const out: { what: string; ratio: number }[] = [];
        for (const el of document.querySelectorAll<HTMLInputElement>(
          ".input:not(.field-ghost > .input), .select, .textarea, .checkbox, .radio, .toggle",
        )) {
          if (el.disabled) continue;
          const style = getComputedStyle(el);
          out.push({ what: `${el.className} border`, ratio: ratio(style.borderTopColor) });
          if (el.checked) {
            const mark = getComputedStyle(el, "::before").backgroundColor;
            out.push({
              what: `${el.className} mark`,
              ratio: ratio(mark, [...window.probe.rgba(style.backgroundColor)]),
            });
          } else if (el.matches(".toggle"))
            out.push({ what: "toggle knob", ratio: ratio(getComputedStyle(el, "::before").backgroundColor) });
        }
        for (const el of document.querySelectorAll<HTMLInputElement>(".range")) {
          const probe = document.createElement("i");
          el.after(probe);
          probe.className = el.className;
          probe.style.color = "var(--ab-range-text)";
          if (!el.disabled)
            out.push({ what: `${el.className} knob ring`, ratio: ratio(getComputedStyle(probe).color) });
          probe.remove();
        }
        return out;
      });
      expect(result.length).toBeGreaterThan(50);
      expect(result.filter((x) => x.ratio < 3)).toEqual([]);
    });
  }

  test("placeholder and read-only text are legible, disabled text is marked by more than its color", async ({
    page,
  }) => {
    for (const theme of THEMES) {
      await open(page, [CSS.all], all(`data-theme="${theme}"`, ["forms"]));
      const result = await page.evaluate(() => {
        const ratio = (id: string, pseudo?: string): number => {
          const el = document.getElementById(id) as HTMLElement;
          return window.probe.ratio(
            [...window.probe.rgba(getComputedStyle(el, pseudo).color)],
            [...window.probe.rgba(getComputedStyle(el).backgroundColor)],
          );
        };
        const el = document.getElementById("f-dis") as HTMLElement;
        return {
          placeholder: ratio("f-mail", "::placeholder"),
          readonly: ratio("f-ro"),
          disabled: ratio("f-dis"),
          cursor: getComputedStyle(el).cursor,
          readonlyBorder: getComputedStyle(document.getElementById("f-ro") as HTMLElement).borderTopStyle,
        };
      });
      expect(result.placeholder).toBeGreaterThanOrEqual(4.5);
      expect(result.readonly).toBeGreaterThanOrEqual(4.5);
      expect(result.disabled).toBeGreaterThanOrEqual(4.5);
      expect(result).toMatchObject({ cursor: "not-allowed", readonlyBorder: "dashed" });
    }
  });
});

test.describe("focus and targets", () => {
  test("everything that takes focus shows the two-tone indicator, in both designs and directions", async ({ page }) => {
    for (const attributes of [
      `data-theme="light"`,
      `data-theme="dark" dir="rtl"`,
      `data-theme="light" data-style="glass"`,
    ]) {
      await open(page, [CSS.all], all(attributes));
      const missing = await page.evaluate(() => {
        const out: string[] = [];
        const list = document.querySelectorAll<HTMLElement>(
          ".sheet :is(a[href], button, input, select, textarea, summary, [tabindex='0'])",
        );
        for (const el of list) {
          el.focus({ preventScroll: true });
          if (document.activeElement !== el) {
            if (!el.matches(":disabled")) out.push(`${el.className}: no focus`);
            continue;
          }
          if (!el.matches(":focus-visible")) {
            out.push(`${el.className}: not focus-visible`);
            continue;
          }
          const style = getComputedStyle(el);
          const ring = style.outlineStyle === "solid" && Number.parseFloat(style.outlineWidth) >= 2;
          if (!ring || style.boxShadow === "none")
            out.push(`${el.localName}.${el.className}: ${style.outline} ${style.boxShadow}`);
        }
        return out;
      });
      // Programmatic focus counts as keyboard focus until a pointer is used, except for what browsers decide otherwise.
      expect(missing).toEqual([]);
    }
  });

  test("a button in a glass card keeps the halo of its focus ring", async ({ page }) => {
    // The buttons of a card on the data sheet, in Glass. A control's shadow slot can be empty there (no glass on glass);
    // it must still be a shadow, or the list it stands in, the halo of the focus ring with it, is dropped.
    await open(page, [CSS.all], all(`data-theme="light" data-style="glass"`, ["data"]));
    const buttons = page.locator(".card-actions button.btn");
    expect(await buttons.count()).toBeGreaterThan(2);
    for (const button of await buttons.all()) {
      await button.focus();
      await expect(button).toBeFocused();
      const { name, shadow } = await button.evaluate((el) => ({
        name: el.getAttribute("class") ?? "",
        shadow: el.matches(":focus-visible") ? getComputedStyle(el).boxShadow : "",
      }));
      expect(shadow, name).toMatch(/0px 0px 0px [1-9]/);
    }
  });

  test("the focused item of a group is above its neighbors", async ({ page }) => {
    await open(
      page,
      [CSS.all],
      `<div class="join"><button type="button" class="btn join-item" id="a">A</button><button type="button" class="btn join-item" id="b">B</button></div>`,
    );
    await page.keyboard.press("Tab");
    await expect(page.locator("#a")).toBeFocused();
    expect(
      await page.locator("#a").evaluate((el) => [getComputedStyle(el).position, getComputedStyle(el).zIndex]),
    ).toEqual(["relative", "1"]);
  });

  test("targets are at least 24 px in every size", async ({ page }) => {
    const items = SIZES.flatMap((s) => [
      `<button type="button" class="btn btn-${s}">A</button>`,
      `<button type="button" class="btn btn-square btn-${s}" aria-label="x">+</button>`,
      `<input class="input input-${s}" aria-label="x">`,
      `<select class="select select-${s}" aria-label="x"><option>x</option></select>`,
      `<input class="range range-${s}" type="range" aria-label="x">`,
      `<details class="accordion-item"><summary>x</summary></details>`,
      `<label class="field field-inline field-${s}"><input class="checkbox" type="checkbox"><span class="field-label">x</span></label>`,
    ]);
    await open(page, [CSS.all], `<div style="display: grid; gap: 40px; padding: 40px">${items.join("")}</div>`);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll(".btn, .input, .select, .range, summary, .field-inline")]
        .map((el) => ({ cls: el.className, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width < 23.99 || r.height < 23.99)
        .map(({ cls, r }) => `${cls} ${String(r.width)}x${String(r.height)}`),
    );
    expect(small).toEqual([]);
  });

  const NAVIGATION_TARGETS = SIZES.flatMap((s) => [
    `<nav class="navbar navbar-${s}" aria-label="n${s}"><a class="navbar-brand" href="#x">A</a><ul class="navbar-items"><li><a class="navbar-link" href="#x">B</a></li></ul><div class="navbar-end"><button type="button" class="btn">C</button></div></nav>`,
    `<div class="toolbar toolbar-${s}" role="toolbar" aria-label="t${s}"><button type="button" class="btn btn-square">A</button></div>`,
    `<div class="tabs tabs-${s}"><div class="tabs-list" role="tablist" aria-label="l${s}"><button type="button" class="tab" role="tab" aria-selected="true">A</button></div></div>`,
    `<ul class="menu menu-${s}"><li><button type="button" class="menu-item">A</button></li></ul>`,
    `<nav class="breadcrumbs breadcrumbs-${s}" aria-label="b${s}"><ol><li><a href="#x">A long name</a></li></ol></nav>`,
    `<nav class="pagination pagination-${s}" aria-label="p${s}"><ul><li><a href="#x">1</a></li><li><button type="button">2</button></li></ul></nav>`,
    `<div class="dropdown dropdown-${s}"><button type="button" class="btn">A</button><div class="dropdown-menu"><ul class="menu"><li><a class="menu-item" href="#x">A</a></li></ul></div></div>`,
    `<div class="toast"><div class="toast-body"><p>A</p></div><button type="button" class="btn btn-ghost btn-square btn-sm" aria-label="x">×</button></div>`,
  ]).join("");
  /** Targets that are smaller than `size` in one of both axes; a breadcrumb is a link in text, with the height of its line. */
  const smallTargets = (page: Page, size: number): Promise<string[]> =>
    page.evaluate((size) => {
      return [
        ...document.querySelectorAll(
          ".btn, .navbar-link, .navbar-brand, .tab, .menu-item, .pagination a, .pagination button, .breadcrumbs li",
        ),
      ]
        .map((el) => ({
          what: `${el.localName}.${el.className} in ${el.parentElement?.closest("[class]")?.className ?? ""}`,
          r: el.getBoundingClientRect(),
        }))
        .filter(({ r }) => r.height < size - 0.01 || r.width < size - 0.01)
        .map(({ what, r }) => `${what} ${String(r.width)}x${String(r.height)}`);
    }, size);

  test("targets of navigation and overlays are at least 24 px in every size", async ({ page }) => {
    await open(page, [CSS.all], `<div style="display: grid; gap: 12px; padding: 12px">${NAVIGATION_TARGETS}</div>`);
    expect(await smallTargets(page, 24)).toEqual([]);
  });

  test("the pointer target of small checks reaches beyond the mark: 24 px in both axes", async ({ page }) => {
    await open(
      page,
      [CSS.all],
      `<div style="display: flex; gap: 60px; padding: 60px">${["checkbox", "radio", "toggle"]
        .flatMap((c) =>
          ["xs", "sm", "md"].map(
            (s) => `<input class="${c} ${c}-${s}" type="${c === "radio" ? "radio" : "checkbox"}" aria-label="x">`,
          ),
        )
        .join("")}</div>`,
    );
    for (const input of await page.locator("input").all()) {
      const box = await input.boundingBox();
      if (!box) throw new Error("no box");
      const cls = await input.getAttribute("class");
      for (const [dx, dy] of [
        [-11.5, 0],
        [11.5, 0],
        [0, -11.5],
        [0, 11.5],
      ] as const) {
        const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [
          box.x + box.width / 2 + dx,
          box.y + box.height / 2 + dy,
        ] as const);
        expect(hit, `${cls ?? ""} ${String(dx)},${String(dy)}`).toBe(cls);
      }
    }
  });

  test.describe("touch", () => {
    test.use({ hasTouch: true, viewport: { width: 375, height: 740 } });
    test("coarse pointers: 44 px targets", async ({ page }, info) => {
      await open(page, [CSS.all], all(`data-theme="light"`, ["actions", "forms", "data"]));
      const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
      test.skip(!coarse && info.project.name === "firefox", "Firefox does not emulate coarse pointers");
      expect(coarse).toBe(true);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>(".btn, .input, .select, .textarea, .range, summary, .field-inline")]
          .map((el) => ({ cls: el.className, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.height < 43.99 || r.width < 43.99)
          .map(({ cls, r }) => `${cls} ${String(r.width)}x${String(r.height)}`),
      );
      expect(small).toEqual([]);
      const zoom = await page.evaluate(
        () =>
          [...document.querySelectorAll(".input, .select, .textarea")].filter(
            (el) => Number.parseFloat(getComputedStyle(el).fontSize) < 16,
          ).length,
      );
      expect(zoom, "text of at least 16 px, so phones do not zoom the page").toBe(0);
    });

    test("coarse pointers: 44 px targets of navigation and overlays in every size", async ({ page }, info) => {
      await open(page, [CSS.all], `<div style="display: grid; gap: 12px; padding: 12px">${NAVIGATION_TARGETS}</div>`);
      const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
      test.skip(!coarse && info.project.name === "firefox", "Firefox does not emulate coarse pointers");
      expect(await smallTargets(page, 44)).toEqual([]);
    });
  });
});

test.describe("native behavior", () => {
  const FORM = `<form id="form">
      <div class="field"><label class="field-label" for="name">Name</label><input class="input" id="name" name="name" required></div>
      <div class="field"><label class="field-label" for="note">Note</label><textarea class="textarea" id="note" name="note">x</textarea></div>
      <div class="field"><label class="field-label" for="size">Size</label><select class="select" id="size" name="size"><option value="s">S</option><option value="m">M</option></select></div>
      <label class="field field-inline" id="terms-label"><input class="checkbox" type="checkbox" name="terms" id="terms"><span class="field-label">Terms</span></label>
      <fieldset class="field"><legend class="field-label">Plan</legend>
        <label class="field-inline"><input class="radio" type="radio" name="plan" value="a" id="plan-a"><span class="field-label">A</span></label>
        <label class="field-inline"><input class="radio" type="radio" name="plan" value="b" id="plan-b"><span class="field-label">B</span></label></fieldset>
      <label class="field field-inline"><input class="toggle" type="checkbox" role="switch" name="mail" id="mail"><span class="field-label">Mail</span></label>
      <div class="field"><label class="field-label" for="volume">Volume</label><input class="range" type="range" name="volume" id="volume" min="0" max="10" value="5"></div>
      <button class="btn btn-primary" id="save">Save</button><button type="reset" class="btn" id="reset">Reset</button>
    </form>`;

  for (const [design, direction] of [
    ["standard", "ltr"],
    ["glass", "rtl"],
  ] as const)
    test(`a form works with the keyboard alone (${design}, ${direction})`, async ({ page }) => {
      await open(page, [CSS.all], `<div data-style="${design}" dir="${direction}">${FORM}</div>`);
      const data = (): Promise<Record<string, unknown>> =>
        page.evaluate(() => Object.fromEntries(new FormData(document.getElementById("form") as HTMLFormElement)));
      await page.evaluate(() => {
        (document.getElementById("form") as HTMLFormElement).addEventListener("submit", (e) => {
          e.preventDefault();
          document.body.dataset["sent"] = "true";
        });
      });
      await page.locator("#name").focus();
      await page.keyboard.type("Ada");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect(page.locator("#size")).toBeFocused();
      await chooseNext(page);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Space");
      await expect(page.locator("#terms")).toBeChecked();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Space");
      await expect(page.locator("#plan-a")).toBeChecked();
      await page.keyboard.press("ArrowDown");
      await expect(page.locator("#plan-b")).toBeChecked();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Space");
      await expect(page.locator("#mail")).toBeChecked();
      await page.keyboard.press("Tab");
      await page.keyboard.press("ArrowUp");
      expect(await page.locator("#volume").inputValue()).toBe("6");
      // The inline axis: the key that points to the end of the track increases the value.
      await page.keyboard.press(direction === "rtl" ? "ArrowLeft" : "ArrowRight");
      expect(await page.locator("#volume").inputValue()).toBe("7");
      await page.keyboard.press("End");
      expect(await data()).toEqual({
        name: "Ada",
        note: "x",
        size: "m",
        terms: "on",
        plan: "b",
        mail: "on",
        volume: "10",
      });
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      expect(await page.evaluate(() => document.body.dataset["sent"])).toBe("true");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Space");
      expect(await data()).toEqual({ name: "", note: "x", size: "s", volume: "5" });
    });

  test("labels activate their controls, and hints and errors describe them", async ({ page }) => {
    await open(page, [CSS.all], FORM);
    await page.locator("#terms-label .field-label").click();
    await expect(page.locator("#terms")).toBeChecked();
    await expect(page.getByRole("switch", { name: "Mail" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Plan" })).toBeVisible();
    await expect(page.getByLabel("Name")).toHaveAttribute("required", "");
    // Every reference in the sheets points to an element that exists.
    await open(page, [CSS.all], all(""));
    const dangling = await page.evaluate(() =>
      [...document.querySelectorAll("[aria-describedby], [aria-labelledby], label[for]")].flatMap((el) =>
        `${el.getAttribute("aria-describedby") ?? ""} ${el.getAttribute("aria-labelledby") ?? ""} ${el.getAttribute("for") ?? ""}`
          .split(/\s+/)
          .filter((id) => id && !document.getElementById(id)),
      ),
    );
    expect(dangling).toEqual([]);
    await expect(page.getByLabel("Name", { exact: true })).toHaveAccessibleDescription("As on your passport.");
    await expect(page.getByLabel("Code")).toHaveAccessibleDescription("Enter the 6 digits of the code.");
  });

  test("the required mark and the error mark are not part of the accessible name", async ({ page }) => {
    await open(page, [CSS.all], FORM);
    await expect(page.locator("#name")).toHaveAccessibleName("Name");
    const mark = await page.evaluate(
      () => getComputedStyle(document.querySelector("label[for=name]") as Element, "::after").content,
    );
    expect(mark).toContain("*");
  });

  test("validation: the invalid look follows aria-invalid, and the browser's own state after the user's input", async ({
    page,
  }) => {
    await open(page, [CSS.all], `${still}${FORM}`);
    const border = (id: string): Promise<string> =>
      page.locator(id).evaluate((el) => getComputedStyle(el).borderTopColor);
    const before = await border("#name");
    await page.locator("#name").fill("x");
    await page.locator("#name").fill("");
    await page.locator("#note").focus();
    const invalid = await page.evaluate(() => window.CSS.supports("selector(:user-invalid)"));
    if (invalid) expect(await border("#name")).not.toBe(before);
    await page.locator("#name").fill("Ada");
    await page.locator("#note").focus();
    expect(await border("#name")).toBe(before);
    await page.locator("#name").evaluate((el) => {
      el.setAttribute("aria-invalid", "true");
    });
    expect(await border("#name")).not.toBe(before);
    expect(await page.locator("#name").evaluate((el) => getComputedStyle(el).boxShadow)).toContain("inset");
  });

  test("disabled controls take no focus and no input; aria-disabled keeps focus", async ({ page }) => {
    await open(
      page,
      [CSS.all],
      `<button type="button" class="btn" disabled id="a">A</button><input class="checkbox" type="checkbox" disabled id="b" aria-label="b">
       <input class="toggle" type="checkbox" disabled id="c" aria-label="c"><input class="range" type="range" disabled id="d" aria-label="d">
       <select class="select" disabled id="e" aria-label="e"><option>1</option></select><textarea class="textarea" disabled id="f" aria-label="f"></textarea>
       <fieldset class="field" disabled><legend class="field-label">Group</legend><input class="radio" type="radio" id="g" aria-label="g"></fieldset>
       <button type="button" class="btn" aria-disabled="true" id="z">Z</button>`,
    );
    await page.keyboard.press("Tab");
    await expect(page.locator("#z")).toBeFocused();
    await page.locator("#b").click({ force: true });
    await expect(page.locator("#b")).not.toBeChecked();
    expect(await page.locator("#g").evaluate((el) => el.matches(":disabled"))).toBe(true);
    expect(await page.locator("#z").evaluate((el) => getComputedStyle(el).cursor)).toBe("not-allowed");
  });

  test("a read-only field keeps its focus, its text, and its value", async ({ page }) => {
    await open(page, [CSS.all], `<input class="input" id="a" readonly value="AB-1042" aria-label="a">`);
    await page.locator("#a").focus();
    await page.keyboard.type("x");
    await expect(page.locator("#a")).toHaveValue("AB-1042");
    await expect(page.locator("#a")).toBeFocused();
  });

  test("checkbox: the indeterminate state has a mark of its own", async ({ page }) => {
    await open(page, [CSS.all], `${still}<input class="checkbox" type="checkbox" id="a" aria-label="a">`);
    const mark = (): Promise<string> =>
      page.locator("#a").evaluate((el) => {
        const s = getComputedStyle(el, "::before");
        return `${s.scale} ${s.clipPath}`;
      });
    const off = await mark();
    await page.locator("#a").check();
    const on = await mark();
    await page.locator("#a").evaluate((el: HTMLInputElement) => {
      el.indeterminate = true;
    });
    const mixed = await mark();
    expect(new Set([off, on, mixed]).size).toBe(3);
  });

  test("radio: a group without a choice shows none, and one choice shows one mark, in both designs", async ({
    page,
  }) => {
    for (const design of ["standard", "glass"]) {
      await open(
        page,
        [CSS.all],
        `${still}<div data-style="${design}">${["a", "b", "c"].map((v) => `<input class="radio" type="radio" name="g" value="${v}" id="${v}" aria-label="${v}">`).join("")}<input class="toggle" type="checkbox" role="switch" id="t" aria-label="t"></div>`,
      );
      const marks = (): Promise<string[]> =>
        page.locator(".radio").evaluateAll((list) => list.map((el) => getComputedStyle(el, "::before").scale));
      const fills = (): Promise<number> =>
        page
          .locator(".radio")
          .evaluateAll((list) => new Set(list.map((el) => getComputedStyle(el).backgroundColor)).size);
      expect(await marks()).toEqual(["0", "0", "0"]);
      expect(await fills()).toBe(1);
      await page.locator("#b").focus();
      await page.keyboard.press("Space");
      expect(await marks()).toEqual(["0", "1", "0"]);
      expect(await fills()).toBe(2);
      // A switch has two states: a mixed one, which no one sets, would look like off.
      const off = await page.locator("#t").evaluate((el) => getComputedStyle(el).backgroundColor);
      await page.locator("#t").evaluate((el: HTMLInputElement) => {
        el.indeterminate = true;
      });
      expect(await page.locator("#t").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(off);
    }
  });

  test("accordion: native disclosure with the keyboard, and one open item where names group them", async ({
    page,
    browserName,
  }) => {
    await open(page, [CSS.all], all("", ["data"]));
    const items = page.locator(".accordion-item");
    await expect(items.nth(0)).toHaveAttribute("open", "");
    await items.nth(1).locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(items.nth(1)).toHaveAttribute("open", "");
    if (browserName === "chromium" || browserName === "firefox")
      await expect(items.nth(0)).not.toHaveAttribute("open", "");
    await page.keyboard.press("Space");
    await expect(items.nth(1)).not.toHaveAttribute("open", "");
  });

  test("accordion: a row is round only where the panel is", async ({ page }) => {
    const row = (open = ""): string => `<details class="accordion-item"${open}><summary>x</summary><p>y</p></details>`;
    await open(page, [CSS.all], `<div class="accordion">${row(" open")}${row()}${row()}</div>`);
    const corners = (): Promise<string[]> =>
      page.locator("summary").evaluateAll((rows) =>
        rows.map((el) => {
          const s = getComputedStyle(el);
          return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius]
            .map((r) => (parseFloat(r) > 0 ? "round" : "square"))
            .join(" ");
        }),
      );
    const square = "square square square square";
    expect(await corners()).toEqual(["round round square square", square, "square square round round"]);
    // Open, the last row has its answer below it.
    await page.locator("summary").last().click();
    expect((await corners())[2]).toBe(square);
  });

  test("table: rows and headers stay a table for assistive technology, and the region scrolls with the keyboard", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 600 });
    await open(page, [CSS.all], all("", ["data"]));
    const table = page.getByRole("table", { name: "Invoices, last 30 days" });
    await expect(table).toBeVisible();
    await expect(table.getByRole("columnheader")).toHaveCount(4);
    await expect(table.getByRole("rowheader")).toHaveCount(5);
    const region = page.getByRole("region", { name: "Invoices" });
    await region.focus();
    const before = await region.evaluate((el) => [el.scrollLeft, el.scrollWidth > el.clientWidth]);
    expect(before).toEqual([0, true]);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    ).toBe(true);
  });

  test("progress reports its value, and none while it is indeterminate", async ({ page, browserName }) => {
    await open(
      page,
      [CSS.all],
      `<progress class="progress" value="40" max="100" aria-label="Upload"></progress><progress class="progress" aria-label="Waiting"></progress>`,
    );
    const bars = page.getByRole("progressbar");
    await expect(bars).toHaveCount(2);
    expect(await bars.nth(0).evaluate((el: HTMLProgressElement) => el.value)).toBe(40);
    expect(await bars.nth(1).evaluate((el: HTMLProgressElement) => el.position)).toBe(-1);
    // Its piece moves: Chrome and Safari draw it as ::after, Firefox as its own bar.
    const piece = browserName === "firefox" ? "::-moz-progress-bar" : "::after";
    expect(await bars.nth(1).evaluate((el, at) => getComputedStyle(el, at).animationName, piece)).toBe("ab-progress");
    // A rounded piece, which speeds up and slows down instead of running at one speed.
    const drawn = await bars.nth(1).evaluate(
      (el, at) => ({
        radius: getComputedStyle(el, at).borderTopLeftRadius,
        ease: getComputedStyle(el, at).animationTimingFunction,
      }),
      piece,
    );
    expect(Number.parseFloat(drawn.radius)).toBeGreaterThan(0);
    expect(drawn.ease).not.toBe("linear");
  });

  test("a busy button says so, keeps its name, and shows the same indicator as the spinner", async ({ page }) => {
    await open(
      page,
      [CSS.all],
      `<button type="button" class="btn" aria-busy="true" id="a">Saving</button><button type="button" class="btn btn-square" aria-busy="true" aria-label="Loading" id="b"><svg width="16" height="16"></svg></button><span class="spinner" aria-hidden="true" id="c"></span>`,
    );
    await expect(page.locator("#a")).toHaveAccessibleName("Saving");
    await expect(page.locator("#b svg")).toHaveCSS("opacity", "0");
    const names = await page.evaluate(() => [
      getComputedStyle(document.getElementById("a") as Element, "::before").animationName,
      getComputedStyle(document.getElementById("c") as Element).animationName,
    ]);
    expect(names).toEqual(["ab-spin", "ab-spin"]);
    // The spinner is decoration: it has no role, no name, and no live region.
    const tree = await page
      .locator("#c")
      .evaluate((el) => [el.getAttribute("role"), el.getAttribute("aria-live"), el.getAttribute("aria-hidden")]);
    expect(tree).toEqual([null, null, "true"]);
  });

  test("a button that turns busy keeps its size and its label's place, with the spinner in the middle", async ({
    page,
  }) => {
    const icon = `<svg class="icon" viewBox="0 0 24 24"></svg>`;
    await open(
      page,
      [CSS.all, "/packages/css/dist/components/icon.css", "/packages/css/dist/components/spinner-kinds.css"],
      `<button type="button" class="btn">Save changes</button>
       <button type="button" class="btn">${icon}<span>Upload</span></button>
       <button type="button" class="btn"><span>Next</span>${icon}</button>
       <button type="button" class="btn btn-circle" aria-label="Add">${icon}</button>
       <button type="button" class="btn btn-block">Pay</button>
       <button type="button" class="btn" id="dots">Send</button>
       <button type="button" class="btn" style="position: fixed; inset: auto 24px 24px auto">Up</button>`,
    );
    // Where each button is, and where its letters are in it.
    const places = () =>
      page.locator(".btn").evaluateAll((buttons) =>
        buttons.map((button) => {
          const { x, y, width, height } = button.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(button.querySelector("span:not(.spinner)") ?? button.lastChild ?? button);
          return [x, y, width, height, range.getBoundingClientRect().x].map((v) => Math.round(v * 4) / 4);
        }),
      );
    const before = await places();
    const middle = await page.locator(".btn").evaluateAll((buttons) => {
      for (const button of buttons) button.setAttribute("aria-busy", "true");
      // Another kind of spinner stands where the ring would.
      const dots = document.getElementById("dots") as Element;
      dots.insertAdjacentHTML(
        "afterbegin",
        `<span class="spinner spinner-dots btn-spinner" aria-hidden="true"></span>`,
      );
      const [box, dot] = [dots.getBoundingClientRect(), (dots.firstChild as Element).getBoundingClientRect()];
      return {
        dots: [box.x + box.width / 2 - dot.x - dot.width / 2, box.y + box.height / 2 - dot.y - dot.height / 2],
        rings: buttons.filter((b) => b !== dots).map((b) => getComputedStyle(b, "::before").position),
        ink: buttons.map((b) => getComputedStyle(b).webkitTextFillColor),
        icons: buttons.flatMap((b) => [...b.querySelectorAll("svg")]).map((svg) => getComputedStyle(svg).opacity),
      };
    });
    expect(await places()).toEqual(before);
    for (const off of middle.dots) expect(Math.abs(off)).toBeLessThan(1);
    expect(new Set(middle.rings)).toEqual(new Set(["absolute"]));
    expect(new Set(middle.ink)).toEqual(new Set(["rgba(0, 0, 0, 0)"]));
    expect(new Set(middle.icons)).toEqual(new Set(["0"]));
  });

  test("a bare SVG in a button takes the size of an icon; the icon class and a width of its own win", async ({
    page,
  }) => {
    await open(
      page,
      [CSS.all],
      `<button type="button" class="btn" id="a"><svg viewBox="0 0 24 24"></svg>New file</button>
       <button type="button" class="btn" id="b"><svg width="16" height="16" viewBox="0 0 24 24"></svg>Small</button>
       <button type="button" class="btn" id="c" style="--ab-icon-size: 2rem"><svg viewBox="0 0 24 24"></svg>Big</button>`,
    );
    const size = (id: string) =>
      page.locator(`#${id} svg`).evaluate((el) => {
        const r = el.getBoundingClientRect();
        return {
          width: r.width,
          height: r.height,
          font: Number.parseFloat(getComputedStyle(el.parentElement!).fontSize),
        };
      });
    const bare = await size("a");
    expect(bare.width).toBeCloseTo(bare.font * 1.25, 1);
    expect(bare.height).toBeCloseTo(bare.font * 1.25, 1);
    const own = await size("b");
    expect([own.width, own.height]).toEqual([16, 16]);
    expect((await size("c")).width).toBeCloseTo(32, 1);
    // The label stays on one line.
    const lines = await page.locator("#a").evaluate((el) => Math.round(el.getBoundingClientRect().height));
    expect(lines).toBeLessThan(60);
  });
});

test.describe("direction", () => {
  /** Boxes of every element, relative to the sheet. */
  const boxes = (page: Page): Promise<{ what: string; start: number; end: number; top: number; height: number }[]> =>
    page.evaluate(() =>
      [...document.querySelectorAll(".sheet")].flatMap((sheet) => {
        const outer = sheet.getBoundingClientRect();
        const rtl = getComputedStyle(sheet).direction === "rtl";
        return (
          [...sheet.querySelectorAll("*")]
            // Options are drawn by the browser; text of inline elements wraps with the direction of its words; what is hidden
            // has no box.
            .filter((el) => !el.closest("svg, option, .visually-hidden, [hidden]") && !el.matches("p > a"))
            .map((el) => {
              const r = el.getBoundingClientRect();
              const start = rtl ? outer.right - r.right : r.left - outer.left;
              return {
                what: `${el.localName}.${el.getAttribute("class") ?? ""}`,
                start,
                end: start + r.width,
                top: r.top - outer.top,
                height: r.height,
              };
            })
        );
      }),
    );

  for (const [design, theme] of [
    ["standard", "light"],
    ["glass", "dark"],
  ] as const)
    test(`RTL is the mirror image of LTR, element by element (${design})`, async ({ page }) => {
      const attributes = `data-theme="${theme}" data-style="${design}"`;
      await open(page, [CSS.all], all(`${attributes} dir="ltr"`));
      const ltr = await boxes(page);
      // The direction is switched on the page itself: no component keeps state about it.
      await page.evaluate(() => {
        for (const el of document.querySelectorAll(".sheet")) el.setAttribute("dir", "rtl");
      });
      const rtl = await boxes(page);
      expect(rtl.length).toBe(ltr.length);
      const off = rtl.filter((r, i) => {
        const l = ltr[i];
        return !l || (["start", "end", "top", "height"] as const).some((k) => Math.abs(r[k] - l[k]) > 1.1);
      });
      expect(off).toEqual([]);
      // Round trip.
      await page.evaluate(() => {
        for (const el of document.querySelectorAll(".sheet")) el.setAttribute("dir", "ltr");
      });
      expect(await boxes(page)).toEqual(ltr);
    });

  test("drawn parts follow the direction: the knob, the chevron, the selected row, and the joined corners", async ({
    page,
  }) => {
    const read = (dir: string): Promise<Record<string, unknown>> =>
      open(
        page,
        [CSS.all],
        `${still}<div dir="${dir}"><input class="toggle" type="checkbox" checked id="toggle" aria-label="x">
          <select class="select" id="select" aria-label="x" style="inline-size: 200px"><option>x</option></select>
          <div class="join"><button type="button" class="btn join-item" id="first">A</button><button type="button" class="btn join-item">B</button></div>
          <table class="table"><tbody><tr aria-selected="true"><td id="cell">x</td></tr></tbody></table></div>`,
      ).then(() =>
        page.evaluate(() => {
          const el = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
          const first = getComputedStyle(el("first"));
          const line = getComputedStyle(el("cell"), "::before");
          return {
            knob: Math.sign(Number.parseFloat(getComputedStyle(el("toggle"), "::before").translate)),
            chevron: getComputedStyle(el("select")).backgroundPosition,
            left: [first.borderTopLeftRadius !== "0px", first.borderTopRightRadius !== "0px"],
            line: [line.borderLeftWidth, line.borderRightWidth],
            padding: [getComputedStyle(el("select")).paddingLeft, getComputedStyle(el("select")).paddingRight],
          };
        }),
      );
    const ltr = await read("ltr");
    const rtl = await read("rtl");
    expect(ltr).toMatchObject({ knob: 1, left: [true, false], line: ["3px", "0px"] });
    expect(rtl).toMatchObject({ knob: -1, left: [false, true], line: ["0px", "3px"] });
    expect((ltr["padding"] as string[]).reverse()).toEqual(rtl["padding"]);
    expect(ltr["chevron"]).not.toEqual(rtl["chevron"]);
  });

  test("mixed content keeps its own direction", async ({ page }) => {
    await open(
      page,
      [CSS.all],
      `<div dir="rtl"><div class="field"><label class="field-label" for="mail">ایمیل</label><input class="input" id="mail" type="email" dir="ltr" value="ada@example.com"></div>
       <div class="alert alert-info" id="alert"><span>نسخه <bdi>2.0.1 beta</bdi> منتشر شد.</span></div><span class="badge" id="badge">جدید</span></div>`,
    );
    const result = await page.evaluate(() => {
      const el = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
      return [
        getComputedStyle(el("mail")).direction,
        getComputedStyle(el("mail")).textAlign,
        getComputedStyle(el("alert")).direction,
      ];
    });
    expect(result).toEqual(["ltr", "start", "rtl"]);
  });
});

test.describe("preferences", () => {
  test("reduced motion: no movement, no transitions; busy indicators fade instead of turning", async ({
    page,
    browserName,
  }) => {
    const markup = SHEET_STYLE() + NAMES.map((n) => `<div class="sheet">${SHEETS[n] ?? ""}</div>`).join("");
    for (const way of ["media", "attribute"] as const) {
      await emulate(page, { reducedMotion: way === "media" ? "reduce" : "no-preference" });
      await open(page, [CSS.all], way === "media" ? markup : `<div data-motion="reduced">${markup}</div>`);
      const moving = await page.evaluate(() =>
        [...document.querySelectorAll(".sheet *")].flatMap((el) =>
          [undefined, "::before", "::after"].flatMap((pseudo) => {
            const s = getComputedStyle(el, pseudo);
            const longest = Math.max(...s.transitionDuration.split(",").map((d) => Number.parseFloat(d)));
            return longest > 0 ? [`${el.getAttribute("class") ?? ""}${pseudo ?? ""} ${s.transitionDuration}`] : [];
          }),
        ),
      );
      expect(moving, way).toEqual([]);
      const spinner = page.locator(".spinner").first();
      const turns = await spinner.evaluate(async (el) => {
        const seen = new Set<string>();
        for (let i = 0; i < 20; i++) {
          await new Promise((r) => requestAnimationFrame(r));
          seen.add(getComputedStyle(el).rotate);
        }
        return [...seen];
      });
      expect(
        turns.every((r) => r === "none" || Number.parseFloat(r) === 0),
        `${way}: ${turns.join()}`,
      ).toBe(true);
      // A progress bar without a value: its piece stays in the middle, where it starts and where it ends, and only
      // breathes. The ends are what its animation runs between, read in every browser through a probe.
      const bar = page.locator(".progress:not([value])").first();
      const ends = await bar.evaluate((el) => {
        const probe = document.createElement("div");
        document.body.append(probe);
        const at = (name: string): string => {
          probe.style.translate = `${getComputedStyle(el).getPropertyValue(name)} 0`;
          return getComputedStyle(probe).translate;
        };
        const both = [at("--ab-private-progress-away"), at("--ab-private-progress-past")];
        probe.remove();
        return both;
      });
      expect(ends, way).toEqual(["75%", "75%"]);
      // Where the browser shows the piece's animation (Chrome and Safari draw it as ::after), it fades and stays.
      const piece = await bar.evaluate(async (el) => {
        const places = new Set<string>();
        const fades = new Set<string>();
        for (let i = 0; i < 20; i++) {
          await new Promise((r) => requestAnimationFrame(r));
          const after = getComputedStyle(el, "::after");
          if (after.content === "none") break;
          places.add(after.translate);
          fades.add(after.opacity);
        }
        return { places: [...places], fades: fades.size };
      });
      if (browserName !== "firefox") {
        expect(piece.places, way).toEqual(["75%"]);
        expect(piece.fades, way).toBeGreaterThan(1);
      }
    }
  });

  test("with motion, the spinner turns and nothing else of a page at rest is animated", async ({
    page,
    browserName,
  }) => {
    await open(
      page,
      [CSS.all],
      SHEET_STYLE() + NAMES.map((n) => `<div class="sheet" data-style="glass">${SHEETS[n] ?? ""}</div>`).join(""),
    );
    await page.waitForTimeout(600);
    const animated = async (): Promise<string[]> => {
      const names = await page.evaluate(() =>
        document.getAnimations().map((a) => {
          const effect = a.effect as KeyframeEffect;
          return `${(effect.target as Element).className.split(" ")[0] ?? ""}${effect.pseudoElement ?? ""}`;
        }),
      );
      return [...new Set(names)].sort();
    };
    // Toasts enter when they are first drawn; after that they rest.
    // The piece of a progress bar without a value runs as ::after; Firefox runs it on its own bar, which it does not
    // list among the animations.
    const expected =
      browserName === "firefox" ? ["btn::before", "spinner"] : ["btn::before", "progress::after", "spinner"];
    await expect.poll(animated).toEqual(expected);
    await page.waitForTimeout(300);
    expect(await animated()).toEqual(expected);
  });

  test("reduced transparency and increased contrast: opaque fills, no filters", async ({ page, browserName }) => {
    const opaque = (): Promise<string[]> =>
      page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            ".btn:not(.btn-ghost, .btn-link, .btn-outline), .checkbox, .radio, .toggle, .card:not(.card-outline), " +
              ".navbar, .toolbar, .tabs-soft > .tabs-list, .dropdown-menu, .popover, .tooltip, .modal-box, .toast",
          ),
        ]
          // On a surface, opaque or not, controls have no material of their own.
          .filter(
            (el) =>
              !el.parentElement?.closest("[data-surface], .navbar, .toolbar, .modal-box, .drawer, .popover, .toast"),
          )
          .flatMap((el) => {
            const s = getComputedStyle(el);
            const alpha = window.probe.rgba(s.backgroundColor)[3];
            return alpha < 1 || s.backdropFilter !== "none"
              ? [`${el.className} ${String(alpha)} ${s.backdropFilter}`]
              : [];
          }),
      );
    await open(page, [CSS.all], all(`data-style="glass" data-transparency="reduced"`));
    expect(await opaque()).toEqual([]);
    if (browserName !== "firefox") {
      await emulate(page, { contrast: "more" });
      await open(page, [CSS.all], all(`data-style="glass"`));
      expect(await opaque()).toEqual([]);
      const borders = await page.evaluate(
        () =>
          [...document.querySelectorAll(".btn, .input, .checkbox, .card, .alert")].filter(
            (el) => Number.parseFloat(getComputedStyle(el).borderBottomWidth) < 2,
          ).length,
      );
      expect(borders).toBe(0);
    }
  });

  test("forced colors: no material, visible boundaries, and states that do not depend on fills", async ({ page }) => {
    await emulate(page, { forcedColors: "active" });
    await open(page, [CSS.all], all(`data-style="glass"`));
    const active = await page.evaluate(() => matchMedia("(forced-colors: active)").matches);
    test.skip(!active, "this browser does not emulate forced colors");
    const result = await page.evaluate(() => {
      const els = (selector: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(selector)];
      const style = (selector: string, pseudo?: string): CSSStyleDeclaration =>
        getComputedStyle(document.querySelector(selector) as Element, pseudo);
      return {
        filters: els(".sheet *").filter((el) => getComputedStyle(el).backdropFilter !== "none").length,
        borderless: els(
          ".btn:not(.btn-link), .input, .select, .textarea, .badge, .alert, " +
            ".navbar, .toolbar, .dropdown-menu, .popover, .tooltip, .modal-box, .drawer, .toast",
        )
          .filter(
            (el) =>
              getComputedStyle(el).borderBottomWidth === "0px" || getComputedStyle(el).borderBottomStyle === "none",
          )
          .map((el) => el.className),
        toggleOn: style(".toggle:checked:not(:disabled)").backgroundColor,
        toggleOff: style(".toggle:not(:checked):not(:disabled)").backgroundColor,
        check: style(".checkbox").appearance,
        invalid: style("#f-code").borderTopStyle,
        row: style("tr[aria-selected] > :first-child", "::before").borderInlineStartColor,
        disabled: style(".btn:disabled").color,
        enabled: style(".btn").color,
        tab: style('.tab[aria-selected="true"]', "::before").borderBottomColor,
        page: style('.pagination [aria-current="page"]').backgroundColor,
        other: style(".pagination a[href]:not([aria-current])").backgroundColor,
        checked: style('.menu-item[role="menuitemcheckbox"][aria-checked="true"]', "::before").backgroundColor,
        unchecked: style('.menu-item[role="menuitemradio"][aria-checked="false"]', "::before").backgroundColor,
        current: style('.menu-item[aria-current="page"]', "::before").borderInlineStartWidth,
        unavailable: style('.menu-item[aria-disabled="true"]').color,
        available: style(".menu-item").color,
      };
    });
    expect(result.filters).toBe(0);
    expect(result.borderless).toEqual([]);
    expect(result.toggleOn).not.toBe(result.toggleOff);
    expect(result.check).toBe("auto");
    expect(result.invalid).toBe("double");
    expect(result.disabled).not.toBe(result.enabled);
    expect(result.page).not.toBe(result.other);
    expect(result.checked).not.toBe(result.unchecked);
    expect(result.current).toBe("3px");
    expect(result.unavailable).not.toBe(result.available);
    expect(result.tab).not.toBe("rgba(0, 0, 0, 0)");
  });
});

test.describe("responsive layout", () => {
  const overflow = (page: Page): Promise<string[]> =>
    page.evaluate(() => {
      const out: string[] = [];
      const width = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth > width)
        out.push(`page ${String(document.documentElement.scrollWidth)} > ${String(width)}`);
      for (const el of document.querySelectorAll<HTMLElement>(".sheet *")) {
        // Tables and tab lists scroll by themselves.
        if (
          el.closest(".table-scroll, .tabs-list, svg, option, .visually-hidden") &&
          !el.matches(".table-scroll, .tabs-list")
        )
          continue;
        const r = el.getBoundingClientRect();
        if (r.width && (r.left < -0.5 || r.right > width + 0.5))
          out.push(`${el.localName}.${el.getAttribute("class") ?? ""} ${String(r.left)}..${String(r.right)}`);
        // Text that leaves its own box: labels, messages, titles.
        if (
          el.matches(".btn, .badge, .alert, .card-title, .field-label, .field-error, summary") &&
          el.scrollWidth > el.clientWidth + 2
        )
          out.push(`text of ${el.getAttribute("class") ?? ""} ${String(el.scrollWidth)} > ${String(el.clientWidth)}`);
      }
      return out;
    });

  for (const width of [320, 375, 768, 1024, 1440])
    test(`no overflow at ${String(width)} px, in both designs and directions`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const attributes of [`dir="ltr"`, `dir="rtl" data-style="glass"`]) {
        await open(page, [CSS.all], all(attributes));
        expect(await overflow(page), attributes).toEqual([]);
      }
    });

  test("text of 200 % and long words fit at 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const long = "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft";
    for (const dir of ["ltr", "rtl"]) {
      await open(
        page,
        [CSS.all],
        `${all(`dir="${dir}"`)}<div class="sheet" dir="${dir}"><div class="alert alert-error"><span>${long}</span><button type="button" class="btn btn-sm">${long}</button></div>
         <span class="badge">${long}</span><button type="button" class="btn btn-primary">${long}</button>
         <div class="field"><label class="field-label" for="long">${long}</label><input class="input" id="long" value="${long}"><p class="field-error">${long}</p></div>
         <label class="field field-inline"><input class="checkbox" type="checkbox"><span class="field-label">${long}</span></label>
         <select class="select" aria-label="x"><option>${long}</option></select>
         <div class="card"><div class="card-body"><h3 class="card-title">${long}</h3><p>${long}</p></div></div>
         <details class="accordion-item" open><summary>${long}</summary><p>${long}</p></details></div>`,
      );
      expect(await overflow(page), `${dir} 100 %`).toEqual([]);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      expect(await overflow(page), `${dir} 200 %`).toEqual([]);
    }
  });

  test("a small container is enough: components follow their column, not the viewport", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await open(page, [CSS.all], `${all("")}<style>.sheet { inline-size: 288px }</style>`);
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".sheet *")]
        .filter(
          (el) =>
            !el.closest(".table-scroll *, .tabs-list *, svg, option, .visually-hidden") &&
            el.getBoundingClientRect().right > 288.5,
        )
        .map((el) => `${el.localName}.${el.getAttribute("class") ?? ""}`),
    );
    expect(wide).toEqual([]);
  });
});

test.describe("automated accessibility (axe); one part of the evidence", () => {
  const audit = async (page: Page): Promise<string[]> => {
    const results = await new AxeBuilder({ page })
      // The fixture page is no document of its own: landmarks and headings belong to applications.
      .disableRules(["region", "page-has-heading-one", "heading-order", "landmark-one-main"])
      .analyze();
    return results.violations.flatMap((v) =>
      v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.failureSummary ?? ""}`),
    );
  };
  for (const name of NAMES)
    for (const [design, theme, dir] of [
      ["standard", "light", "ltr"],
      ["standard", "dark", "rtl"],
      ["glass", "light", "rtl"],
      ["glass", "dark", "ltr"],
    ] as const)
      test(`no violations: ${name}, ${design}, ${theme}, ${dir}`, async ({ page }) => {
        await open(page, [CSS.all], sheet(name, `data-theme="${theme}" data-style="${design}" dir="${dir}"`, true));
        expect(await audit(page)).toEqual([]);
      });
});

test.describe("design switching", () => {
  test("standard to glass and back restores every element, without reloading anything", async ({ page }) => {
    const requests: string[] = [];
    await open(page, [CSS.all], `<div id="root">${all(`data-theme="light"`)}</div>`);
    page.on("request", (r) => requests.push(r.url()));
    const before = await styles(page, ".sheet *");
    const set = (value: string): Promise<void> =>
      page.evaluate((value) => {
        (document.getElementById("root") as HTMLElement).dataset["style"] = value;
      }, value);
    await set("glass");
    const glass = await styles(page, ".sheet *");
    expect(glass).not.toEqual(before);
    // Layout is the same: only colors, filters, and shadows differ.
    const layout = (list: string[]): string[] =>
      list.map((s) =>
        s
          .split("\n")
          .map((line, i) =>
            i === 0
              ? line
              : line
                  .split(" | ")
                  .filter((_, p) => /width|height|padding|margin|font|display/.test(PROPS[p] ?? ""))
                  .join(" | "),
          )
          .join("\n"),
      );
    expect(layout(glass)).toEqual(layout(before));
    await set("standard");
    expect(await styles(page, ".sheet *")).toEqual(before);
    expect(requests).toEqual([]);
  });

  test("state survives the switch: focus, values, and checked controls", async ({ page }) => {
    await open(page, [CSS.all], `<div id="root">${all("", ["forms"])}</div>`);
    const name = page.locator("#f-name");
    await name.fill("Grace");
    await page.locator(".checkbox").first().check();
    await name.focus();
    await page.evaluate(() => {
      const root = document.getElementById("root") as HTMLElement;
      root.dataset["style"] = "glass";
      root.dataset["theme"] = "dark";
      root.dir = "rtl";
    });
    await expect(name).toBeFocused();
    await expect(name).toHaveValue("Grace");
    await expect(page.locator(".checkbox").first()).toBeChecked();
  });

  test("a control inside a glass card draws no material of its own (no glass on glass)", async ({ page }) => {
    await open(
      page,
      [CSS.all],
      `<div data-style="glass"><article class="card" data-surface="overlay" id="outer"><div class="card-body">
        <button type="button" class="btn" id="plain">A</button><button type="button" class="btn btn-primary" id="color">B</button><button type="button" class="btn btn-soft btn-error" id="soft">C</button>
        <input class="toggle" type="checkbox" id="toggle" aria-label="x"><article class="card" data-surface="overlay" id="inner">D</article></div></article></div>`,
    );
    const read = (locator: Locator): Promise<[string, number, string]> =>
      locator.evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.backdropFilter, window.probe.rgba(s.backgroundColor)[3], s.boxShadow] as [string, number, string];
      });
    const outer = await read(page.locator("#outer"));
    expect(outer[0]).toContain("blur");
    for (const id of ["#plain", "#color", "#soft", "#toggle", "#inner"])
      expect((await read(page.locator(id)))[0], id).toBe("none");
    expect((await read(page.locator("#plain")))[1]).toBe(0);
    expect((await read(page.locator("#inner")))[1]).toBe(0);
    expect((await read(page.locator("#inner")))[2]).toBe("none");
    const soft = (await read(page.locator("#soft")))[1];
    expect(soft).toBeGreaterThan(0);
    expect(soft).toBeLessThan(0.2);
  });

  test("content stays opaque in the glass design: cards, tables, fields, alerts, and accordions", async ({ page }) => {
    await open(page, [CSS.all], all(`data-style="glass"`));
    const translucent = await page.evaluate(() =>
      [
        ...document.querySelectorAll<HTMLElement>(
          ".card:not([data-surface], .card-outline), .table, .table td, .table th, .input:not(.field-ghost > .input, .field-outline > .input), .select, .textarea, .alert:not(.alert-outline), .accordion",
        ),
      ].flatMap((el) => {
        const s = getComputedStyle(el);
        const alpha = window.probe.rgba(s.backgroundColor)[3];
        // Cells show the fill of their table.
        return (alpha < 1 && !el.matches("td, th")) || s.backdropFilter !== "none"
          ? [`${el.className} ${String(alpha)}`]
          : [];
      }),
    );
    expect(translucent).toEqual([]);
  });
});
