// The markup of the component playground (examples/documentation/src/catalog/playground-specimens.ts). The browser
// tests show each component and check it; these check what can be checked without a browser: every component has its
// markup, and the markup uses classes, icons, and ids that exist, without inline styles or scripts, the way the docs
// website accepts example pages.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SPECIMENS } from "../../examples/documentation/src/catalog/playground-specimens.ts";

const root = new URL("../../", import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), "utf8");
const registry = JSON.parse(read("packages/css/dist/components.json")) as {
  components: { name: string; base: string; optional: boolean; modifiers: { layout: string[]; own: string[] } }[];
};
const manifest = JSON.parse(read("packages/css/dist/classes.json")) as {
  components: Record<string, { classes: string[] }>;
  utilities: string[];
};
const known = new Set([...Object.values(manifest.components).flatMap((c) => c.classes), ...manifest.utilities]);
const icons = new Set(
  Array.from(read("examples/documentation/src/catalog/icons.ts").matchAll(/^ {2}"?([a-z-]+)"?: \{$/gm), (m) => m[1]),
);

describe("the component playground", () => {
  it("has markup for every component, and for nothing else", () => {
    expect(Object.keys(SPECIMENS).sort()).toEqual(registry.components.map((c) => c.name).sort());
  });

  it("draws every component: its page has the stylesheet of each optional one", () => {
    const page = read("examples/documentation/playground-stage.html");
    const missing = registry.components.filter((c) => c.optional && !page.includes(`/components/${c.name}.css`));
    expect(missing.map((c) => c.name)).toEqual([]);
  });

  for (const component of registry.components) {
    const specimen = SPECIMENS[component.name]!;
    it(`${component.name}: uses classes, icons, and ids that exist`, () => {
      const html = specimen.html;
      expect(html, "the component itself").toMatch(new RegExp(`class="(?:[^"]* )?${component.base}(?: [^"]*)?"`));
      for (const [, list = ""] of html.matchAll(/\sclass="([^"]*)"/g))
        for (const name of list.split(/\s+/)) expect(known.has(name), name).toBe(true);
      for (const [, name] of html.matchAll(/data-icon="([^"]+)"/g)) expect(icons.has(name), name).toBe(true);
      const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (m) => m[1]);
      expect(new Set(ids).size, "unique ids").toBe(ids.length);
      for (const [, list = ""] of html.matchAll(
        /\s(?:for|list|aria-describedby|aria-labelledby|aria-controls|popovertarget|commandfor|data-context-menu)="([^"]+)"/g,
      ))
        for (const id of list.split(/\s+/)) expect(ids, id).toContain(id);
      for (const [, href] of html.matchAll(/\shref="#([^"]+)"/g)) expect(ids, href).toContain(href);
    });

    it(`${component.name}: has no inline styles, scripts, or pictures of its own`, () => {
      expect(specimen.html).not.toMatch(/\sstyle=|\son[a-z]+=|<svg|<script|<iframe|<img|\saction=/);
    });

    it(`${component.name}: offers only options the component has`, () => {
      const own = [...component.modifiers.layout, ...component.modifiers.own];
      for (const option of specimen.options ?? []) expect(own, option).toContain(option);
    });
  }
});
