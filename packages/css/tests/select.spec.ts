// Class discovery for production CSS (D-86): what every kind of source selects, what scanning cannot see, and how that is
// found. The manifest has invented components besides the real one, so selection is tested without the Phase 10 catalog.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bundleAsync } from "lightningcss";
import { beforeAll, describe, expect, it } from "vitest";
import { buildCss, classesIn, LAYERS } from "../scripts/build.ts";
import { prefixCss } from "../scripts/prefix.ts";
import { checkMarkup, importCss, selectCss, type ClassManifest, type SourceText } from "../src/select.ts";
import { withGlass, type WithGlass } from "./with-glass.ts";

const FIXTURES = fileURLToPath(new URL("./fixtures/sources/", import.meta.url));
const source = (name: string): SourceText => ({ name, text: readFileSync(join(FIXTURES, name), "utf8") });
const text = (t: string, name = "inline"): SourceText => ({ name, text: t });

const glass = (...names: string[]) => ({
  version: 1 as const,
  name: "glass",
  label: "Glass",
  css: "glass/base.css",
  patches: Object.fromEntries(names.map((n) => [n, `glass/${n}.css`])),
});
const manifest: ClassManifest = {
  version: 2,
  components: {
    button: { classes: ["btn", "btn-lg", "btn-primary", "btn-error"] },
    card: { classes: ["card", "card-body", "card-compact"] },
    modal: { classes: ["modal", "modal-box"] },
    toggle: { classes: ["toggle", "toggle-primary"] },
  },
  designs: { glass: glass("button", "card", "toggle") },
  utilities: ["visually-hidden", "skip-link"],
};
/** With Glass, as a page that sets it would get it: the sources of these tests don't set a style. */
const select = (sources: SourceText[], include: string[] = []) =>
  selectCss({ manifest, sources, include, languages: ["glass"] });

let out: WithGlass;
beforeAll(() => {
  out = withGlass(buildCss());
});
const built = (): ClassManifest => JSON.parse(out.files.get("classes.json") ?? "null") as ClassManifest;

describe("opt-in presentation components", () => {
  it.each(["code-inline", "code-block"])("selects Code from %s in default and prefixed markup", (root) => {
    for (const prefix of ["", "ab-"]) {
      const markup = [text(`<div class="${prefix}${root}">`)];
      const selected = selectCss({ manifest: built(), sources: markup, prefix, languages: [] });
      expect(selected.components).toEqual(["code"]);
      expect(selected.files).toEqual(["tokens.css", "base.css", "components/code.css"]);
      const code = out.files.get("components/code.css") ?? "";
      const css = prefix ? prefixCss(code, prefix) : code;
      expect(checkMarkup({ manifest: built(), markup, css, prefix })).toEqual([]);
    }
  });

  it("selects the keyboard-key stylesheet and leaves Prose to explicit imports", () => {
    const selected = selectCss({
      manifest: built(),
      sources: [text('<article class="prose"><kbd class="kbd kbd-sm">Ctrl</kbd></article>')],
      languages: [],
    });
    expect(selected.components).toEqual(["kbd"]);
    expect(selected.files).toEqual(["tokens.css", "base.css", "components/kbd.css"]);
    expect(selected.unknown).toEqual([]);
  });
});

it("selects native disclosure styles through Menu, with or without a prefix", () => {
  const manifest = built();
  const menu = out.files.get("components/menu.css") ?? "";
  const disclosure = /details\s*>\s*summary\.menu-item/;
  expect(menu).toMatch(disclosure);
  expect(menu).toContain("::-webkit-details-marker");

  for (const prefix of ["", "ab-"]) {
    const sources = [
      text(
        `<ul class="${prefix}menu"><li><details><summary class="${prefix}menu-item">Guides</summary></details></li></ul>`,
      ),
    ];
    const selected = selectCss({ manifest, sources, prefix, languages: [] });
    expect(selected.components).toEqual(["menu"]);
    expect(selected.files).toEqual(["tokens.css", "base.css", "components/menu.css"]);
    const css = prefix ? prefixCss(menu, prefix) : menu;
    expect(checkMarkup({ manifest, markup: sources, css, prefix })).toEqual([]);
    if (prefix) {
      expect(css).toMatch(/details\s*>\s*summary\.ab-menu-item/);
      expect(css).not.toMatch(disclosure);
    }
  }

  for (const name of ["base.css", "components/accordion.css", "components/button.css", "glass.css"])
    expect(out.files.get(name), name).not.toMatch(disclosure);
});

describe("source fixtures", () => {
  // Every file uses the button and the card in the way of its language, and nothing else.
  const files = readdirSync(FIXTURES).sort();
  it("cover HTML, Blade, Livewire, Django, JavaScript, TypeScript, JSX, TSX, and Vue", () => {
    expect(files).toEqual([
      "page.blade.php",
      "page.html",
      "page.js",
      "page.jsx",
      "page.ts",
      "page.tsx",
      "page.vue",
      "template.django.html",
      "wire-form.livewire.php",
    ]);
  });
  for (const file of files)
    it(`${file} selects exactly its components`, () => {
      const s = select([source(file)]);
      expect(s.components).toEqual(["button", "card"]);
      expect(s.classes).toContain("btn-primary");
      expect(s.files).toEqual([
        "tokens.css",
        "base.css",
        "components/button.css",
        "components/card.css",
        "glass/base.css",
        "glass/button.css",
        "glass/card.css",
      ]);
    });
});

describe("dynamic class names", () => {
  it("assembled modifiers select the whole component and are reported", () => {
    for (const t of [
      "`btn-${color}`",
      "'btn-' + color",
      '"btn-" . $color',
      "btn-{{ $color }}",
      'class="btn-{% if x %}primary{% endif %}"',
      ':class="`btn-${size}`"',
    ]) {
      const s = select([text(t, "view")]);
      expect(s.components, t).toEqual(["button"]);
      expect(s.dynamic, t).toEqual([{ token: "btn-", source: "view" }]);
    }
  });

  it("a whole name from elsewhere is not visible, and `include` adds it", () => {
    const view = text('<div class="{{ $post->css_class }}">');
    expect(select([view]).components).toEqual([]);
    expect(select([view], ["toggle"]).components).toEqual(["toggle"]);
    expect(select([view], ["modal-box"]).components).toEqual(["modal"]);
  });

  it("`include` accepts only what exists", () => {
    expect(() => select([], ["tooggle"])).toThrow(/"tooggle" is neither a component nor a class/);
    expect(() => select([], ["btn-purple"])).toThrow(RangeError);
  });

  it("names that look like a class of a component and are none are reported, not selected", () => {
    const s = select([text('<button class="btn btn-primry">', "a.html"), text("card-number", "b.ts")]);
    expect(s.components).toEqual(["button"]);
    expect(s.unknown).toEqual([
      { token: "btn-primry", source: "a.html" },
      { token: "card-number", source: "b.ts" },
    ]);
  });

  it("errs toward inclusion: a word in a comment counts", () => {
    expect(select([text("// opens the modal")]).components).toEqual(["modal"]);
    expect(select([text("cardinal, buttons, btnx, xbtn, data-btn")]).components).toEqual([]);
  });
});

describe("prefix", () => {
  const prefixed = (t: string, include: string[] = []) =>
    selectCss({ manifest, sources: [text(t)], prefix: "ab-", include });
  it("selects prefixed names only", () => {
    expect(prefixed('<button class="ab-btn ab-btn-primary">').components).toEqual(["button"]);
    expect(prefixed('<button class="btn btn-primary">, modal, card').components).toEqual([]);
    expect(prefixed("`ab-btn-${color}`").dynamic).toHaveLength(1);
  });
  it("accepts prefixed and plain names in `include`", () => {
    expect(prefixed("", ["ab-card-body"]).components).toEqual(["card"]);
    expect(prefixed("", ["card"]).components).toEqual(["card"]);
  });
});

describe("output", () => {
  it("leaves out glass on request, and utilities unless used", () => {
    const s = selectCss({ manifest, sources: [text("btn")], languages: [] });
    expect(s.files).toEqual(["tokens.css", "base.css", "components/button.css"]);
    expect(select([text("skip-link")]).files).toEqual(["tokens.css", "base.css", "utilities.css"]);
    expect(select([]).files).toEqual(["tokens.css", "base.css"]);
  });

  it("includes the components whose markup a behavior creates", () => {
    const withToast: ClassManifest = {
      ...manifest,
      components: {
        ...manifest.components,
        toast: { classes: ["toast", "toast-region"], requires: ["button"] },
      },
    };
    const s = selectCss({ manifest: withToast, sources: [text('import { createToaster } from "@abgin/ui/toast";')] });
    expect(s.components).toEqual(["button", "toast"]);
    expect(s.files).toContain("components/button.css");
  });

  it("adds the packs it is given, with their patches for the selected components only", () => {
    const two: ClassManifest = {
      ...manifest,
      designs: {
        ...manifest.designs,
        clay: { version: 1, name: "clay", label: "Clay", css: "clay.css", patches: { card: "clay/card.css" } },
      },
    };
    const files = (languages?: string[], markup = "btn card") =>
      selectCss({ manifest: two, sources: [text(markup)], ...(languages ? { languages } : {}) }).files;
    // Without `languages`, the packs the sources name as a style, and only those.
    expect(files().filter((f) => !f.startsWith("components/"))).toEqual(["tokens.css", "base.css"]);
    expect(
      files(undefined, '<main data-style="glass"><button class="btn"></button><div class="card" data-style="clay">'),
    ).toEqual(expect.arrayContaining(["glass/base.css", "glass/button.css", "clay.css", "clay/card.css"]));
    expect(files(["glass", "clay"])).toEqual(
      expect.arrayContaining(["glass/base.css", "glass/button.css", "clay.css", "clay/card.css"]),
    );
    expect(files(["clay"]).filter((f) => !f.startsWith("components/"))).toEqual([
      "tokens.css",
      "base.css",
      "clay.css",
      "clay/card.css",
    ]);
  });

  it("bakes one style in place of Standard with `fixed`, and changes nothing without it", () => {
    const clay = {
      version: 1 as const,
      name: "clay",
      label: "Clay",
      css: "@abgin/styles/clay/base.css",
      patches: { card: "@abgin/styles/clay/card.css" },
      fixed: { css: "@abgin/styles/clay/fixed/base.css", patches: { card: "@abgin/styles/clay/fixed/card.css" } },
    };
    const sources = [text('<div class="card"><button class="btn">')];
    const options = { manifest, sources, designs: { clay } };
    expect(selectCss({ ...options, fixed: "clay" }).files).toEqual([
      "tokens.css",
      "base.css",
      "components/button.css",
      "components/card.css",
      "@abgin/styles/clay/fixed/base.css",
      "@abgin/styles/clay/fixed/card.css",
    ]);
    expect(selectCss({ ...options, fixed: "clay", languages: ["clay"] }).styles).toEqual(["clay"]);
    expect(selectCss({ ...options, languages: ["clay"] }).files).toEqual([
      "tokens.css",
      "base.css",
      "components/button.css",
      "components/card.css",
      "@abgin/styles/clay/base.css",
      "@abgin/styles/clay/card.css",
    ]);
    expect(() => selectCss({ ...options, fixed: "clay", languages: ["glass"] })).toThrow(/has no other style/);
    expect(() => selectCss({ ...options, fixed: "glass" })).toThrow(/"glass" has no fixed build/);
  });

  it("adds the packs of another package, whose files are full import paths", () => {
    const designs = {
      clay: {
        version: 1 as const,
        name: "clay",
        label: "Clay",
        css: "@abgin/styles/clay/base.css",
        patches: { card: "@abgin/styles/clay/card.css", toggle: "@abgin/styles/clay/toggle.css" },
      },
    };
    const s = selectCss({ manifest, sources: [text("card")], designs, languages: ["clay"] });
    expect(s.files.filter((f) => !f.startsWith("components/"))).toEqual([
      "tokens.css",
      "base.css",
      "@abgin/styles/clay/base.css",
      "@abgin/styles/clay/card.css",
    ]);
    expect(importCss(s)).toContain(`@import "@abgin/styles/clay/card.css";\n`);
    expect(importCss(s)).toContain(`@import "@abgin/css/base.css";\n`);
    // Without `languages`, they come with the built-in ones when the sources name them.
    expect(
      selectCss({
        manifest,
        sources: [text('configure({ style: "clay" }); <div data-ab-style="glass" class="card">')],
        designs,
      }).files,
    ).toEqual(expect.arrayContaining(["glass/base.css", "@abgin/styles/clay/base.css"]));
  });

  it("finds the styles and the themes a page sets, in markup and in scripts", () => {
    const themed: ClassManifest = {
      ...manifest,
      themes: {
        sadaf: { label: "Sadaf", light: "sadaf-light", dark: "sadaf-dark", css: "themes/sadaf.css" },
        ocean: { label: "Ocean", light: "ocean-light", dark: "ocean-dark", css: "themes/ocean.css" },
      },
    };
    const found = (markup: string) => {
      const s = selectCss({ manifest: themed, sources: [text(markup)] });
      return { styles: s.styles, themes: s.themes, files: s.files };
    };
    expect(found('<div class="card" data-theme="ocean-dark">')).toEqual({
      styles: [],
      themes: ["ocean"],
      files: ["tokens.css", "base.css", "components/card.css", "themes/ocean.css"],
    });
    expect(found(`root.setAttribute("data-theme", "sadaf"); configure({ style: 'glass', theme: \`ocean\` });`)).toEqual(
      {
        styles: ["glass"],
        themes: ["sadaf", "ocean"],
        files: ["tokens.css", "base.css", "themes/sadaf.css", "themes/ocean.css"],
      },
    );
    // The built-in themes, a theme no one made, and a style attribute of CSS are no finds.
    expect(found('<p class="card" data-theme="dark" style="color: red" data-style="neon">').themes).toEqual([]);
    expect(found('<p data-theme="sunset">').themes).toEqual([]);
    // Named, they come whatever the sources say; unknown, they are refused.
    expect(selectCss({ manifest: themed, sources: [text("card")], themes: ["sadaf"] }).files.at(-1)).toBe(
      "themes/sadaf.css",
    );
    expect(() => selectCss({ manifest: themed, sources: [text("card")], themes: ["sunset"] })).toThrow(RangeError);
  });

  it("reports where a style or a theme is set from a value it can't read, and only there", () => {
    const unread = (markup: string) =>
      selectCss({ manifest, sources: [text(markup, "page")] }).unread.map((f) => f.token);
    expect(unread('<main data-style="{{ $style }}" data-theme="{{ $theme }}">')).toEqual([
      'data-style="{{ $style }}"',
      'data-theme="{{ $theme }}"',
    ]);
    expect(unread('<div :data-style="choice"></div><div data-ab-theme={mode}></div>')).toEqual([
      ':data-style="choice"',
      "data-ab-theme={mode}",
    ]);
    expect(
      unread(
        'root.setAttribute("data-theme", mode); root.dataset.style = picked; configure({ density: "compact", theme: saved });',
      ),
    ).toEqual([
      'setAttribute("data-theme", mode)',
      "dataset.style = picked",
      'configure({ density: "compact", theme: saved',
    ]);
    // Plain names are read; a style attribute of CSS is none of these.
    expect(
      unread(
        '<div data-style="clay" data-theme={"jelly"} style="color: red"></div> setAttribute("data-theme", "ocean"); dataset.theme = "dark"; configure({ style: "glass" }); if (el.dataset.style === x) {}',
      ),
    ).toEqual([]);
    const found = selectCss({ manifest, sources: [text('<p data-theme="<?= $t ?>">', "page.php")] }).unread;
    expect(found).toEqual([{ token: 'data-theme="<?= $t ?>"', source: "page.php" }]);
  });

  it("lists the ready-made themes of @abgin/css with their files", () => {
    const themes = built().themes ?? {};
    expect(Object.keys(themes)).toEqual(expect.arrayContaining(["sadaf", "nilufar", "simin"]));
    for (const [name, theme] of Object.entries(themes)) {
      expect(theme).toMatchObject({ light: `${name}-light`, dark: `${name}-dark`, css: `themes/${name}.css` });
      expect(out.files.has(theme.css)).toBe(true);
    }
  });

  it("refuses a pack it does not know, and Standard, which needs none", () => {
    for (const name of ["neon", "standard"])
      expect(() => selectCss({ manifest, sources: [text("btn")], languages: [name] })).toThrow(RangeError);
  });

  it("writes imports of public entry points", () => {
    expect(importCss(selectCss({ manifest, sources: [text("btn")], languages: [] }))).toBe(
      '@import "@abgin/css/tokens.css";\n@import "@abgin/css/base.css";\n@import "@abgin/css/components/button.css";\n',
    );
  });
});

describe("checkMarkup", () => {
  const css = ".btn{} .btn-primary:where(:hover){} @media print { .visually-hidden { color: red } }";
  const check = (markup: string, prefix = "") =>
    checkMarkup({
      manifest,
      css: prefix ? css.replace(/\.(?=[a-z])/g, `.${prefix}`) : css,
      markup: [text(markup, "page")],
      prefix,
    });
  it("finds classes that rendered pages use and the stylesheet does not define", () => {
    expect(check(`<a class="btn btn-lg app-link">x</a><p class='card'>modal</p><i class=toggle>`)).toEqual([
      { token: "btn-lg", source: "page" },
      { token: "card", source: "page" },
      { token: "toggle", source: "page" },
    ]);
  });
  it("accepts what is defined, the application's own classes, and ordinary words", () => {
    expect(check('<a class="btn btn-primary visually-hidden own">card, modal</a>')).toEqual([]);
  });
  it("follows the prefix", () => {
    expect(check('<a class="ab-btn ab-card card">', "ab-")).toEqual([{ token: "ab-card", source: "page" }]);
  });
});

describe("the real stylesheets", () => {
  it("the manifest lists every class of every entry point, and nothing else", () => {
    const m = built();
    expect(Object.keys(m.components)).toHaveLength(112);
    // The parts of an input group start with `input-`: input-addon, input-clear. The extras of a button start with `btn-`.
    const base: Readonly<Record<string, string>> = {
      button: "btn",
      "button-extra": "btn",
      "input-group": "input",
      "spinner-kinds": "spinner",
      "fab-openings": "fab",
      "status-motion": "status",
    };
    for (const [name, { classes }] of Object.entries(m.components)) {
      const defined = classesIn(out.files.get(`components/${name}.css`) ?? "");
      // A single tab of the tabs is a class of its own (COMPONENT_STANDARD.md section 13).
      const single: Readonly<Record<string, string>> = { tabs: "tab" };
      const own = defined.filter(
        (c) => c === (base[name] ?? name) || c === single[name] || c.startsWith(`${base[name] ?? name}-`),
      );
      // Classes of other components it only names: the buttons a group joins or an alert holds, a group in a field, and
      // the input that is a box around its control.
      // A component placed inside another is named there too: a spinner in a button, a key, an indicator, an avatar, a
      // progress (AGENTS.md, components inside components), and the parts a grouped screen or the look switcher sets.
      const named: Readonly<Record<string, string[]>> = {
        alert: ["btn"],
        breadcrumbs: ["btn"],
        button: ["spinner"],
        "app-icon": ["dock-item", "icon", "popover"],
        "button-extra": ["indicator-item", "kbd"],
        calendar: ["card", "date-field-panel", "drawer", "dropdown-menu", "modal-box", "popover", "sheet"],
        combobox: ["avatar", "btn"],
        command: ["kbd"],
        composer: ["segmented"],
        dock: ["app-icon"],
        field: ["input", "join"],
        "file-input": ["btn", "progress"],
        "icon-grid": ["app-icon", "app-icon-face", "app-icon-folder", "app-icon-group", "app-icon-panel"],
        "input-group": ["progress"],
        join: ["btn", "btn-outline", "input", "select"],
        kbd: ["menu-item"],
        list: ["swipe"],
        "look-switch": ["segmented"],
        menu: ["dropdown-menu"],
        screen: ["card", "drawer", "dropdown-menu", "list", "modal-box", "popover", "sheet"],
        tabbar: ["indicator-item"],
        toast: ["btn"],
        toolbar: ["join"],
        "window-bar": ["drawer", "modal-body", "modal-box", "sheet"],
      };
      expect(defined.filter((c) => !own.includes(c))).toEqual(named[name] ?? []);
      const patch = out.glass.patches?.[name];
      // The pane under a menu, a tree or a calendar leaves out a dropdown-menu, which is a panel already.
      const inGlass = (patch ? classesIn(out.files.get(patch) ?? "") : []).filter(
        (c) => c !== "dropdown-menu" || name === "dropdown",
      );
      expect([...new Set([...own, ...inGlass])].sort()).toEqual(classes);
    }
    expect(classesIn(out.files.get("utilities.css") ?? "")).toEqual(m.utilities);
    expect(m.components["button"]?.classes).toEqual(expect.arrayContaining(["btn", "btn-primary", "btn-xl"]));
  });

  it("a selection defines every class of its components and no class of others", async () => {
    const s = selectCss({
      manifest: built(),
      sources: [text('<button class="btn">')],
      designs: { glass: out.glass },
      languages: ["glass"],
    });
    const { code } = await bundleAsync({
      filename: "entry.css",
      resolver: {
        read: (file) => (file === "entry.css" ? importCss(s) : (out.files.get(file.replace("@abgin/css/", "")) ?? "")),
        resolve: (specifier) => specifier,
      },
    });
    const css = code.toString();
    const defined = classesIn(css);
    expect(defined).toEqual(expect.arrayContaining([...(built().components["button"]?.classes ?? [])]));
    // Others are named in lists of surfaces of the glass base only, where they set tokens of the material, and the
    // spinner a busy button may hold, which the button only sizes.
    const base = classesIn(out.files.get("glass/base.css") ?? "");
    expect(
      defined.filter((c) => !built().components["button"]?.classes.includes(c) && !base.includes(c) && c !== "spinner"),
    ).toEqual([]);
    expect(checkMarkup({ manifest: built(), css, markup: [text('<button class="btn btn-primary btn-xl">')] })).toEqual(
      [],
    );
    // Tokens and base rules come once.
    expect(css.split('--ab-prefix: ""')).toHaveLength(2);
    // The cascade layers first appear in their order, whatever the bundler made of the repeated order statements.
    const order = [
      ...new Set([...css.matchAll(/@layer ([^;{]+)[;{]/g)].flatMap(([, names]) => (names ?? "").trim().split(/,\s*/))),
    ];
    const expected = LAYERS.replace(/^@layer |;$/g, "").split(/,\s*/);
    expect(order.filter((name) => !expected.includes(name))).toEqual([]);
    expect(order).toEqual(expected.filter((name) => order.includes(name)));
  });

  it("works with prefixed stylesheets", () => {
    const css = prefixCss(`${out.files.get("tokens.css") ?? ""}${out.files.get("components/button.css") ?? ""}`, "ab-");
    const markup = [text('<button class="ab-btn ab-btn-primary ab-skip-link">', "page")];
    expect(checkMarkup({ manifest: built(), css, markup, prefix: "ab-" })).toEqual([
      { token: "ab-skip-link", source: "page" },
    ]);
  });
});
