import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { buildCss, classesIn, LAYERS, SEMANTIC_ROLES, type BuildOutput } from "../scripts/build.ts";
import { composite, contrast, mixOklab, oklchToSrgb, type Oklch, type Rgb } from "../scripts/color.ts";
import {
  classesOf,
  expand,
  SIZES,
  validate,
  VARIANTS,
  type Component,
  type Exceptions,
  type PublishedComponent,
} from "../scripts/components.ts";
import { prefixCss } from "../scripts/prefix.ts";
import { withGlass, type WithGlass } from "./with-glass.ts";
import { CONTAINER_SLOTS, CONTROL_SLOTS, ITEM_SLOTS, MOTION_SLOTS, PART_SLOTS, PART_TOKENS } from "./contract.ts";

/** A transition through a private motion value that a style may give (the Look Contract), `var(--ab-private-…-motion, …)`:
    the Standard one it falls back to. What a style gives is checked with the motion tests. */
const standardMotion = (value: string): string =>
  value.trim().replace(/^var\(--ab-private-[a-z-]*motion[a-z-]*,\s*([\s\S]*)\)$/, "$1");
import type { ColorValue } from "../scripts/tokens.ts";
import type { ClassManifest } from "../src/select.ts";

/** The required component catalog (COMPONENT_STANDARD.md section 13). */
const REQUIRED = [
  "accordion",
  "alert",
  "badge",
  "breadcrumbs",
  "button",
  "card",
  "checkbox",
  "divider",
  "drawer",
  "dropdown",
  "field",
  "input",
  "join",
  "link",
  "menu",
  "modal",
  "navbar",
  "pagination",
  "popover",
  "progress",
  "radio",
  "range",
  "select",
  "spinner",
  "table",
  "tabs",
  "textarea",
  "toast",
  "toggle",
  "toolbar",
  "tooltip",
];
const OPTIONAL = [
  "app-icon",
  "appbar",
  "avatar",
  "beads",
  "button-extra",
  "calendar",
  "carousel",
  "chart",
  "chat",
  "chip",
  "code",
  "code-entry",
  "color-field",
  "color-well",
  "combobox",
  "command",
  "compare",
  "composer",
  "context-menu",
  "countdown",
  "cropper",
  "cutout",
  "data-table",
  "date-field",
  "display-text",
  "dock",
  "empty-state",
  "fab",
  "fab-openings",
  "file-input",
  "file-tabs",
  "fog",
  "footer",
  "gallery",
  "handwriting",
  "hero",
  "icon",
  "icon-grid",
  "indicator",
  "input-group",
  "kbd",
  "knob",
  "list",
  "loader",
  "look-switch",
  "masonry",
  "menubar",
  "meter",
  "mockup",
  "navbar-mega",
  "page-control",
  "picker",
  "rating",
  "refresh",
  "screen",
  "search",
  "segmented",
  "sheet",
  "shell",
  "sidebar",
  "skeleton",
  "sortable",
  "spinner-kinds",
  "split",
  "stack",
  "stat",
  "status",
  "status-motion",
  "stepper",
  "steps",
  "swap",
  "swipe",
  "tabbar",
  "tile",
  "timeline",
  "to-top",
  "toc",
  "tour",
  "tree",
  "voice",
  "window-bar",
];
const IMPLEMENTED = [...REQUIRED, ...OPTIONAL].sort();

let out: WithGlass;
/** Glass's patch of a component, if Glass has one. */
let glassOf: (c: PublishedComponent) => string | null;
let components: PublishedComponent[];
let manifest: ClassManifest;
beforeAll(() => {
  out = withGlass(buildCss());
  glassOf = (c) => out.glass.patches?.[c.name] ?? null;
  components = (JSON.parse(file("components.json")) as { components: PublishedComponent[] }).components;
  manifest = JSON.parse(file("classes.json")) as ClassManifest;
});
const file = (name: string): string => {
  const code = out.files.get(name);
  if (code === undefined) throw new Error(`missing ${name}`);
  return code;
};
const classes = (c: PublishedComponent): string[] => {
  const m = c.modifiers;
  const words = [
    ...c.parts,
    ...(m.color ? SEMANTIC_ROLES : []),
    ...m.size,
    ...m.variant,
    ...m.shape,
    ...m.layout,
    ...m.own,
  ];
  return [c.base, ...c.classes, ...words.map((word) => `${c.base}-${word}`)].sort();
};

describe("the component registry (D-88)", () => {
  it("has every Required component, each with its own entry point", () => {
    const required = components.filter((c) => !c.optional);
    expect(required.map((c) => c.name)).toEqual(REQUIRED);
    for (const c of required) {
      expect(out.files.has(c.css), c.name).toBe(true);
      expect(file("standard.css"), c.name).toContain(`.${c.base}`);
    }
  });

  it("ships implemented optional components as selective stylesheets", () => {
    const optional = components.filter((c) => c.optional);
    const defaults = ["standard.css", "abgin.css", "glass.css"].map(
      (bundle) => [bundle, classesIn(file(bundle))] as const,
    );
    expect(optional.map((c) => c.name)).toEqual(OPTIONAL);
    // Components it places inside itself, whose classes it only names (AGENTS.md, components inside components).
    const named: Readonly<Record<string, string[]>> = {
      "app-icon": ["dock-item", "icon", "popover"],
      "button-extra": ["indicator-item", "kbd"],
      calendar: ["card", "date-field-panel", "drawer", "dropdown-menu", "modal-box", "popover", "sheet"],
      combobox: ["avatar", "btn"],
      command: ["kbd"],
      composer: ["segmented"],
      dock: ["app-icon"],
      "file-input": ["btn", "progress"],
      "icon-grid": ["app-icon", "app-icon-face", "app-icon-folder", "app-icon-group", "app-icon-panel"],
      "input-group": ["progress"],
      kbd: ["menu-item"],
      list: ["swipe"],
      "look-switch": ["segmented"],
      screen: ["card", "drawer", "dropdown-menu", "list", "modal-box", "popover", "sheet"],
      tabbar: ["indicator-item"],
      toast: ["btn"],
      "window-bar": ["drawer", "modal-body", "modal-box", "sheet"],
    };
    for (const c of optional) {
      const declared = classes(c);
      expect(
        classesIn(file(c.css)).filter((cls) => !(named[c.name] ?? []).includes(cls)),
        c.name,
      ).toEqual(declared);
      for (const [bundle, combined] of defaults)
        for (const cls of declared) expect(combined, bundle).not.toContain(cls);
      // An opt-in surface brings its own glass stylesheet, with the surface rules the bundled glass base has for the others.
      // Display text is no surface, but its letters turn into glass; nor is a knob, but its cap turns into a lens. A
      // calendar and a tree on the page itself get the opaque fill of a region in glass. Buttons in a field get a fill that shows
      // on it. The looks of a field (field.css) turn the solo ones into slabs of glass. A swap is no surface either, but
      // in glass a band of light crosses it as it turns on. The handle of a compare is a button that lies on a picture, so
      // it keeps its glass inside glass. The frame of a mockup is a pane of glass when it is of the page's own material.
      // The faces of app icons are small panes of CSS glass, and host no layer of the engine.
      // In pure glass (D-132) a chip is a capsule of glass and a list a pane of it, and the initials of an avatar sit on a
      // disc of glass. Keys, code, the numbers of a countdown, a file field, a meter, a stat, steps, and tiles are glass
      // of their own there too. The buttons of a window bar take their glass off.
      if (
        [
          "app-icon",
          "avatar",
          "calendar",
          "chat",
          "chip",
          "code",
          "code-entry",
          "compare",
          "composer",
          "countdown",
          "data-table",
          "display-text",
          "dock",
          "field",
          "file-input",
          "input-group",
          "kbd",
          "knob",
          "list",
          "meter",
          "mockup",
          "rating",
          "screen",
          "stat",
          "status",
          "steps",
          "swap",
          "tile",
          "tree",
          "window-bar",
        ].includes(c.name)
      )
        expect(glassOf(c), c.name).toBe(`glass/${c.name}.css`);
      else if (c.surfaces.length === 0) expect(glassOf(c), c.name).toBeNull();
      else {
        const glass = file(glassOf(c) ?? "");
        for (const s of c.surfaces) {
          const escaped = s.selector.replace(/[.-]/g, "\\$&");
          expect(glass, c.name).toMatch(
            new RegExp(String.raw`:where\((?:${escaped}|:is\([^)]*${escaped}(?=[,)])[^)]*\)):not\(\[data-surface\]\)`),
          );
          expect(file("glass/base.css"), c.name).not.toContain(s.selector);
        }
        expect(glass, c.name).toContain("--ab-private-in-glass: var(--ab-private-parent-glass)");
        expect(glass, c.name).toContain("--ab-private-gw:");
      }
    }
  });

  it("publishes what the stylesheets define: components.json and classes.json agree for every component", () => {
    expect(Object.keys(manifest.components)).toEqual(IMPLEMENTED);
    for (const c of components) expect(manifest.components[c.name]?.classes, c.name).toEqual(classes(c));
  });

  it("gives a glass file to surfaces only, to the group whose corners glass rules reset, to display text, the knob, the swap's light, the handle of a compare, the frame of a mockup, the buttons in a field, the list of a select, the groups that get a region, and what pure glass turns into glass", () => {
    const withGlass = components.filter((c) => glassOf(c) !== null).map((c) => c.name);
    expect(withGlass).toEqual([
      "accordion",
      "alert",
      "app-icon",
      "appbar",
      "avatar",
      "badge",
      "button",
      "calendar",
      "card",
      "chat",
      "checkbox",
      "chip",
      "code",
      "code-entry",
      "color-field",
      "combobox",
      "command",
      "compare",
      "composer",
      "context-menu",
      "countdown",
      "data-table",
      "date-field",
      "display-text",
      "dock",
      "drawer",
      "dropdown",
      "field",
      "file-input",
      "input",
      "input-group",
      "join",
      "kbd",
      "knob",
      "list",
      "menu",
      "meter",
      "mockup",
      "modal",
      "navbar",
      "pagination",
      "popover",
      "progress",
      "radio",
      "range",
      "rating",
      "screen",
      "search",
      "segmented",
      "select",
      "sheet",
      "sidebar",
      "sortable",
      "stat",
      "status",
      "stepper",
      "steps",
      "swap",
      "tabbar",
      "table",
      "tabs",
      "textarea",
      "tile",
      "toast",
      "toggle",
      "toolbar",
      "tooltip",
      "tour",
      "tree",
      "window-bar",
    ]);
    for (const c of components)
      if (c.surfaces.some((s) => s.role !== "container")) expect(glassOf(c), c.name).toBe(`glass/${c.name}.css`);
  });

  it("marks children of every material-hosting surface, with or without a prefix", () => {
    const glass = file("glass/base.css");
    for (const prefix of ["", "ab-"]) {
      const css = prefix ? prefixCss(glass, prefix) : glass;
      const selector = css.match(
        /^\s*([^\n]+ > \*) \{\n\s*--ab-private-in-glass: var\(--ab-private-parent-glass\);/m,
      )?.[1];
      expect(selector, prefix).toBeDefined();
      const surfaces = components
        .filter((component) => !component.optional)
        .flatMap((component) => component.surfaces)
        .filter((surface) => surface.role !== "container" && surface.layer !== false)
        .map((surface) => prefix + surface.selector.slice(1))
        .sort();
      expect(classesIn(`${selector ?? ""} { color: red; }`), prefix).toEqual(surfaces);
      const attribute = `data-${prefix}surface`;
      expect(selector).toContain(`:not([${attribute}])`);
      for (const role of ["bar", "control", "overlay"]) expect(selector).toContain(`[${attribute}="${role}"]`);
      expect(selector).not.toContain(`[${attribute}="container"]`);
    }
  });

  it("writes every word in the text font of the theme", () => {
    const folder = new URL("../src/components/", import.meta.url);
    const bare = readdirSync(folder)
      .filter((file) => file.endsWith(".css"))
      .filter((file) =>
        /(?<!--ab-theme-font-text,\s*)var\(--ab-font-sans\)/.test(readFileSync(new URL(file, folder), "utf8")),
      );
    expect(bare, "write var(--ab-theme-font-text, var(--ab-font-sans))").toEqual([]);
  });

  it("has one class for both designs", () => {
    const all = Object.values(manifest.components).flatMap((c) => c.classes);
    expect(all.filter((c) => /glass|standard/.test(c))).toEqual([]);
  });

  it("has the shared modifier families the standard lists for each component, in the shared vocabulary", () => {
    const standard = readFileSync(new URL("../../../docs/spec/COMPONENT_STANDARD.md", import.meta.url), "utf8");
    for (const c of components) {
      const row = standard
        .split("\n")
        .map((line) => line.split("|").map((cell) => cell.trim()))
        .find(
          (cells) =>
            cells.length === 9 &&
            cells[2]?.startsWith(`\`${c.base}\``) &&
            cells[7] === (c.optional ? "Implemented optional" : "Required"),
        );
      expect(row, c.name).toBeDefined();
      const listed = row?.[6] === "none" ? [] : (row?.[6] ?? "").split(/,\s*/);
      const m = c.modifiers;
      const has = [
        ...(m.color ? ["color"] : []),
        ...(m.size.length ? ["size"] : []),
        ...(m.variant.length ? ["variant"] : []),
        ...(m.shape.length ? ["shape"] : []),
        ...(m.layout.length ? ["layout"] : []),
      ];
      expect(has, c.name).toEqual(listed);
      if (m.size.length) expect(m.size, c.name).toEqual(SIZES);
      // The parts of the standard's table are the parts of the registry; a class of its own is documented there, too.
      for (const cls of row?.[2]?.match(/`([a-z-]+)`/g) ?? []) expect(classes(c), c.name).toContain(cls.slice(1, -1));
    }
  });

  it("says which components need JavaScript, as the standard does, and which module has it", () => {
    const standard = readFileSync(new URL("../../../docs/spec/COMPONENT_STANDARD.md", import.meta.url), "utf8");
    const ui = JSON.parse(readFileSync(new URL("../../ui/package.json", import.meta.url), "utf8")) as {
      exports: Record<string, unknown>;
    };
    // The one script outside @abgin/ui: the look switcher's names the styles, which no behavior of @abgin/ui may know
    // (LOOK_CONTRACT.md section 7), so it is in @abgin/styles. Any other component's script is in @abgin/ui.
    const OUTSIDE_UI: Readonly<Record<string, readonly [module: string, entry: string, script: string]>> = {
      "look-switch": ["@abgin/styles/look", "./look", "startLook"],
    };
    const styles = JSON.parse(readFileSync(new URL("../../styles/package.json", import.meta.url), "utf8")) as {
      exports: Record<string, { default?: string }>;
    };
    const tick = "`";
    for (const c of components) {
      const cell = standard
        .split("\n")
        .map((line) => line.split("|").map((text) => text.trim()))
        .find(
          (cells) =>
            cells.length === 9 &&
            cells[2]?.startsWith(tick + c.base + tick) &&
            cells[7] === (c.optional ? "Implemented optional" : "Required"),
        )?.[4];
      const expected = cell === "None" ? "none" : /^Required(?! for)/.test(cell ?? "") ? "required" : "optional";
      expect(c.javascript, c.name).toBe(expected);
      expect(c.module === null, c.name).toBe(expected === "none");
      const outside = OUTSIDE_UI[c.name];
      if (c.module === null) expect(outside, c.name).toBeUndefined();
      else if (!outside) expect(Object.keys(ui.exports), c.name).toContain(c.module.replace("@abgin/ui/", "./"));
      else {
        const [module, entry, script] = outside;
        expect(c.module, c.name).toBe(module);
        // The module is published, and its file really exports the script.
        const file = styles.exports[entry]?.default;
        expect(file, c.name).toBeDefined();
        const code = readFileSync(new URL(`../../styles/${file ?? ""}`, import.meta.url), "utf8");
        expect(code, c.name).toMatch(new RegExp(String.raw`export (?:async )?function ${script}\b`));
      }
    }
  });

  it("names the components a behavior creates markup for", () => {
    expect(components.filter((c) => c.requires.length).map((c) => [c.name, c.requires])).toEqual([
      ["button-extra", ["indicator", "kbd"]],
      ["calendar", ["button"]],
      ["chart", ["tooltip"]],
      ["combobox", ["avatar", "button", "chip", "input"]],
      ["command", ["kbd"]],
      ["compare", ["button"]],
      ["composer", ["chip", "progress"]],
      ["cropper", ["button", "range", "segmented", "modal"]],
      ["data-table", ["menu", "skeleton"]],
      ["date-field", ["button", "calendar", "input"]],
      ["dock", ["button", "toolbar"]],
      ["file-input", ["button", "progress"]],
      ["file-tabs", ["sortable", "tabs"]],
      ["gallery", ["badge", "button"]],
      ["icon-grid", ["app-icon"]],
      ["input-group", ["progress"]],
      ["menubar", ["button", "dropdown", "menu"]],
      ["sidebar", ["tooltip"]],
      ["tabbar", ["indicator"]],
      ["to-top", ["button"]],
      ["toast", ["button"]],
      ["tour", ["button"]],
      ["voice", ["button", "status"]],
      ["window-bar", ["button"]],
    ]);
    expect(manifest.components["toast"]?.requires).toEqual(["button"]);
  });

  it("orders variants like the standard", () => {
    for (const c of components)
      expect(c.modifiers.variant, c.name).toEqual(VARIANTS.filter((v) => c.modifiers.variant.includes(v)));
  });

  it("gives every component the colors and all five sizes, or a written reason", () => {
    for (const family of ["color", "size"] as const)
      for (const c of components) {
        const takes = family === "color" ? c.modifiers.color : c.modifiers.size.length === SIZES.length;
        const answers = [takes, c.exceptions[family] !== undefined];
        expect(answers.filter(Boolean), `${c.name}: ${family}`).toHaveLength(1);
      }
  });

  it("names the default color of every component with colors, and the stylesheet uses it", () => {
    for (const c of components) {
      if (!c.modifiers.color) {
        expect(c.defaults.color, c.name).toBeUndefined();
        continue;
      }
      // The base rule comes before the generated color rules.
      const css = file(c.css);
      const base = css.slice(0, css.indexOf(`.${c.base}-primary`));
      const used = SEMANTIC_ROLES.filter(
        (role) =>
          base.includes(`--ab-${c.base}-color: var(--ab-color-${role})`) ||
          base.includes(`var(--ab-${c.base}-color, var(--ab-color-${role}))`) ||
          // A control's fill: its color, then the fill a style gives every control (the Look Contract), then the default.
          base.includes(`var(--ab-${c.base}-color, var(--ab-control-fill, var(--ab-color-${role})))`),
      );
      expect(used, c.name).toEqual(c.defaults.color === "none" ? [] : [c.defaults.color]);
    }
  });

  it("writes every default color and every reason into the standard, word for word", () => {
    const standard = readFileSync(new URL("../../../docs/spec/COMPONENT_STANDARD.md", import.meta.url), "utf8");
    const section = (from: string, to: string): string[][] =>
      standard
        .slice(standard.indexOf(from), standard.indexOf(to))
        .split("\n")
        .filter((line) => line.startsWith("| ") && !line.startsWith("|---"))
        .map((line) =>
          line
            .split("|")
            .slice(1, -1)
            .map((cell) => cell.trim()),
        );
    const defaults = new Map(
      section("### 2.1", "### 2.2").flatMap(([color = "", names = ""]) =>
        names.split(", ").map((name) => [name, color.replaceAll("`", "")] as const),
      ),
    );
    const reasons = new Map(section("### 2.8", "## 3.").map(([name = "", ...cells]) => [name, cells] as const));
    for (const c of components) {
      expect(defaults.get(c.name), c.name).toBe(c.defaults.color);
      const cells = reasons.get(c.name);
      if (!c.exceptions.color && !c.exceptions.size) expect(cells, c.name).toBeUndefined();
      else expect(cells, c.name).toEqual((["color", "size"] as const).map((family) => c.exceptions[family] ?? "Yes"));
    }
  });
});

describe("the documentation (docs/components)", () => {
  const page = (name: string): string =>
    readFileSync(new URL(`../../../docs/components/${name}.md`, import.meta.url), "utf8");
  /** The names in the first column of every table that begins with "Class". */
  const tabled = (text: string): Set<string> =>
    new Set(
      [...text.matchAll(/^\| Class +\|.*\n\|[-| ]+\n((?:\|.*\n?)*)/gm)].flatMap(([, rows = ""]) =>
        rows
          .split("\n")
          .flatMap((row) => [...(row.split("|")[1] ?? "").matchAll(/`([^`]+)`/g)].map(([, name = ""]) => name)),
      ),
    );

  it("has a page for every component, with every class of it and what Required components document", () => {
    const index = page("README");
    for (const c of components) {
      const text = page(c.name);
      // In a table of classes, not only in a sentence: the website reads these tables.
      expect(
        classes(c).filter((cls) => !tabled(text).has(cls)),
        `${c.name}: classes missing in its tables`,
      ).toEqual([]);
      for (const section of ["## Classes", "## Accessibility", "## Direction", "## Standard and glass", "```html"])
        expect(text, `${c.name}: ${section}`).toContain(section);
      // Where it fits, before anything else: a web designer can tell a phone-only pattern at a glance.
      expect(text.split("\n\n").slice(0, 4).join("\n\n"), `${c.name}: screen note`).toMatch(
        /^\*\*(Any screen|Best on phones)\b/m,
      );
      expect(index, c.name).toContain(`(${c.name}.md)`);
      expect(text, `${c.name}: playground`).toContain(
        `(../../examples/documentation/playground.html?component=${c.name})`,
      );
    }
  });

  it("lists every public token of a component in a table on its page, with its default and what it changes", () => {
    const api = JSON.parse(readFileSync(new URL("../../../docs/public-api.json", import.meta.url), "utf8")) as {
      customProperties: string[];
    };
    for (const c of components) {
      const prefixes = [...new Set([c.base, c.name])].map((word) => `--ab-${word}-`);
      // The tokens of code-entry start with --ab-code- too: they belong on its own page, not on the page of code.
      const longer = components
        .filter((other) => prefixes.some((prefix) => `--ab-${other.name}-`.startsWith(prefix)) && other !== c)
        .map((other) => `--ab-${other.name}-`);
      const rows = page(c.name)
        .split("\n")
        .filter((line) => line.startsWith("| `--ab-"))
        .map((line) =>
          line
            .split("|")
            .slice(1, -1)
            .map((cell) => cell.trim()),
        );
      const tokens = api.customProperties.filter(
        (p) => prefixes.some((prefix) => p.startsWith(prefix)) && !longer.some((prefix) => p.startsWith(prefix)),
      );
      for (const token of tokens) {
        const row = rows.find(([names = ""]) => names.split(", ").includes(`\`${token}\``));
        expect(row, `${c.name}: ${token}`).toBeDefined();
        expect(
          row?.filter((cell) => cell !== ""),
          `${c.name}: ${token}`,
        ).toHaveLength(3);
      }
    }
  });

  it("says what to do and what not to do with every component, in pairs", () => {
    for (const c of components) {
      const section = /^## Do and don't\n\n\| Do \| Don't \|\n\|---\|---\|\n((?:\|.*\|\n)+)/m.exec(page(c.name));
      expect(section, c.name).not.toBeNull();
      const rows = (section?.[1] ?? "").trim().split("\n");
      expect(rows.length, c.name).toBeGreaterThanOrEqual(2);
      for (const row of rows) {
        const cells = row
          .split("|")
          .slice(1, -1)
          .map((cell) => cell.trim());
        expect(cells.filter(Boolean), `${c.name}: ${row}`).toHaveLength(2);
      }
    }
  });

  it("tells how every component moves, in a table (COMPONENT_STANDARD.md section 5.1)", () => {
    for (const name of IMPLEMENTED)
      expect(page(name), name).toMatch(/^## How it moves\n\n\| Moment \| What you see \|$/m);
  });

  it("uses classes that exist, in all examples", () => {
    const known = new Set([...Object.values(manifest.components).flatMap((c) => c.classes), ...manifest.utilities]);
    for (const name of IMPLEMENTED)
      for (const [, list = ""] of page(name).matchAll(/class="([^"]+)"/g))
        for (const cls of list.split(/\s+/)) expect(known.has(cls), `${name}: ${cls}`).toBe(true);
  });

  it("references ids that exist, in all examples", () => {
    for (const name of IMPLEMENTED)
      for (const [, example = ""] of page(name).matchAll(/```html\n([\s\S]*?)```/g)) {
        const ids = [...example.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
        for (const [, list = ""] of example.matchAll(
          /(?:\sfor|aria-describedby|aria-labelledby|aria-controls|popovertarget|commandfor)="([^"]+)"/g,
        ))
          for (const id of list.split(/\s+/)) expect(ids, `${name}: ${id}`).toContain(id);
      }
  });
});

describe("metadata validation", () => {
  const meta = (over: Partial<Component>): Component => ({
    name: "thing",
    base: "thing",
    category: "data",
    native: "<div>",
    surfaces: [],
    ...over,
  });
  it("accepts the shared vocabularies", () => {
    expect(() => {
      validate(
        meta({
          color: ["ink"],
          modifiers: { color: true, size: ["sm"], variant: ["soft"], own: ["tall"] },
          defaults: { color: "primary" },
          parts: ["title"],
        }),
        "thing.json",
      );
    }).not.toThrow();
  });
  it.each<[string, Partial<Component>]>([
    ["is not in the size vocabulary", { modifiers: { size: ["small"] } }],
    ["is not in the variant vocabulary", { modifiers: { variant: ["flat"] } }],
    ["is a reserved modifier", { parts: ["primary"] }],
    ["is a reserved modifier", { modifiers: { own: ["error"] } }],
    ["disagree", { modifiers: { color: true } }],
    ["`scale` without sizes", { scale: ["height"] }],
    ["unknown category", { category: "other" as "data" }],
    ["is not a class of thing", { surfaces: [{ selector: ".card", role: "control" }] }],
    ["surface selector must be one class", { surfaces: [{ selector: ".thing .x", role: "control" }] }],
    ["invalid base class", { base: "Thing" }],
    ["`javascript` without a module", { javascript: "required" }],
    ["names its default color", { color: ["ink"], modifiers: { color: true } }],
    ["a default color without colors", { defaults: { color: "primary" } }],
    ["unknown default color", { color: ["ink"], modifiers: { color: true }, defaults: { color: "brand" as "none" } }],
    [
      "which the component takes",
      { modifiers: { size: SIZES }, exceptions: { size: "Bars have one height, as on iOS." } },
    ],
    ["the color exception needs a reason", { exceptions: { color: "No." } }],
    ["no exception is possible", { exceptions: { variant: "Variants are optional anyway." } as Exceptions }],
  ])("rejects what the grammar does not have: %s", (message, over) => {
    expect(() => {
      validate(meta(over), "thing.json");
    }).toThrow(message);
  });

  it("expands the rules a component declares, and only those", () => {
    const button = meta({
      base: "thing",
      color: ["content", "ink"],
      scale: ["height"],
      modifiers: { color: true, size: SIZES },
    });
    const css = expand("/* @colors */ /* @sizes */ /* @include part */", button, () => ".NAME-x { color: red }");
    expect(css).toContain(".thing-warning {\n  --ab-thing-color: var(--ab-color-warning);");
    expect(css).toContain("--ab-thing-content: var(--ab-color-warning-content);");
    expect(css).toContain("--ab-private-thing-ink: var(--ab-private-ink-warning);");
    expect(css).toContain(".thing-xs {\n  --ab-thing-height: var(--ab-control-height-xs);\n}");
    expect(css).toContain(".thing-x { color: red }");
    expect(css).not.toContain("--ab-thing-padding");
    expect(css).not.toContain("vivid");
    expect(classesOf(button)).toHaveLength(1 + SEMANTIC_ROLES.length + SIZES.length);
  });
});

describe("component stylesheets", () => {
  const names = (css: string, pattern: RegExp): Set<string> =>
    new Set([...css.matchAll(pattern)].map((m) => m[1] ?? ""));
  const declared = (css: string): Set<string> => names(css, /(?<![\w-])(--ab-[a-z0-9-]+)\s*:/g);
  /** Custom properties read without a fallback. */
  const needed = (css: string): Set<string> => names(css, /var\((--ab-[a-z0-9-]+)\)/g);

  it("depend on tokens and base styles only: each is complete without any other component", () => {
    const shared = new Set([...declared(file("tokens.css")), ...declared(file("base.css"))]);
    for (const name of IMPLEMENTED) {
      const css = file(`components/${name}.css`);
      const own = declared(css);
      const missing = [...needed(css)].filter(
        (p) =>
          !own.has(p) &&
          !shared.has(p) &&
          ![CONTROL_SLOTS, CONTAINER_SLOTS, ITEM_SLOTS, PART_SLOTS].some((slots) => slots.has(p)) &&
          // A panel's own face, which a style may give it (shared/panel.css).
          p !== `--ab-${name.replace(/-(list|menu|panel)$/, "")}-face`,
      );
      // A value that is meant to be invalid until a modifier sets it is declared as `initial` by its component. The
      // slots of the Look Contract (contract.ts) are unset until a style fills them in, and each one unset is Standard.
      expect(missing, name).toEqual([]);
      expect(css.startsWith(LAYERS), name).toBe(true);
    }
  });

  it("glass files depend on tokens, the glass base, and their own component only", () => {
    const shared = new Set([
      ...declared(file("tokens.css")),
      ...declared(file("base.css")),
      ...declared(file("glass/base.css")),
      ...names(file("glass/base.css"), /@property (--ab-[a-z0-9-]+)/g),
    ]);
    for (const c of components) {
      if (glassOf(c) === null) continue;
      const css = file(glassOf(c) ?? "");
      const own = new Set([...declared(css), ...declared(file(c.css))]);
      expect(
        [...needed(css)].filter((p) => !own.has(p) && !shared.has(p)),
        c.name,
      ).toEqual([]);
    }
  });

  it("are free of glass, of !important, and of physical directions", () => {
    const withStateMix = new Set(["button", "tabs"]);
    // Every field lights up from the point it was touched (shared/field-look.css): the light is a number, and so are its
    // states (focus, hover, an error), which move instead of its colors, so a change of theme changes them at once. The
    // group opens the gap in its edge and draws its check mark the same way, and runs a light along the line while it works.
    const withFieldLight = new Set(["color-field", "file-input", "input", "search", "select", "stepper", "textarea"]);
    // A sliding selection animates its two edges and its press (shared/slide.css).
    const withSlide = new Set(["segmented", "tabbar"]);
    // A moving screen changes its progress in every frame; it does not inherit, so nothing inside the screen restyles.
    // A meter's ring turns its value into a number that can animate; it does not inherit either.
    for (const name of IMPLEMENTED) {
      const css = file(`components/${name}.css`);
      expect(css, name).not.toMatch(
        /backdrop-filter(?!:\s*var\(--ab-surface-[a-z]+-backdrop,\s*\))|--ab-private-glass|--ab-private-in-glass|data-material/,
      );
      expect(names(css, /@property\s+(--[\w-]+)\s*\{/g), name).toEqual(
        new Set([
          ...(withStateMix.has(name) ? ["--ab-private-state-mix"] : []),
          ...(withFieldLight.has(name)
            ? ["on", "hover", "wrong", "light"].map((state) => `--ab-private-field-${state}`)
            : []),
          ...(name === "input-group"
            ? ["--ab-private-field-run", "--ab-private-input-drawn", "--ab-private-field-gap"]
            : []),
          ...(name === "tabs"
            ? ["lead-start", "lead-end", "tail-start", "tail-end"].map((e) => `--ab-private-tabs-${e}`)
            : []),
          ...(withSlide.has(name) ? ["lead", "tail", "held"].map((edge) => `--ab-private-${name}-${edge}`) : []),
          ...(name === "screen" ? ["--ab-private-screen-progress"] : []),
          // Without its script, an icon of a dock grows as a number moves; it does not inherit.
          ...(name === "dock" ? ["--ab-private-dock-near"] : []),
          // Where the browser's view timelines say the thumb is, and from which end; they do not inherit.
          ...(name === "range" ? ["share", "turned", "left"].map((e) => `--ab-private-range-${e}`) : []),
          // One pixel of the device as it is drawn. A length, so the scale can be worked out from it.
          ...(name === "mockup" ? ["--ab-private-mockup-px"] : []),
          ...(name === "meter" ? ["--ab-meter-value"] : []),
          // How far the page is read, on the drawing alone, and whether the button is there, which changes twice.
          ...(name === "to-top"
            ? ["--ab-private-to-top-value", "--ab-private-to-top-percent", "--ab-to-top-after"]
            : []),
          // How much of the page has come, the same as a whole number for the counter, and the hole that opens.
          ...(name === "loader"
            ? ["--ab-loader-value", "--ab-private-loader-percent", "--ab-private-loader-hole"]
            : []),
          ...(name === "button" ? PART_TOKENS : []),
        ]),
      );
      expect(css, name).not.toMatch(/!important/);
      expect(css, name).not.toMatch(
        /(?:^|[\s;{])(?:margin|padding|border)-(?:left|right)|[\s;{](?:left|right)\s*:|text-align:\s*(?:left|right)/,
      );
      // Everything is in the layer of components, so application styles win without specificity.
      const outside = css
        .slice(LAYERS.length)
        .replace(/@layer abgin\.components \{[\s\S]*\n\}/, "")
        .replace(/\/\*[\s\S]*?\*\//g, "");
      expect(outside.trim(), name).toBe("");
    }
  });

  it("take a prefix: every class is renamed, and nothing else", () => {
    for (const c of components) {
      const prefixed = prefixCss(file(c.css), "ab-");
      const found = classesIn(prefixed);
      expect(
        found.filter((name) => !name.startsWith("ab-")),
        c.name,
      ).toEqual([]);
      expect(found.map((name) => name.slice(3)).sort(), c.name).toEqual(classesIn(file(c.css)));
      expect(declared(prefixed), c.name).toEqual(declared(file(c.css)));
    }
  });

  it("stop their animations and transitions with reduced motion: every duration has the motion scale", () => {
    for (const name of [
      ...IMPLEMENTED.map((n) => `components/${n}.css`),
      ...components.flatMap((c) => glassOf(c) ?? []),
    ]) {
      const css = file(name);
      for (const [, value = ""] of css.matchAll(/[\s;{]transition:\s*([^;}]+)/g))
        if (value.trim() !== "none")
          for (const part of standardMotion(value).split(/,(?![^(]*\))/))
            expect(part, name).toContain("--ab-motion-scale");
    }
    // Looping animations: the rotation of busy indicators loses its angle, and the piece of a progress bar without a
    // value its way along the bar (the browser test checks that it stays in the middle).
    expect(file("base.css")).toMatch(/@keyframes ab-spin[\s\S]*--ab-motion-scale/);
    expect(file("components/progress.css")).toMatch(/--ab-private-progress-away:[^;]*--ab-motion-scale/);
    expect(file("components/progress.css")).toMatch(/--ab-private-progress-past:[^;]*--ab-motion-scale/);
  });
});

describe("semantic colors as text (D-89)", () => {
  const base = (theme: BuildOutput["model"]["themes"][number], path: string): Oklch => {
    const v = theme.tokens.get(path)?.value as ColorValue;
    return { l: v.components[0], c: v.components[1], h: v.components[2], alpha: v.alpha ?? 1 };
  };
  const rgb = (c: Oklch): Rgb => oklchToSrgb(c).rgb;
  const softMix = (): number => out.model.system.get("state.soft-mix")?.value as number;

  it("keeps 4.5:1 on every base color and on its soft fill, also hovered", () => {
    for (const theme of out.model.themes) {
      const content = base(theme, "color.base-content");
      for (const role of SEMANTIC_ROLES) {
        const color = base(theme, `color.${role}`);
        const text = mixOklab(content, color, theme.ink[role]);
        const softFill = mixOklab(role === "neutral" ? text : color, base(theme, "color.base-100"), softMix());
        const fills = ["color.base-100", "color.base-200", "color.base-300"].map((p) => base(theme, p));
        for (const fill of [...fills, softFill])
          expect(contrast(rgb(text), rgb(fill)), `${theme.name} ${role}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("keeps 4.5:1 on surfaces with text of any kind, over black and over white", () => {
    for (const theme of out.model.themes) {
      const content = base(theme, "color.base-content");
      const page = base(theme, "color.base-100");
      const tint = rgb(base(theme, "material.tint"));
      const worst = (text: Oklch): number =>
        Math.min(...[0, 1].map((v) => contrast(rgb(text), composite(tint, theme.floors.text, [v, v, v]))));
      for (const role of SEMANTIC_ROLES) {
        const text = mixOklab(content, base(theme, `color.${role}`), theme.glass.ink[role]);
        expect(worst(text), `${theme.name} ${role}`).toBeGreaterThanOrEqual(4.5);
        expect(theme.glass.ink[role]).toBeGreaterThanOrEqual(theme.ink[role]);
      }
      expect(worst(mixOklab(content, page, theme.glass.muted)), `${theme.name} muted`).toBeGreaterThanOrEqual(4.5);
      expect(worst(mixOklab(content, page, theme.glass.border)), `${theme.name} border`).toBeGreaterThanOrEqual(3);
      expect(theme.floors.soft).toBeGreaterThanOrEqual(theme.floors.text);
      expect(theme.floors.text).toBeGreaterThan(theme.floors.neutral);
    }
  });
});

describe("motion (COMPONENT_STANDARD.md section 5.1)", () => {
  // Size and position may animate only where nothing around the element is pushed (rule 1). Each entry says why.
  const MOVES_LAYOUT: Readonly<Record<string, readonly string[]>> = {
    // Opening an answer is meant to move what is under it; it grows softly instead of jumping.
    "components/accordion.css": ["block-size", "content-visibility"],
    // The fill grows inside its track.
    "components/progress.css": ["inline-size"],
    // So does the value of a meter bar.
    "components/meter.css": ["inline-size"],
    // Its bars, dots and lines stand in a picture of a set height, and the parts of a split bar in its row.
    "components/chart.css": ["inset-block-end", "block-size", "inline-size", "d"],
    // The sheet floats above the page, and its height follows its detent.
    "components/sheet.css": ["block-size", "inset"],
    // Collapsing the sidebar is meant to widen the page.
    "components/sidebar.css": ["inline-size"],
    // The tab bar floats above the page and shrinks when it minimizes.
    "components/tabbar.css": ["block-size", "inline-size", "flex-grow", "min-block-size"],
    // The indicator floats over the tabs and glides to the selected one.
    "components/tabs.css": ["inset-block-start", "inset-inline-start", "inline-size", "block-size"],
    // The mark floats on the line beside the links and glides to the part that is read.
    "components/toc.css": ["inset-block"],
    // The thumb grows into a lens while you drag it (glass), inside the input, which clips it.
    "components/range.css": ["inline-size", "block-size", "margin-block-start"],
    // The mark under an icon turns from a dot into a line, in the empty strip below the names.
    "components/dock.css": ["inline-size"],
    // The knob stretches inside its track while you press it.
    "components/toggle.css": ["inline-size"],
  };
  const PAINT_ONLY = new Set([
    "transform",
    "translate",
    "scale",
    "rotate",
    "opacity",
    "color",
    "background-color",
    "border-color",
    "outline-color",
    "text-decoration-color",
    "text-shadow",
    "fill",
    "stroke",
    "box-shadow",
    "border-radius",
    "filter",
    "backdrop-filter",
    "display",
    "overlay",
    "visibility",
  ]);
  /** The parts of a comma-separated value, ignoring commas inside parentheses. */
  const parts = (value: string): string[] => {
    const out: string[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < value.length; i++) {
      const ch = value[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === "," && depth === 0) {
        out.push(value.slice(start, i).trim());
        start = i + 1;
      }
    }
    out.push(value.slice(start).trim());
    return out.filter(Boolean);
  };
  const stylesheets = (): [string, string][] =>
    [...out.files].filter(
      ([name]) => /^(components|glass)\/[a-z-]+\.css$/.test(name) || ["base.css", "utilities.css"].includes(name),
    );

  it("moves with transform and opacity, and animates size or position only where nothing is pushed", () => {
    for (const [name, css] of stylesheets())
      for (const [, value = ""] of css.matchAll(/(?<![\w-])transition(?:-property)?:\s*([^;]+);/g)) {
        if (value.trim() === "none") continue;
        for (const part of parts(standardMotion(value))) {
          const property = /^(calc|var)\(/.test(part) ? "all" : (part.split(/\s+/)[0] ?? "");
          if (property.startsWith("--") || PAINT_ONLY.has(property)) continue;
          expect(MOVES_LAYOUT[name] ?? [], `${name}: ${part}`).toContain(property);
        }
      }
  });

  it("takes a style's motion, given through a slot, from the motion tokens, scaled by the motion preference", () => {
    const time = /(?<![\w-])\d*\.?\d+m?s\b/;
    const curve = /(?<![\w-])(ease|ease-in|ease-out|ease-in-out|cubic-bezier\(|steps\()/;
    const root = new URL("../../styles/src/", import.meta.url);
    const styles = readdirSync(root, { withFileTypes: true })
      .filter(
        (entry) => entry.isDirectory() && readdirSync(new URL(`${entry.name}/`, root)).includes(`${entry.name}.css`),
      )
      .map((entry) => entry.name);
    expect(styles.length).toBeGreaterThan(0);
    let seen = 0;
    for (const style of styles) {
      const css = readFileSync(new URL(`${style}/${style}.css`, root), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      // A style's own value (--cl-…, --nm-…) stands for what it holds.
      const own = (value: string): string =>
        value.replace(
          /var\((--(?!ab-)[a-z]{2}-[a-z-]+)\)/g,
          (whole, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)?.[1] ?? whole,
        );
      for (const slot of MOTION_SLOTS)
        for (const [, value = ""] of css.matchAll(new RegExp(`${slot}:\\s*([^;]+);`, "g")))
          for (const part of parts(own(value))) {
            seen++;
            const property = part.split(/\s+/)[0] ?? "";
            expect(property.startsWith("--") || PAINT_ONLY.has(property), `${style}: ${part}`).toBe(true);
            expect(part, style).not.toMatch(time);
            expect(part, style).not.toMatch(curve);
            expect(part, style).toContain("var(--ab-motion-scale)");
          }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("takes every time and curve from the motion tokens, scaled by the motion preference", () => {
    const time = /(?<![\w-])\d*\.?\d+m?s\b/;
    const curve = /(?<![\w-])(ease|ease-in|ease-out|ease-in-out|cubic-bezier\(|steps\()/;
    for (const [name, css] of stylesheets()) {
      for (const [, value = ""] of css.matchAll(/(?<![\w-])transition:\s*([^;]+);/g)) {
        if (value.trim() === "none") continue;
        for (const part of parts(standardMotion(value))) {
          expect(part, name).not.toMatch(time);
          expect(part, name).not.toMatch(curve);
          expect(part, name).toContain("var(--ab-motion-scale)");
        }
      }
      for (const [, value = ""] of css.matchAll(/(?<![\w-])animation:\s*([^;]+);/g)) {
        expect(value, name).not.toMatch(time);
        expect(value, name).not.toMatch(curve);
        expect(value, name).toMatch(/var\(--ab-(duration|spring)-[a-z-]+\)/);
      }
    }
  });
});

describe("tokens instead of raw values (DESIGN_TOKENS.md)", () => {
  // Lengths and times written straight into a declaration, such as `padding: 0.375rem`, cannot be changed by a theme.
  // Component tokens (`--ab-sheet-inset: 0.75rem`) are fine: that is where a default belongs. raw-values.json holds what
  // each stylesheet has today; the numbers may only go down, so new raw values cannot creep in.
  const baseline = JSON.parse(readFileSync(new URL("raw-values.json", import.meta.url), "utf8")) as Record<
    string,
    number
  >;
  const count = (css: string): number => {
    let n = 0;
    for (const [, property = "", value = ""] of css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .matchAll(/(?<![\w-])([a-z-]+)\s*:\s*([^;{}]+);/g))
      if (!property.startsWith("--")) n += value.match(/(?<![\w.-])-?\d*\.?\d+(?:px|rem|em|ms|s)\b/g)?.length ?? 0;
    return n;
  };

  it("adds no raw lengths or times to any stylesheet", () => {
    // Glass's patches and includes are in @abgin/styles: their numbers are under glass/ and glass/shared/.
    const dirs: [string, URL][] = [
      ["components", new URL("../src/components/", import.meta.url)],
      ["shared", new URL("../src/shared/", import.meta.url)],
      ["glass", new URL("../../styles/src/glass/patches/", import.meta.url)],
      ["glass/shared", new URL("../../styles/src/glass/shared/", import.meta.url)],
    ];
    const files = dirs.flatMap(([dir, url]) =>
      readdirSync(url)
        .filter((name) => name.endsWith(".css"))
        .map((name): [string, URL] => [`${dir}/${name}`, new URL(name, url)]),
    );
    for (const [file, url] of files) {
      const now = count(readFileSync(url, "utf8"));
      const allowed = baseline[file] ?? 0;
      expect(now, `${file}: use a token instead of a raw value`).toBeLessThanOrEqual(allowed);
      expect(now, `${file}: fewer raw values, well done. Lower its number in raw-values.json`).toBe(allowed);
    }
  });
});
