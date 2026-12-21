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
const LOOKS = ["standard", "glass", ...styles];
/** Components that come as stylesheets of their own, not in abgin.css. */
const OPTIONAL = ["hero", "list", "sidebar", "stack", "steps", "timeline", "toolbar", "tree"].flatMap((name) =>
  [`components/${name}.css`, `glass/${name}.css`].filter((file) =>
    existsSync(join(ROOT, "packages", "css", "dist", file)),
  ),
);
const sheets = (look: string): string[] => [
  CSS.all,
  ...OPTIONAL.map((file) => `/packages/css/dist/${file}`),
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
    [{ "data-design": look, ...attributes }, html] as const,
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

// The starters, with what their scripts add.
for (const name of ["sample-app", "dashboard", "landing"])
  test(`${name}: no area has two main actions once it runs`, async ({ page }) => {
    await page.goto(`/tests/browser/.generated/${name}.html`);
    await page.locator("html[data-ready]").waitFor({ state: "attached" });
    const found = await mainActions(page);
    expect(found.double).toEqual([]);
    expect(found.all).toBeGreaterThan(0);
  });
