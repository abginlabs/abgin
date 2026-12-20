# Plan: moving the four new styles into @abgin/styles

Status: agreed on 2026-12-20. This file is the working plan for the move. It goes away, or turns into release notes, once
the move is done.

## What was decided

- Neumorphism, Clay, Jelly and Skeuo leave the playground for one new package, `@abgin/styles`. They ship as a
  preview in 0.3: usable, but their details may still change.
- Glass stays in `@abgin/css`, and its GPU engine stays in `@abgin/glass`.
- The docs tell two kinds of language apart. A **pack** is tokens only: it sets the surface slots, adds no rule for a
  single component, and anyone can write one (PACKS.md). A **style** may restyle components. In return it has a
  conformance test and a size limit: about 17 KB of compressed CSS for each style.
- Tile, the button bead, knob and `range-vertical` are core components in `@abgin/css`, not part of any style.
- Jelly's opaque mode uses the same switch as Glass: `data-transparency="reduced"`. `data-jelly` is gone, not kept
  as an alias: only the gallery used it, and its `"transparent"` let a page undo the person's ask for less
  transparency, which the framework never allows (pages can only reduce).
- The Nunito font that Clay and Jelly use becomes a file you add yourself. Without it the styles fall back to the
  system's rounded font.
- Clay's pictures stay in the docs and the examples. They don't go in the package.
- The website stays as it is until the owner talks about it.

## The package

```
packages/styles/
  package.json          @abgin/styles, version as the other packages, "preview" in its description
  README.md
  src/shared/           the code every style shares: light, drag stretch, badge counts, DOM helpers, clean.css
  src/<style>/          <style>.css, patches/*.css, engine.ts, <style>.json (the same manifest format as a pack)
  src/fonts/            nunito.css (the @font-face rule), the woff2 file and its licence
  scripts/build.ts      copies and checks the CSS, writes styles.json and one all-in-one file per style
```

What people import:

| Import | What it is |
|---|---|
| `@abgin/styles/<style>.css` | The whole style: its base and every patch, in one file |
| `@abgin/styles/<style>/base.css`, `@abgin/styles/<style>/<component>.css` | The pieces, for builds that pick components |
| `@abgin/styles/<style>/engine` | The optional script: light, drag stretch, wobble. The CSS works without it |
| `@abgin/styles/fonts/nunito.css` | The optional font for Clay and Jelly |
| `@abgin/styles/styles.json` | Every style as a pack manifest, for `selectCss` and for tools |

## Wiring

- `selectCss` gets the styles through its existing pack format. `styles.json` names its files by full import path
  (`@abgin/styles/clay/base.css`), and `importCss` writes such a path as it is. An app passes the manifest's designs
  to a new `designs` option. Nothing changes for apps that don't use styles.
- Tailwind and the one-file `abgin` build get a style only if the wiring is small and clean. Otherwise the docs show
  the one `@import` line and the one engine import, and the wiring waits for a later release.
  - Done that way. Tailwind would have to turn each style into its own rule objects, with the class prefix the styles
    don't support yet; STYLES.md instead shows the `@import` after the plugin, with Abgin's layer put between
    Tailwind's components and utilities. That recipe was compiled with Tailwind and checked in Chrome: Clay draws the
    button, and `bg-red-500` and `rounded-none` still win over it. `start()` of `@abgin/abgin` would need the
    package to depend on `@abgin/styles`; a page imports the style's engine itself.

## Order of the work

One commit for each step, all on `new-styles`. Nothing is pushed until the owner says so.

1. This plan.
2. The package skeleton: the shared code, the build, the size entries, the `selectCss` option, the lockfile entry,
   and the conformance test. No style in it yet.
3. Neumorphism moves in. The gallery reads it from the package, its test runs, and its size is checked.
4. Clay, the same way. Its pictures move to the docs and examples, and the font becomes opt-in.
5. Jelly, the same way, with its opaque mode on `data-transparency`.
6. Skeuo, the same way.
7. Docs: PACKS.md says what a pack is and what a style is, a new STYLES.md guide covers the four styles with the
   preview label, and DESIGN_LANGUAGES.md lists them.
8. Tests for the new core parts: knob, tile, button bead, `range-vertical`, segmented widths, palette scroll and
   `data-shortcut="none"`, Escape in dialogs, hover colour. Only those files run, in Chrome.
9. Sizes: trim what can be trimmed. No budget is raised without the owner. What is still over gets listed with its
   size, its budget and the reason.

## What each style's test checks

- Every rule sits in `@layer abgin.design` and is scoped to the style's own `[data-design]` region.
- A Standard or Glass region inside the style gets none of its slots. (The style's colors and component rules still
  reach it: a known limit, written in STYLES.md.)
- Text stays readable (4.5:1) on every surface in light and dark.
- Surfaces are opaque with reduced transparency, and there is no backdrop in forced colors.
- Focus stays visible on a text field and a button.
- The manifest lists only components that exist, and every patch file is there.
- The whole style is no more than about 17 KB compressed.

## Not in this move

- Firefox and Safari runs. They come later, as agreed.
- Any change to the website.
- A theme builder for the styles.
