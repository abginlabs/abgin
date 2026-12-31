# Instructions for AI agents

These rules are for every AI agent that writes or changes anything in this repository: a feature, a fix, a new style, or
a clean-up. Read [CONTRIBUTING.md](CONTRIBUTING.md) for the setup and the checks.

## How styles reach the components

Abgin is moving to one contract between the components and the styles: a component reads named slots, and a style
only fills them in. Read [the Look Contract](docs/LOOK_CONTRACT.md) before you add a component or a style, or change
how one looks. The owner approved it; until the move is done, parts of the code still work the old way.

## Adding or changing a component

Follow [adding or changing a component](docs/spec/COMPONENT_STANDARD.md#adding-or-changing-a-component), the steps in
order and which of them a check enforces. For a style, follow [writing a style](docs/WRITING_A_STYLE.md).

## Every component has its page

The website shows the pages in [docs/pages](docs/pages/README.md) and takes them from each release. So a page is part of
the work: when you add a component, or change what people write or see, you write or change its page in the same commit.
Read [how to write one](docs/pages/README.md#write-a-page) first; the rules there are the owner's.

1. Write `docs/pages/<name>.ts` like `button.ts`: one sentence, the samples, every class once, a few closed rows. Give a
   new one its place in `docs/pages/map.json`.
2. Keep it minimal and about the component. A sample holds the component alone, with real words, and one sentence at most.
3. Run `pnpm run docs:pages`. It gives a new or changed page its version; never write a number yourself.
4. Run `pnpm exec vitest run tests/unit/docs-pages.spec.ts`, and look at the page in all six styles, light and dark, wide
   and narrow.
5. Change `docs/components/<name>.md` too. The page shows; that document says everything.

A component without a page, a class that is missing on it, or a page with the wrong version fails CI.

People install one package, `@abgin/abgin` (D-145). So the documentation writes `@abgin/abgin/css/components/<name>.css` and
`import { <name> } from "@abgin/abgin"`. A new behavior needs its line in `packages/abgin/src/index.ts`; the build says so
when it is missing. Inside `packages/` the small packages import each other, as before.

## Every change has its line in the changelog

The changelog of the website comes from [docs/pages/releases](docs/pages/README.md#the-changelog). When people can
notice a change of a component, a style or a theme, add one short line about it to `docs/pages/releases/next.ts` in the
same commit, and write the file when it isn't there. Name every class, attribute, file or function that changed its name
under `renamed`. New components need no line. `pnpm run check:pages` fails when a component changed since the last release
and nobody wrote about it. Add the longer entry to `CHANGELOG.md` too, as before.

## Components inside components

When a component needs something Abgin already has, it uses that component: a `btn`, an `indicator-item`, a `kbd`, an
`avatar`, a `progress`. It may place it and size it, but it never draws its own. Where there is no element to use (the
ring of a busy button, drawn in its `::before`), it takes the drawing from one shared file in `packages/css/src/shared`,
as the field looks and the panel do. A component whose script writes another component lists it in `requires` in its
JSON. See [one main action](docs/spec/COMPONENT_STANDARD.md#210-one-main-action), point 7.

The shared drawings are the busy ring, the chevron that turns, the check, the cross, the clear mark, the arrow of a
change, the magnifier and the grabber of a sheet. `node tools/check-drawings.ts`, part of the lint, refuses a mark drawn
by hand in a component or a style: a picture in a `data:` URL, a shape cut with `polygon()`, a ring turned with
`ab-spin`, a chevron of two borders, a badge, key or dot painted as a pill. A drawing that truly belongs to its part
goes in `tools/drawing-exceptions.json` with the reason, as a color does in `tools/oklch-exceptions.json`.

## Adding a widget

A widget of `@abgin/widgets` is one stylesheet in `packages/widgets/src`, one description in `packages/widgets/about`,
and its pages, `docs/widgets/<name>.md` and `docs/pages/widget-<name>.ts`
([the three steps](docs/widgets/README.md#adding-one-to-the-package)). The build, the widgets page, the widget generator
and the browser tests find it by its description, so never name a single widget in their code. When a widget gets a new
setting, its description offers it in the same commit.

## Adding a taste

A taste of `@abgin/taste` is a folder in `packages/taste/tastes`: `taste.json`, its pictures as SVG, and a template, which
is an ordinary theme file. It has no code: the edge of a panel is grown (`"make": "plant"`, four greens and flowers), sewn
on (`"make": "lace"`, the thread, the ribbon and a `ground`), bound (`"make": "wreath"`, three greens, flowers and a `ground`), laid over
(`"make": "cloth"`, the cloth, its thread and a `ground`) or poured (`"make": "pour"`, the color on top and the one below; `"wet": true` for a liquid, and `ground` when the wall behind
it has colors of its own). Where a picture goes is decided once, for every taste, in
`packages/taste/src/dress.ts` and `places.css`, so never name a single taste there. The eight rules a taste keeps are in
[D-119](docs/DECISIONS.md). The drawings are our own, with no brand and no character in them.

## Colors are oklch()

Every color Abgin writes, keeps, makes, shows or exports is `oklch()`, in code, tokens, styles, theme files, the
playground, docs and examples: no hex, `rgb()`, `hsl()` or named colors. Keywords such as `transparent` and
`currentColor` stay; the few places that can't take `oklch()` are listed, with why, in `tools/oklch-exceptions.json`,
and the lint refuses any other. Colors Abgin works out, such as a theme's, are made in oklch() too, and the build checks
the CSS it writes: a color there that is not `oklch()` fails it.

One exception, for people's own themes, which the owner chose on 2026-12-24: "Yes, for people's themes. People can enter
and export OKLCH, hex or RGB. Abgin's own files stay OKLCH". A theme file, `createTheme`, `applyTheme`, the
`abgin-theme` command and the theme builder read a color given as `oklch()`, hex or `rgb()`, and work in `oklch()`
inside; they write a person's theme as hex or `rgb()` only when that person asks for it, and `oklch()` is the default.
Abgin's own source, tokens, styles and shipped CSS stay `oklch()`, and the check stays as strict.

## Units and screen density

Sizes follow the reader's settings and stay sharp on every screen:

- **rem** for text, space, the sizes of parts and radius, so they grow with the reader's font size. Space comes from the
  named gaps and `--ab-space`.
- **em** for an icon and a mark inside text or a button, so it follows the text beside it.
- **px** only for borders, lines, shadows and blur, which should stay thin and soft whatever the font size.
- **Vector or CSS before bitmaps.** An icon is a font, an SVG or CSS; a picture that must be a bitmap comes at twice its
  size at least.
- **A canvas follows the screen's density**, `devicePixelRatio`, up to a limit: Glass draws with at most 2 device pixels
  per CSS pixel, and with all of them in `ultra`.
- **No text under 11 px**, `--ab-text-min`, at any size of any component and in every style. Text that shrinks with
  its part, as the initials of a small avatar do, takes `max(var(--ab-text-min), …)`. `tests/browser/gallery.e2e.ts`
  checks every component at its smallest size in all six styles.
- **Big enough to hit:** a control's target is at least `--ab-target-min` (24 px), and `--ab-target-coarse` (44 px)
  on a touch screen.

## Grouping and emphasis rules (Gestalt)

People must see at a glance what belongs together and what matters first. Every component, style, starter, and example
follows these rules, and so does every change to one. An optimization or a refactoring keeps them too.

Read these before you change how anything looks:

- [Grouping and emphasis](docs/spec/COMPONENT_STANDARD.md#211-grouping-and-emphasis), the full rules
- [How Abgin groups things](docs/GROUPING.md), the guide with examples
- [Gaps](docs/spec/DESIGN_TOKENS.md#gaps), [the surface ladder](docs/spec/DESIGN_TOKENS.md#the-surface-ladder), and
  [lines](docs/spec/DESIGN_TOKENS.md#lines), the tokens

### The principles

Each Gestalt principle, and the rule that keeps it. The check page `gestalt.html` has one block for each, in this order.

| Principle | What people do | Rules |
|---|---|---|
| Proximity | They read things that sit close as one group | 1, 2, 10 |
| Similarity | They expect the same look to do the same job | 3 |
| Continuity | They follow an edge or a line | 5, 6 |
| Closure | They finish a shape that is only hinted at | 9 |
| Figure and ground | They split a view into front and back | 4 |
| Simplicity (Prägnanz) | They read the simplest shape they can | 4, 9 |
| Symmetry | They look for balance | 11 |
| Connection | They read things joined by a line as linked | 5 |
| Common region | They read things on one surface as one group | 2, 4, 10 |
| Focal point | They look first at what is different | 7 |
| Moving together | They read things that move as one as one group | 8 |

### The rules

1. **Use the five named gaps.** The space between two things is `--ab-gap-tight`, `--ab-gap-related`, `--ab-gap-group`,
   `--ab-gap-section`, or `--ab-gap-page`. They follow `data-density` by themselves. Don't write a length of your own. If
   nothing else works, say why in a comment. The lint rule `abgin/named-gap` checks this.
2. **Keep groups apart.** The space around a group is at least twice the space inside it.
3. **Same job, same look.** Chosen, on, danger, disabled, read-only, and new each look the same in every component. Take
   the look from the [states table](docs/spec/COMPONENT_STANDARD.md#25-states), and check all six styles: Standard,
   Glass, Neumorphism, Clay, Jelly, and Skeuo. Never show a state by color or by depth alone.
4. **Take surfaces from the ladder.** Page, region, raised, overlay: use the surface tokens, and no fill, line, or shadow
   of your own. One edge has at most two cues out of a tint, a line, and a shadow. In Standard, only what floats over the
   page casts a shadow. Groups nest at most two deep.
5. **Pick the line by its job.** A separator parts things (`--ab-color-separator`), a border shows where a group ends
   (`--ab-color-border`), and a connector joins steps (`--ab-connector-color`, `--ab-connector-width`). Try space first.
6. **Line text up.** Text in one column starts on one edge, with or without an icon in front of it.
7. **One main action in each area.** A dialog, a card, a form, a bar, or a screen has one button filled with a color. The
   others are quiet. In a dialog or a sheet, Delete and other red actions are red words on a soft fill
   (`btn btn-soft btn-error`), never the filled button. Open the gallery or the grouping check with `?focal=1`: it outlines every area with more than one.
8. **Move groups as one.** Items that come or go together take one direction and one curve, `--ab-motion-stagger` apart,
   and the whole group is done within 320 ms. With reduced motion nothing travels; only a short fade stays. Use
   `enterTogether`, `leaveTogether`, and `moveTogether` from `@abgin/core/motion`.
9. **Draw no more than the eye needs.** A toolbar reads as buttons without a border around each one, and circles that
   overlap read whole. Don't add a box, a line, or a fill where space or alignment already shows the shape.
10. **Give what is in a field room.** A button, a chip, a swatch, or the keys of a stepper inside a field keep
    `--ab-gap-tight` from its edges and its line, in every look and size, and take their height from the field. Use
    `--ab-private-field-inset`; don't let anything sit on a field's line. See
    [room inside a field](docs/spec/COMPONENT_STANDARD.md#211-grouping-and-emphasis).
    The same goes for round corners: a container pads at least 65% of its own corner radius
    (`--ab-private-corner-room`), and no corner is rounder than `--ab-private-corner-max`. Never multiply a radius
    without both. A new container goes into `tests/browser/corner-room.e2e.ts`, which fails until it is there. See
    [room at the corners](docs/spec/DESIGN_TOKENS.md#room-at-the-corners).
11. **Keep it balanced.** What is centered is truly centered, from right to left too. Two actions side by side have
    the same height and the same space around them. Center what the eye sees, not the box: a label of one line is
    trimmed to its capitals and its baseline (`shared/label-line.css`), and text next to an icon, a count or a key is in
    a `<span>` of its own. Measure the painted letters at a real screen scale, not an emulated one. See
    [centered by the letters](docs/spec/COMPONENT_STANDARD.md#211-grouping-and-emphasis).
12. **Add new things to the grouping check page.** A new component gets a place in
    `apps/playground/src/gestalt-blocks.ts`, next to the ones that do the same job. A new style goes into `DESIGNS` in
    `apps/playground/src/gallery-shared.ts`, so the page shows it.

### Before you finish

- Look at `gestalt.html` in the playground (`pnpm run dev`), in light and dark, in every style your change touches.
- Run the lint, and `tests/browser/grouping.e2e.ts` for a change to spacing, lines, or buttons.
- Never loosen a rule, a check, or a test to make a change pass. If a rule is in the way, stop and ask the maintainer.
