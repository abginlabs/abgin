# The Look Contract

Status: approved by the owner on 2026-12-22. Steps 1 to 4 of the move (section 11) are done, and most of the clean-up;
[section 13](#13-where-the-move-stands) says what is left.

This is the plan for how a look (Standard, Glass, Neumorphism, Clay, Jelly, Skeuo, and any that come later) talks to
the components. It replaces the two ways we have today, [packs](PACKS.md) and [styles](STYLES.md), with one.

## 1. The goal

- **A component doesn't know which style it is in.** The same HTML and the same behavior work in every style, today's
  and future ones.
- **A style doesn't know the inside of a component.** It says what things are made of: their fill, edges, depth, light,
  and how they move. It never says how a button is built.
- **Themes and styles stay apart.** A theme says which colors. A style says which material. Any theme works with any
  style.
- **Each style keeps its own character:** its material, its depth, its light, and its motion.
- **Native first.** HTML and CSS do the work. JavaScript only does what the platform can't, and a style's script is
  always optional.
- **A page carries only what it uses:** only its components, only its styles, only its behaviors.
- **Adding a component or a style touches nothing else.**

## 2. Where we started

Before the move, the four styles in `@abgin/styles` reached into the components:

| Style | Patch files | Rules | Declarations | Raw properties |
|---|---|---|---|---|
| Neumorphism | 60 | 307 | 482 | 275 (57%) |
| Clay | 58 | 313 | 496 | 263 (53%) |
| Jelly | 57 | 328 | 555 | 279 (50%) |
| Skeuo | 61 | 366 | 785 | 544 (69%) |

Glass lives apart, in `@abgin/css`, with 35 files and 112 rules. It is switched like the others, and `data-material`
picks how thick its glass is.

Together that is 2,318 declarations, and 1,409 of them (61%) set a property on a component directly instead of a
value the component reads. Because of this:

- a new component needs up to four new patches before it looks right in every style;
- a change inside a component can quietly break a style;
- a style can't be split from the components it patches;
- Clay, Jelly and Skeuo bring their own colors, so a theme doesn't reach them.

The good news is what those raw properties are. Sorted by kind:

| Kind | Declarations | Examples |
|---|---|---|
| Depth | 379 | `box-shadow`, `filter` |
| Fill | 369 | `background-color`, layered `background-image` |
| Ink | 176 | `color`, `text-shadow` (engraving, glow), weight |
| Edge | 146 | `border-color` |
| Motion | 136 | `transition`, `scale`, `translate`, `transform-origin` |
| Layout | 203 | `padding`, `gap`, sizes, `display` |

Six kinds of material cover 85% of them. A short list of named slots can carry all of that. The layout part is the one
to look at case by case: some of it belongs in the density and shape dials, and some is a mistake.

## 3. The slots

A **slot** is a named custom property that a component reads and a style fills in. Every part of a component that can
look different reads the same small set:

| Slot | What it says | Takes |
|---|---|---|
| `fill` | The plain color of the part | A color |
| `face` | What is painted on it: gradients, shine, grain | A recipe: a whole list of background layers |
| `edge` | Its outline | A color, or a recipe of rings |
| `depth` | How high it stands or how deep it sinks | A recipe: a whole shadow list |
| `highlight` | Light caught on its top or rim | A recipe |
| `shade` | The dark side, away from the light | A recipe |
| `glow` | Light it gives off: chosen, on, focus | A recipe |
| `press` | How it changes when pressed: sink, squash, darker face | A small set of numbers and a recipe |
| `ink` | Its letters and icons: color, engraving, glow | A color and a recipe for the text shadow |
| `motion` | Its curves and springs, and how a press feels | The motion tokens we have today |

The **recipe** slots take a full layered value, so a style isn't limited to one color. Jelly's wet face, Skeuo's
engraved labels, and Clay's puffy depth all fit in a recipe.

### The fallback chain

A component reads a slot in three steps:

1. **its own slot**, such as the face of a button (`--ab-btn-face`);
2. **its role's slot**, such as the face of every control (`--ab-control-face`);
3. **the base token**, which is Standard's value.

There are five roles: `control` (things you press or move), `surface` (cards, regions, bars), `well` (things set into
the page: fields, tracks, grooves), `overlay` (menus, sheets, dialogs, toasts) and `indicator` (marks of a state:
checks, dots, the thumb of a switch, progress).

A style mostly fills in the **roles**. So a new component that says "my face is a control's face" looks right in every
style on the day it is made, with no change to any style. A style fills in a component's own slot only when that
component really looks different in it.

### Each value is worked out on the part itself

A value like "a face tinted with the button's own color" has to be worked out on the button, not on the page. CSS works
out custom properties where they are set, so a style can't simply set a role slot on `<html>`.

So a style writes its values per role, and the build turns each role into the list of components that have it, taken
from `components.json`. The style's author writes `control { face: … }`. The build writes the selector list. No one writes
a component selector by hand, and a new component joins its role on its own.

## 4. The rules for a style

1. **Values only.** A style fills in slots and tokens. It never writes a raw property on a component, and never a
   component selector, except for its listed special cases (rule 6).
2. **One extra layer per part.** A style may draw with a pseudo-element, but only the one each part leaves free for it
   (`components.json` says which). The other one belongs to the component, for things like the busy spinner. A style
   never asks for an extra element in the HTML.
3. **Colors come from the theme.** A style may shift a theme color: lighter, deeper, mixed with another, or less
   opaque, with `color-mix()` or relative colors. It never brings hues of its own. A style that wants its own palette
   ships it as an ordinary theme that also works with every other style.
4. **Its own motion.** A style sets the springs, the press feel and the light. It may bring its own `@keyframes`, in
   its own layer.
5. **People's settings come first:** reduced motion, less transparency, forced colors, contrast. A style has to meet
   them in every slot.
6. **A short, listed set of special cases.** A look that the slots really can't say (a knob's ridges, a meter's
   needle) may keep a component rule. Each one is listed by name in the style's manifest, with the reason, and counts
   toward the style's size budget. If a style needs more than a few, the contract is missing a slot, and we add the
   slot instead.

## 5. Switching styles

- **One attribute, on any element:** `data-style`, on the page, a section, or a single card. It replaces
  `data-design`, with no old name kept. `data-material` stays: it is not a style but an option of Glass (how thick its
  glass is), as `data-transparency` is an option of Jelly.
- **Standard is just the default values.** No attribute means Standard.
- **Glass becomes a style like the others.** Its WebGL engine stays an optional extra, the way Clay's and Jelly's motion
  scripts are.
- **A style inside another style** (a Jelly card on a Skeuo page) works two levels deep, in every browser we support:
  a region of another style inside the page's style, and the page's style again inside that region. Each style's
  rules sit in one gate (`packages/styles/scripts/nesting.ts`) that stops at a region of another style, and the
  tokens a style sets on its region go back to Standard's in there. Deeper than that, a region may pick up an outer
  style.
- **Why not deeper:** `@scope` would make the nearest style win at any depth, but it is newer than our support line,
  so the gate has to stay for older browsers and an `@scope` copy would come on top of it. Measured (minified,
  Brotli), each style would grow by 13 to 17%: Neumorphism 7846 → 9145 B (+16.6%), Clay 9678 → 11091 B (+14.6%),
  Jelly 10662 → 12113 B (+13.6%), Skeuo 12393 → 14029 B (+13.2%). Two levels cover a style inside a page and a page
  inside an app, so we don't pay that for every page. We can look again once `@scope` is inside the support line and
  the gate can go.

## 6. Builds

Two ways to ship, from the same files:

- **Fixed:** one style baked into the CSS, for an app that never switches. This is the smallest: the style's values
  take the place of Standard's, and the style adds nothing on top.
- **Switchable:** Standard plus each style the app names, loaded when it is picked. Each style's file only holds values
  inside its own scope.

Each style is split into a **core** (its material, motion and dials) and **one slice per component**. Most slices are
empty, because the roles cover the component. A page with ten components loads the core and at most ten slices.

`components.json` drives all of it: which CSS a page needs, which slices of each style, which behaviors, the docs
pages, the size budgets, and the role selectors from section 3. A component or a style a project doesn't use never
reaches its CSS or its JavaScript. This works with `selectCss`, the Tailwind plugin, and the no-build `abgin` bundle.

## 7. JavaScript

Today every behavior of `@abgin/ui` together is 38.9 kB compressed, and the auto loader that picks them is 2.9 kB.
Each style has its own motion script: Neumorphism 1.7 kB, Clay 2.9 kB, Jelly 3.3 kB and Skeuo 1.7 kB, 9.6 kB in all,
and each does much the same work with different numbers. No behavior reads the style today; the rules below keep it
that way.

1. **A behavior never knows the style.** It shows state only with native attributes and ARIA: `open`,
   `aria-expanded`, `aria-pressed`, `aria-selected`, `data-state`. The style decides how that state looks. A check
   fails if a behavior reads `data-style`, `data-design`, `data-material`, or the name of a style.
2. **One shared motion engine** takes the place of the four style scripts. It reads the motion slots from the CSS (the
   springs, how far a press sinks, squash, stretch, what the light follows), so a style sets numbers and ships no
   script of its own. It loads only when the active style asks for motion CSS can't do, and it never runs with reduced
   motion. Only what CSS and the shared engine truly can't do stays an optional extra, like Glass's WebGL engine.
3. **The platform comes first.** Invoker commands (`commandfor`) open and close, with a small fallback where a
   browser lacks them. Anchor positioning places floating things, with `position.ts` as the fallback. `closedby` and
   `popover="hint"` are used where the browser has them. Each behavior gets smaller as browsers catch up, and we
   delete a fallback once our support line no longer needs it.
4. **Loading.** The auto loader stays. A selective build carries only the behaviors of the components a project uses,
   from the same `components.json` as the CSS.
5. **Page swaps.** Behaviors keep working when Livewire, htmx or Turbo swap or morph part of a page: they let go of
   what left and pick up what came, without a second start.
6. **One typed list of events.** Every `abgin:*` event (12 today, such as `abgin:confirm`, `abgin:value` and
   `abgin:select`) is in one typed list, with what it carries, so editors complete them and a new one can't be
   missed.

## 8. Extras

An extra is an engine that draws more than CSS can, such as `@abgin/glass`, which bends the page behind a piece of
glass with WebGL 2. Today a page that uses all of glass loads 49.2 kB compressed: a 2.9 kB loader first, then, only when
needed, the engine (24.0 kB), the WebGL 2 backend (11.5 kB), its motion (6.0 kB), and glass letters (2.3 kB).

- **The Glass style is CSS only.** It fills in the slots like every other style, and it looks finished without the
  engine.
- **The engine is an extra on top.** It stays its own package, it is not part of the contract, and nothing needs it.
- **It reads what the CSS reads:** the same slots and the same light angle, so optical glass and CSS glass match.
- **It loads late:** only when its style is active and an element asks for it.
- **It never changes the HTML,** and it has its own size budget.
- **If it can't run, nothing breaks:** with no WebGL, a weak device, reduced transparency or motion, or an error, the
  CSS look stays.
- **Extras are not tied to one style.** Another style may use one later (Jelly's clear mode could bend light too), but
  that is not part of this plan.

## 9. Adding things

- **A new component:** declare its parts and the role of each in `components.json`, and read the slots. It looks right
  in every style at once, with no change to any style file. A style may add a slice later, if the component should
  look special in it.
- **A new style:** fill in the roles, the motion, and its special cases. The gallery, the grouping page and the tests
  find it on their own.
- **A new slot:** it comes with a Standard value, so every existing style keeps working without a change.

## 10. Checks

- **A lint for style files:** it fails on a component selector or a raw property outside the style's listed special
  cases.
- **A test that a new component changes no style file:** a sample component with every role has to look right in
  every style with no style edit.
- **Contrast for every theme with every style,** light and dark, over black and white, read from the pixels, as the
  styles check does since 404e067.
- **For each style:** a visible focus ring, forced colors, reduced motion and reduced transparency.
- **Size budgets for each style's core and each slice.**
- **For extras:** the page looks finished with the extra turned off, and the extra loads nothing while its style is
  not active.
- **For behaviors:** no behavior reads a style, the shared engine never runs with reduced motion, and the event list matches
  the events the behaviors send.
- **Screenshots of the gallery** in every style, light and dark, compared before and after each step of the move. The
  move must not change any look unless we choose to. `node tools/compare-looks.ts <commit>` does it by hand: it builds
  that commit beside the repository and this checkout as it is, takes a picture of every component of the gallery in
  each style, light and dark, on both, and lists every picture that differs, with the changed pixels marked. It is not
  part of the tests, and its pictures stay out of git, in `artifacts/looks/`.
- **The Gestalt rules in [AGENTS.md](../AGENTS.md) stay as they are.**

## 11. The move, step by step

Each step ends with the gallery looking the same in every style, the tests passing in Chrome, Edge, Firefox and
WebKit, and a commit for the owner's eye.

1. **Pilot:** the slots and roles on the button family and the surfaces (cards, regions, bars, overlays, wells),
   with the build of role selectors and the style lint. We measure the looks with screenshots and the sizes against
   today, and decide then whether to go on.
2. **Clay, completely.** Its colors become a Clay theme that every style can use.
3. **Neumorphism, Jelly and Skeuo,** one at a time, each with its own theme where it has its own palette.
4. **Glass** moves out of `@abgin/css` and becomes a style like the others, with its engine optional.
5. **Clean-up:** the old attribute names, the per-component patches, and the old pack and style guides, replaced by one
   guide to writing a style.

## 12. The owner's answers

1. **The attribute is `data-style`.** It replaces `data-design` everywhere, with no old name kept: Abgin has no users
   yet, so a clean break costs nothing.
2. **Each style's own palette becomes a theme** (Clay, Jelly and Skeuo, and Neumorphism if it has one), paired with its
   style by default, so nothing looks different. Any theme can still go on any style.
3. **In browsers without `@scope`,** a style for the whole page plus one level of nesting is enough.
4. **The checks that came with Glass's move** (2026-12-22): the no-build package and the docs examples may load CSS
   from `@abgin/styles`, and Glass keeps its own checks and skips the ones the other styles share.
5. **The looks that changed on the way** (2026-12-23): swipe buttons stay flat, focused tree, navbar and sidebar items
   keep a clearer focus halo, a pressed "on" button in a join stays down, and Jelly's warning swipe button matches its
   other warning buttons.
6. **Every ready-made theme reads with every style** (2026-12-23): the theme files got deeper where text needed it,
   and on a dark page lighter than their own, Clay and Jelly make their pieces deeper. Each style in its own colors and
   in the built-in themes looks as before.

## 13. Where the move stands

Done:

- **Steps 1 to 4.** Every style fills in role slots written on a role (`:--control`), and the build turns each role
  into its components. Clay, Jelly and Skeuo bring their colors as themes of `@abgin/css`. Glass is a style of
  `@abgin/styles` like the others.
- **Far fewer raw properties.** Of the 1,409 properties the styles set on components directly, about 180 are left:
  Neumorphism 24, Clay 3, Jelly 5, Skeuo 122 (its knobs, meters and engraved keys) and Glass 23.
- **The clean-up of names and guides.** `data-design` is gone; it stays only in the changelog and old notes. The pack
  and style guides are one guide, [Write a style](WRITING_A_STYLE.md).
- **Special cases are listed, and the build checks them** (rule 6). Each style's manifest (`special`, and
  `src/glass/special.json` for Glass) lists by file the real properties it still sets on components, with why: 33
  cases in all, mostly drawings on a part's free pseudo-element (a status dot, an LED, the ticks of a dial), the parts
  of the browser's own meter, range and color swatch, Skeuo's engraved capitals, and Glass's blur. The build fails on a
  property the list doesn't name. Patches that only set slots stay files per component, so a page loads only the
  slices of the components it uses.
- **One motion engine** (section 7, rule 2): `@abgin/styles/engine` plays what each style asks in its CSS
  (`--ab-drag-reach`, `--ab-press-wobble`, `--ab-count-bounce`, `--ab-count-jiggle`); no style ships a script.
- **No behavior knows the style** (section 7, rule 1): the boundary check (`tools/check-boundaries.ts`) fails when
  code in `@abgin/ui` or `@abgin/core` reads `data-style`, `data-design` or `data-material`, names a style, or takes
  anything but the class prefix from `@abgin/core/config`. Core's own `config.ts` is the one exception.
- **One typed list of events** (section 7, rule 6): `@abgin/ui/events` names the 12 `abgin:*` events with their detail
  types, and adds them to `addEventListener` for TypeScript. It is types only. A unit test checks it against what the
  behaviors send, both ways.
- **A fixed build** (section 6): `selectCss({ fixed: "clay" })` bakes one style in on the page, from
  `@abgin/styles/<style>/fixed/`. It is 10 to 13% smaller for the whole style and about 20% for its base, and draws what
  the switchable build draws (`tests/browser/fixed.e2e.ts`, Clay and Skeuo). Without the option the output is the same,
  byte for byte. The Tailwind plugin and the `abgin` bundle don't offer it yet. Nesting stays the exact two levels:
  `@scope` would add 13 to 17% to each style, since older browsers would still need the gated rules.
- **Each style measured in parts** (section 6): `tools/size.ts` reports every style's core, the core of its fixed
  build, and each slice, in `artifacts/verification/size-report.md`. The core, the fixed core and the largest slice
  each have a limit of their own in `tests/size/budgets.json` (`style-<name>-core`, `-fixed-core`,
  `-largest-slice`).
- **One free pseudo-element per part** (section 4, rule 2): `components.json` lists, under `free`, what each part that
  draws with a pseudo-element of its own leaves free, read from the components' CSS. The style lint fails when a style
  draws on a part with both, or on the component's own pseudo-element without naming it in `own` of a special case.
  Thirteen do, all of them special cases already: the cap of a dial, the grip lines of a switch, the blur behind a
  thumb.
- **The gallery compared by hand with any commit** (section 10): `node tools/compare-looks.ts <commit>`.
- **A sample component and a sample style, for the tests only** (`tests/samples`, section 10). The sample component
  has a part of each role, says so in its metadata, and is built beside the others; every style reaches its container,
  bar, item and overlay as it reaches the components already there. The tiny style fills the roles and names no
  component, and every component in a role gets its values, with no patch. `tests/browser/samples.e2e.ts` builds and
  checks both. A control tells the style about itself as the button does: `--ab-part-fill`, `--ab-part-fill-off`,
  `--ab-part-color`, `--ab-part-text`, `--ab-part-vivid`, `--ab-part-on`, `--ab-part-off`, and how high it stands,
  `--ab-lift`, from the `--ab-control-lift` slots. A colored button, badge or avatar also says how much of a style's
  light its words still read with, `--ab-part-shading` (1, all of it, unless the theme's color leaves less room: see
  [the themes](THEMES.md)); every style lights such a piece only that much.
- **A new component gets the whole material of its role.** The styles work out what used to sit on lists of components
  written by hand on the roles instead: the press, puff, jelly and key of every control, the sheen, plate and squircle
  corners of every container, overlay and bar. Glass gives a control without a patch its glass from the control
  surface slots (`--ab-surface-control-fill`, `-shadow`, `-backdrop`), as it does for bars and overlays. An existing
  component that looked different from its role keeps its look, named in a `:not()` of the role's rule (fields,
  alerts and small floating overlays in Clay and Jelly, for example); a computed-style diff of every component in the
  gallery and on the test sheets, in all five styles, light and dark, showed no change. The sample test checks each
  role, its slots and what the style draws on it, against a component already in that role. No style fills the text
  role yet, so the sample has no text part.
- **Every state shows in its own ways in every style,** checked by `tests/browser/states.e2e.ts`, and every ready-made
  theme reads with every style.
- **Size limits,** set by the maintainer after one full build: the 35 sizes the move made larger, Glass's whole style,
  and the core, fixed core and largest slice of each style.

Nothing of the move is left.
