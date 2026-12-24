// How Abgin groups things (COMPONENT_STANDARD.md sections 2.10 and 2.11), measured on the page: the space around a group
// is at least twice the space inside it, lines that do one job look the same everywhere, a field that is only read lies
// flat, and no area of the starters and examples has two main actions. That every distance has a name is checked in the
// source, by the lint rule abgin/named-gap. How groups move is in motion-groups.e2e.ts.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { AREAS, MAIN } from "../../apps/playground/src/focal.ts";
import { CSS, open } from "./helpers.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const styles = Object.keys(
  (
    JSON.parse(readFileSync(join(ROOT, "packages", "styles", "dist", "styles.json"), "utf8")) as {
      designs: Record<string, unknown>;
    }
  ).designs,
);
/** Glass is in the list of styles too, since it moved into @abgin/styles: each look once. */
const LOOKS = [...new Set(["standard", "glass", ...styles])];
/** Components that come as stylesheets of their own, not in abgin.css, with their Glass, which is in @abgin/styles. */
const OPTIONAL = ["hero", "list", "sidebar", "stack", "steps", "timeline", "toolbar", "tree"].flatMap((name) =>
  [`packages/css/dist/components/${name}.css`, `packages/styles/dist/glass/${name}.css`].filter((file) =>
    existsSync(join(ROOT, file)),
  ),
);
const sheets = (look: string): string[] => [
  CSS.all,
  ...OPTIONAL.map((file) => `/${file}`),
  ...(styles.includes(look) ? [`/packages/styles/dist/${look}.css`] : []),
];
/** Opens the markup with the look on the whole page. The look comes first, so nothing fades from another one. */
async function show(page: Page, look: string, html: string, attributes: Record<string, string> = {}): Promise<void> {
  await open(page, sheets(look));
  await page.evaluate(
    ([all, html]) => {
      for (const [name, value] of Object.entries(all)) document.documentElement.setAttribute(name, value);
      document.body.innerHTML = html;
    },
    [{ "data-style": look, ...attributes }, html] as const,
  );
}

const field = (id: string): string =>
  `<div class="field"><label class="field-label" for="${id}">Name</label><input class="input" id="${id}"></div>`;
interface Group {
  readonly name: string;
  readonly html: string;
  /** Two things of one group, and two things of different groups, each pair in reading order. */
  readonly inside: readonly [string, string];
  readonly between: readonly [string, string];
  readonly axis?: "inline";
}
const GROUPS: readonly Group[] = [
  {
    name: "a label with its field, and the next field",
    html: `<div class="stack">${field("a")}${field("b")}</div>`,
    inside: ["label[for=a]", "#a"],
    between: ["#a", "label[for=b]"],
  },
  {
    name: "the fields of a group, and the next group",
    html: `<form class="stack stack-lg"><div class="stack">${field("a")}${field("b")}</div><div class="stack" id="next">${field("c")}</div></form>`,
    inside: ["#a", "label[for=b]"],
    between: ["#b", "#next"],
  },
  {
    name: "the title and text of a card, and its actions",
    html: `<article class="card"><div class="card-body"><h3 class="card-title">Pro</h3><p id="text">For teams.</p>
      <div class="card-actions" id="actions"><button type="button" class="btn">Buy</button></div></div></article>`,
    inside: [".card-title", "#text"],
    between: ["#text", "#actions"],
  },
  {
    name: "the title and text of a dialog, and its actions",
    html: `<dialog class="modal" open><div class="modal-box"><h2 class="modal-title">Delete?</h2><p id="text">It is gone for good.</p>
      <div class="modal-actions"><button type="button" class="btn">Cancel</button></div></div></dialog>`,
    inside: [".modal-title", "#text"],
    between: ["#text", ".modal-actions"],
  },
  {
    name: "the buttons of a toolbar group, and the next group",
    html: `<div class="toolbar" role="toolbar" aria-label="Text"><div role="group" aria-label="Style"><button type="button" class="btn" id="b">B</button>
      <button type="button" class="btn" id="i">I</button></div><div role="group" aria-label="Line"><button type="button" class="btn" id="u">U</button></div></div>`,
    inside: ["#b", "#i"],
    between: ["#i", "#u"],
    axis: "inline",
  },
  {
    name: "the title and lead of a hero, and its buttons",
    html: `<section class="hero"><div class="hero-content"><h1 class="hero-title">Notes</h1><p class="hero-lead">For teams.</p>
      <div class="hero-actions"><a class="btn btn-primary" href="#a">Start</a></div></div></section>`,
    inside: [".hero-title", ".hero-lead"],
    between: [".hero-lead", ".hero-actions"],
  },
  {
    name: "the lines of an event, and the next event",
    html: `<ol class="timeline"><li><time datetime="2026-07-02">July 2</time><strong>Shared</strong></li>
      <li><time datetime="2026-07-03" id="later">July 3</time><strong id="review">In review</strong></li></ol>`,
    inside: ["#later", "#review"],
    between: ["strong:not([id])", "#later"],
  },
  {
    name: "the title of a sidebar section with its items, and the section above",
    html: `<nav class="sidebar" aria-label="Main"><ul class="sidebar-menu" id="first"><li><a class="sidebar-item" href="#a"><span class="sidebar-label">Home</span></a></li></ul>
      <h2 class="sidebar-title">Team</h2><ul class="sidebar-menu" id="second"><li><a class="sidebar-item" href="#b"><span class="sidebar-label">People</span></a></li></ul></nav>`,
    inside: [".sidebar-title", "#second"],
    between: ["#first", ".sidebar-title"],
  },
];

/** Ends the movement a dialog opens with. Firefox starts it between two measurements, so they would not match. */
const atRest = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    await new Promise((done) => requestAnimationFrame(done));
    for (const animation of document.getAnimations()) animation.finish();
  });

/** The empty space from the end of one thing to the start of the next. */
const space = (page: Page, [from, to]: readonly [string, string], axis: Group["axis"]): Promise<number> =>
  page.evaluate(
    ([from, to, axis]) => {
      const box = (selector: string): DOMRect => {
        const found = document.querySelectorAll(selector);
        if (found.length !== 1) throw new Error(`${String(found.length)} of ${selector}`);
        return found[0]!.getBoundingClientRect();
      };
      return axis === "inline" ? box(to).left - box(from).right : box(to).top - box(from).bottom;
    },
    [from, to, axis] as const,
  );

for (const look of LOOKS) {
  test(`${look}: the space around a group is at least twice the space inside it`, async ({ page }) => {
    await show(page, look, "");
    for (const density of ["compact", "regular", "roomy"])
      for (const group of GROUPS) {
        await page.evaluate(
          ([html, density]) => {
            document.documentElement.setAttribute("data-density", density);
            document.body.innerHTML = html;
          },
          [group.html, density] as const,
        );
        await atRest(page);
        const inside = await space(page, group.inside, group.axis);
        const between = await space(page, group.between, group.axis);
        expect.soft(inside, `${group.name}, ${density}: they don't touch`).toBeGreaterThan(0);
        expect.soft(between, `${group.name}, ${density}`).toBeGreaterThanOrEqual(inside * 2 - 0.5);
      }
  });
}

const LINES = `<ol class="steps" aria-label="Checkout"><li aria-current="step" id="step">Cart</li><li>Pay</li></ol>
  <ol class="timeline"><li id="event"><strong>Shared</strong></li><li aria-current="time"><strong>In review</strong></li></ol>
  <ul class="tree tree-lines" aria-label="Project"><li><details open><summary class="tree-item">src</summary>
    <ul id="branch"><li><a class="tree-item" href="#main">main.ts</a></li></ul></details></li></ul>
  <ul class="list"><li><button type="button" class="list-item" id="row">One</button></li><li><button type="button" class="list-item">Two</button></li></ul>
  <ul class="menu"><li><a class="menu-item" href="#a">A</a></li><li role="separator" id="rule"></li><li><a class="menu-item" href="#b">B</a></li></ul>
  <div class="toolbar" role="toolbar" aria-label="Text"><button type="button" class="btn">B</button>
    <div role="separator" aria-orientation="vertical" id="part"></div><button type="button" class="btn">I</button></div>`;

for (const look of LOOKS)
  for (const theme of ["light", "dark"])
    test(`${look}: lines that do one job look the same, ${theme}`, async ({ page }) => {
      await show(page, look, LINES, { "data-theme": theme });
      const lines = await page.evaluate(() => {
        const style = (id: string, pseudo?: string): CSSStyleDeclaration =>
          getComputedStyle(document.getElementById(id)!, pseudo);
        const token = (name: string): string => {
          const probe = document.body.appendChild(document.createElement("i"));
          probe.style.color = `var(${name})`;
          const color = getComputedStyle(probe).color;
          probe.remove();
          return color;
        };
        return {
          connectors: {
            steps: [style("step", "::after").backgroundColor, style("step", "::after").height],
            timeline: [style("event", "::after").backgroundColor, style("event", "::after").width],
            tree: [style("branch").borderInlineStartColor, style("branch").borderInlineStartWidth],
          },
          connector: token("--ab-connector-color"),
          separators: {
            list: style("row", "::after").borderBlockEndColor,
            menu: style("rule").borderBlockStartColor,
            toolbar: style("part").borderInlineStartColor,
          },
          separator: token("--ab-color-separator"),
        };
      });
      const joined = [lines.connector, "2px"];
      expect(lines.connectors).toEqual({ steps: joined, timeline: joined, tree: joined });
      expect(lines.separators).toEqual({ list: lines.separator, menu: lines.separator, toolbar: lines.separator });
      // A connector is not a separator: it joins things, so it is easier to see.
      expect(lines.connector).not.toBe(lines.separator);
    });

for (const look of LOOKS)
  test(`${look}: a field that is only read lies flat inside a dashed line`, async ({ page }) => {
    const fields = (id: string, more: string): string =>
      `<input class="input" id="input-${id}" value="Sara" aria-label="Name" ${more}>
       <textarea class="textarea" id="textarea-${id}" aria-label="Note" ${more}>Hello</textarea>`;
    await show(page, look, fields("read", "readonly") + fields("write", ""));
    for (const kind of ["input", "textarea"]) {
      const read = page.locator(`#${kind}-read`);
      await expect(read).toHaveCSS("border-top-style", "dashed");
      await expect(page.locator(`#${kind}-write`)).toHaveCSS("border-top-style", "solid");
      // No groove, no rim, no light: nothing says "type here".
      const shadow = await read.evaluate((element) => getComputedStyle(element).boxShadow);
      expect(shadow === "none" || /^rgba\(0, 0, 0, 0\)/.test(shadow), shadow).toBe(true);
    }
  });

// Room inside a field: whatever stands in it (a button, a chip, a swatch, the keys of a stepper) keeps the field's inset
// from its edges and its line, the tight gap or 15% of the field's height in a field too short for it. Checked in every
// field look and size, in Standard and in Skeuo, whose keys and buttons are the tallest.
const FIELD_SHEETS = ["input-group", "stepper", "search", "color-field", "combobox"].map(
  (name) => `/packages/css/dist/components/${name}.css`,
);
const FIELD_LOOKS = ["box", "filled", "outline", "underline", "ghost", "solo", "solo-filled", "solo-inverted"];
const FIELD_SIZES = ["xs", "sm", "md", "lg", "xl"];
const ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" /></svg>`;
const insideFields = (size: string): string => `
  <div class="input input-group input-${size}"><input aria-label="Find" value="Shiraz" /><button type="button" class="input-action" aria-label="Pick">${ICON}</button><button type="button" class="btn">Go</button></div>
  <div class="stepper stepper-${size}"><button type="button" class="stepper-button" tabindex="-1" aria-label="Less">−</button><input class="stepper-input" type="number" value="72" aria-label="Weight" /><span class="stepper-unit">kg</span><button type="button" class="stepper-button" tabindex="-1" aria-label="More">+</button></div>
  <div class="color-field color-field-${size}"><input class="color-field-swatch" type="color" value="#30d158" aria-label="Pick a color" /><input class="color-field-code" value="#30D158" aria-label="Color code" /></div>
  <form class="search search-${size}" role="search"><input class="search-input" type="search" value="Orders" aria-label="Search" /><button type="reset" class="search-clear" aria-label="Clear">${ICON}</button></form>
  <div class="combobox"><select class="input input-${size}" multiple aria-label="People"><option selected>Mina</option><option selected>Reza</option><option>Sara</option></select></div>`;
const ITEMS = [
  ".input-group > .btn",
  ".input-action",
  ".stepper-button",
  ".color-field-swatch",
  ".search-clear",
  ".combobox-chip",
].join(", ");

for (const look of ["standard", "skeuo"].filter((each) => LOOKS.includes(each)))
  test(`${look}: what stands inside a field keeps clear of its edges and its line`, async ({ page }) => {
    await open(page, [...sheets(look), ...FIELD_SHEETS]);
    await page.evaluate(
      ([look, html]) => {
        document.documentElement.setAttribute("data-style", look);
        document.body.innerHTML = html;
      },
      [
        look,
        FIELD_LOOKS.map(
          (each) =>
            `<div class="stack field-${each}" data-look="${each}">${FIELD_SIZES.map(insideFields).join("")}</div>`,
        ).join(""),
      ] as const,
    );
    await page.evaluate(async () => {
      const { combobox } = await import("@abgin/ui/combobox");
      for (const element of document.querySelectorAll<HTMLElement>(".combobox")) combobox.mount(element);
    });
    await expect(page.locator(".combobox-chip").first()).toBeVisible();
    await atRest(page);
    const tight = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement("i"));
      probe.style.cssText = "display: block; inline-size: var(--ab-gap-tight)";
      const width = probe.getBoundingClientRect().width;
      probe.remove();
      return width;
    });
    const touching = await page.evaluate(
      ([items, tight]) => {
        const found: string[] = [];
        const inner = (element: Element): DOMRect => {
          const box = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          // A transparent border is room around what it paints, as the small buttons of a group have.
          const clear = (side: string): number =>
            style.getPropertyValue(`border-${side}-color`) === "rgba(0, 0, 0, 0)"
              ? parseFloat(style.getPropertyValue(`border-${side}-width`))
              : 0;
          return new DOMRect(
            box.left + clear("left"),
            box.top + clear("top"),
            box.width - clear("left") - clear("right"),
            box.height - clear("top") - clear("bottom"),
          );
        };
        for (const item of document.querySelectorAll(items)) {
          const field = item.parentElement!;
          const box = field.getBoundingClientRect();
          const edge = getComputedStyle(field).borderTopWidth;
          // A border is drawn in whole pixels, so the room may come out a part of a pixel smaller.
          const inset = Math.floor(Math.min(tight, Math.max(box.height, 24) * 0.15)) - 0.25;
          const own = inner(item);
          const gaps = {
            top: own.top - box.top - parseFloat(edge),
            bottom: box.bottom - parseFloat(edge) - own.bottom,
            start: own.left - box.left - parseFloat(edge),
            end: box.right - parseFloat(edge) - own.right,
          };
          const short = Object.entries(gaps).filter(([, gap]) => gap < inset);
          if (short.length)
            found.push(
              `${item.closest("[data-look]")!.getAttribute("data-look")} ${field.className} > ${item.className}: ${short.map(([side, gap]) => `${side} ${gap.toFixed(1)}`).join(", ")} (needs ${inset.toFixed(1)})`,
            );
        }
        return found;
      },
      [ITEMS, tight] as const,
    );
    expect(touching).toEqual([]);
  });

/** The areas of the page as it is now that have more than one main action, and how many main actions there are. */
const mainActions = (page: Page): Promise<{ all: number; double: string[] }> =>
  page.evaluate(
    ([areas, main]) => {
      const counts = new Map<Element, string[]>();
      let all = 0;
      // Templates hold the parts a script adds later.
      const roots = [document, ...[...document.querySelectorAll("template")].map((template) => template.content)];
      for (const root of roots)
        for (const button of root.querySelectorAll(main)) {
          all++;
          const area = button.parentElement?.closest(areas);
          if (area) counts.set(area, [...(counts.get(area) ?? []), button.textContent.trim()]);
        }
      return {
        all,
        double: [...counts]
          .filter(([, names]) => names.length > 1)
          .map(([area, names]) => `${area.id || area.className}: ${names.join(", ")}`),
      };
    },
    [AREAS, MAIN] as const,
  );

// The pages people copy from, as they are written: every dialog and sheet is in the markup.
test("no dialog, sheet, card or bar in the examples has two main actions", async ({ page }) => {
  const folder = join(ROOT, "examples", "documentation");
  let all = 0;
  for (const name of readdirSync(folder).filter((file) => file.endsWith(".html"))) {
    await page.setContent(readFileSync(join(folder, name), "utf8").replace(/<(script|link)\b[^]*?>/g, ""));
    const found = await mainActions(page);
    expect.soft(found.double, name).toEqual([]);
    all += found.all;
  }
  expect(all, "there are main actions to count").toBeGreaterThan(20);
});

/** The red buttons in a dialog that are filled: there Delete is red words on a soft fill, btn-soft btn-error. */
const filledRed = (page: Page): Promise<string[]> =>
  page.evaluate((main) => {
    const roots = [document, ...[...document.querySelectorAll("template")].map((template) => template.content)];
    return roots.flatMap((root) =>
      [...root.querySelectorAll(`dialog .btn-error${main.slice(main.indexOf(":not("))}`)].map(
        (button) => `${button.closest("dialog")?.id ?? "dialog"}: ${button.textContent.trim()}`,
      ),
    );
  }, MAIN);

// In a dialog the red action, such as Delete, is never the filled main button (COMPONENT_STANDARD.md, 2.10).
test("a red action in a dialog of the examples is red words on a soft fill", async ({ page }) => {
  const folder = join(ROOT, "examples", "documentation");
  for (const name of readdirSync(folder).filter((file) => file.endsWith(".html"))) {
    await page.setContent(readFileSync(join(folder, name), "utf8").replace(/<(script|link)\b[^]*?>/g, ""));
    expect.soft(await filledRed(page), name).toEqual([]);
  }
});

// The starters, with what their scripts add.
for (const name of ["sample-app", "dashboard", "landing"])
  test(`${name}: no area has two main actions once it runs`, async ({ page }) => {
    await page.goto(`/tests/browser/.generated/${name}.html`);
    await page.locator("html[data-ready]").waitFor({ state: "attached" });
    const found = await mainActions(page);
    expect(found.double).toEqual([]);
    expect(found.all).toBeGreaterThan(0);
    expect(await filledRed(page)).toEqual([]);
  });
