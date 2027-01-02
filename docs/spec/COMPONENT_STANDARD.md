# Component Standard

This standard defines the public class grammar, configuration attributes, and behavior shared by Abgin components.
For markup and integration examples, use the [component reference](../components/README.md).
See [design tokens](DESIGN_TOKENS.md) for CSS customization. Its partner for styles is
[writing a style](../WRITING_A_STYLE.md), and both follow [the Look Contract](../LOOK_CONTRACT.md).

## Adding or changing a component

A component is written once and gets all six styles (Standard, Glass, Neumorphism, Clay, Jelly, Skeuo) by itself. It
never knows which style is on. The steps, in order; *(checked)* marks what a test or a lint fails on, the rest is for
the review.

### Adding one

1. **Native HTML first.** Start from the element that already does the job: `<button>`, `<input>`, `<dialog>`,
   `<details>`, `popover`. Add ARIA only where HTML has nothing (section 1). State is a native attribute or an ARIA
   one, never a class (section 2.5).
2. **Two files in `packages/css/src/components/`:** `<name>.json`, what it is, and `<name>.css`, how it looks, in
   `@layer abgin.components`.
3. **Pick a role for each part** in the JSON: `container`, `bar`, `control`, `item`, `overlay` or `text`
   (section 4). The role is how every style reaches it. *(checked: `components.json` and `roles.json` must agree with
   the stylesheets; `tests/browser/samples.e2e.ts` proves a part with a role gets every style)*
4. **Read the slots, never name a style.** Each part reads its own slot, then its role's slot, then Standard's token:
   `var(--ab-control-depth, var(--ab-surface-control-shadow, 0 0 transparent))`. A control also tells the style about
   itself through `--ab-part-fill`, `--ab-part-color`, `--ab-part-on` and the rest, and its height through `--ab-lift`
   ([the Look Contract](../LOOK_CONTRACT.md), section 3). No `[data-style]`, no style's name, no `!important`.
   *(checked: the component tests reject glass, `!important` and physical directions in a component's CSS;
   `tools/check-boundaries.ts` rejects a behavior that reads the style)*
5. **Shared tokens for everything else.** Space is one of the five named gaps, `--ab-gap-tight` to `--ab-gap-page`;
   radius, color, type and motion come from their tokens. *(checked: `abgin/named-gap` in Stylelint, and "no raw lengths
   or times", "every time and curve from the motion tokens" in the component tests)*
6. **Colors and sizes.** The eight colors and the five sizes, or a reason in `exceptions` that is repeated in
   section 2.8. *(checked)* Text keeps 4.5:1 on every base color and its soft fill. *(checked)*
7. **Grouping and emphasis.** The [Gestalt rules](#211-grouping-and-emphasis): named gaps, groups twice as far apart as
   their insides, one filled button an area, what sits in a field keeps `--ab-private-field-inset` from its edge. Add
   the component to `apps/playground/src/gestalt-blocks.ts` next to those that do the same job, and look at
   `gestalt.html` with `?focal=1`. *(checked in part: `tests/browser/grouping.e2e.ts`)*
8. **Keyboard, right to left, reduced motion.** Every action works from the keyboard with a visible focus. Logical
   properties only, so it mirrors with `dir="rtl"` (section 8). Every animation and transition is scaled by
   `--ab-motion-scale`, so reduced motion stops it (section 5.1). *(checked: Stylelint bans physical properties; the
   component tests check the motion scale; axe runs on the reference pages)*
9. **Behavior, if it needs any,** goes in `@abgin/ui`, reads ARIA and native state, and fires events from the typed
   list in `@abgin/ui/events` (section 5). *(checked: the event list matches every event fired, both ways)*
10. **Docs, gallery, tests, size.** A document in `docs/components/<name>.md` with every class, a table of its public
    tokens, do and don't pairs, and how it moves *(checked)*; its page for the website in `docs/pages/<name>.ts`, short
    and full of samples ([how to write a page](../pages/README.md)) *(checked)*; markup in
    `examples/documentation/src/catalog/playground-specimens.ts` *(checked)*; a browser test of its behavior; and a size
    limit in `tests/size/budgets.json`, which the owner sets *(checked: a size with no limit fails)*.

A small real one, the test-only sample in `tests/samples/components`, shows steps 3 and 4:

```json
{ "name": "sample", "base": "sample", "surfaces": [{ "selector": ".sample-action", "role": "control" }] }
```

```css
@layer abgin.components {
  .sample-action {
    padding: var(--ab-gap-tight) var(--ab-gap-group);
    border-radius: var(--ab-control-radius, var(--ab-radius-control));
    background-color: var(--ab-control-fill, var(--ab-surface-control-fill, var(--ab-color-neutral)));
    background-image: var(--ab-control-face, none);
    box-shadow: var(--ab-control-depth, var(--ab-surface-control-shadow, 0 0 transparent));
  }
}
```

No style names `.sample-action`, yet it is a jelly piece in Jelly and a key in Skeuo.

### Changing one

- **For the whole system,** change a shared token ([design tokens](DESIGN_TOKENS.md)), not one component.
- **For one component in every style,** change its own files in `packages/css/src/components/`.
- **For one style's own look,** change that style, in `packages/styles/src/<style>/`: its role rules first, a patch
  for that component only when the roles can't say it ([writing a style](../WRITING_A_STYLE.md)).
- **A real property a style sets on a component** (`box-shadow`, `text-transform`) is a special case. It goes on the
  style's list with a reason. *(checked: the styles build fails on one that is not listed, and on a drawing on a part's
  pseudo-element that `components.json` doesn't leave free)*
- **What people write or see changes its page too,** in `docs/pages/<name>.ts`, and `pnpm run docs:pages` gives that page
  the next version. *(checked)*
- **Ask the owner first** for a change you can see, and for a higher size limit. Lowering one is fine. *(the size
  check fails over a limit; only the owner raises one)*
- **Never loosen a rule, a check or a test** to make a change pass ([AGENTS.md](../../AGENTS.md)).

## 1. Principles

1. **Classes describe what a component is, not how it renders.** The same markup renders in every
   style: Standard, Glass, and the styles of `@abgin/styles`.
2. **Native HTML first.** Use `<button>`, `<input>`, `<select>`, `<dialog>`, `<details>`, `popover`,
   and ARIA only where native semantics are insufficient. No custom elements where standard HTML
   works.
3. **State is expressed with native state or ARIA attributes,** not state classes.
4. **Start with a base class and use the documented modifiers.** A component can expose multiple
   roots for distinct markup, such as `code-block` and `code-inline`.
5. **Every component works in both directions** without different markup.

## 2. Class grammar

```text
<component>               base class            btn, card, input
<component>-<modifier>    modifier              btn-primary, btn-lg, btn-outline
<component>-<part>        part (child element)  card-body, card-title, modal-box
```

Modifier words come from the reserved vocabularies below; part names are component-specific nouns
that never collide with reserved words. No class has the name of a Tailwind utility, such as `list-item` or `hidden`:
in a project with both, the utility would overrule it. Modifiers on a component combine freely, one per family:
`btn btn-primary btn-lg btn-outline btn-pill`. When two modifiers of the same family are present,
the result is undefined; development builds of `@abgin/ui` log a warning where a behavior is mounted.
A modifier the component does not list has no effect. The classes of every component are declared once, in its metadata file; the build
checks the stylesheets against it and publishes `@abgin/css/components.json` (D-88). `field-error` is the one part whose name is a
reserved word: it was approved with the catalog (section 13), and the field has no colors, so it is unambiguous.

### 2.1 Semantic colors

`primary`, `secondary`, `accent`, `neutral`, `info`, `success`, `warning`, `error`.

Without a color modifier, a component shows its default color. Each component names it in its metadata (`defaults.color`), and
`@abgin/css/components.json` publishes it, so tools and documentation can show it:

| Default | Components | Why |
|---|---|---|
| `primary` | checkbox, radio, toggle, range, knob, progress, link, tabs, tabbar, sidebar, menu, pagination, calendar, chip, steps, meter, tree, chart, app-icon, toc | They show a choice, a value, or where you are, so they carry your brand color, as the tint does on iOS |
| `warning` | rating | Stars are gold almost everywhere people rate things, so a gold star reads as a rating at a glance |
| `success` | status | Someone who is there is green almost everywhere people show who is online; busy, away and offline bring their own color and shape, so they are told apart without color too |
| `error` | indicator | A count or a dot on a corner says that something is waiting, and it is red on iOS app icons and tabs |
| `neutral` | button, badge | Most buttons on a screen are not the main action. Add `btn-primary` to the one that is |
| `none` | alert, icon, input, select, textarea, file-input, segmented, toast, display-text, spinner, divider, tooltip, card, stepper, page-control, avatar, timeline, color-well, color-field, code-entry, tile, data-table | They use the theme's base colors until you pick one. An icon, display text, and a spinner take the color of the text around them (a spinner is gray on iOS too, and it has to fit inside any button), the segmented control has a plain thumb, the stepper plain − and + signs, the page control dots in the text color, and an avatar soft gray initials, as on iOS, a timeline gray dots, so a color can mark the events that matter, a swatch is gray until you give it the color it offers (the well always shows the color you picked), code entry has the edges of a text field and the focus color, a tooltip is dark on light pages and light on dark ones, a card is a plain surface until a color makes it a callout, and so is a tile until a color fills it (chosen, its ring takes the color of its picture), and the rows of a data table until one asks for attention |

For example, `<input class="toggle" type="checkbox" role="switch">` is primary, and `toggle toggle-success toggle-lg` is a large
green one. Section 2.8 lists the components that take no colors, and why.

Variants that use a color as text (`soft`, `outline`, `ghost`, `link`, and links themselves) mix it with the text color of the theme
until it has 4.5:1 on every base color and on its own soft fill (D-89).

### 2.2 Sizes

`xs`, `sm`, `md` (default, no class needed), `lg`, `xl`.

### 2.3 Variants

| Variant | Meaning | Applies to |
|---|---|---|
| (none) | Solid fill in the semantic color | buttons, badges, alerts |
| `soft` | Low-saturation fill, colored label | buttons, badges, alerts, cards |
| `outline` | Transparent fill, colored border and label | buttons, badges, alerts, cards |
| `ghost` | No fill or border until hover or focus | buttons, menu items |
| `link` | Looks like a link, keeps button semantics | buttons |

Fields have looks of their own: `field-box`, `field-filled`, `field-outline`, `field-underline`, `field-ghost`,
`field-solo`, `field-solo-filled` and `field-solo-inverted`, on a control, a group, a `.field` or a whole form. See
[Field](../components/field.md#looks).

### 2.4 Shapes and layout

| Modifier | Meaning |
|---|---|
| (none) | Shape from radius tokens (fixed radius) |
| `pill` | Capsule whose radius equals half its height. Supported by `btn` |
| `square` | Equal width and height for icon-only controls. Supported by `btn` |
| `circle` | Circular icon-only control. Supported by `btn` |
| `block` | Fills the available inline size |
| `wide` | Larger minimum inline size |

### 2.5 States

| State | Expressed with | Notes |
|---|---|---|
| Disabled | `disabled` attribute, or `aria-disabled="true"` when the element must stay focusable | No `-disabled` class. Every component you can use has one: it fades to `--ab-state-disabled-opacity` and stops answering hover, presses, glass, and drags. Text fields stay readable instead. A link or summary with `aria-disabled="true"` can't be followed or opened (with `@abgin/ui/auto`, not from the keyboard either). `disabled.e2e.ts` fails for an interactive component without it |
| Pressed (toggle button) | `aria-pressed="true"` | A ring besides the color, in every style |
| Read-only | `readonly` (text fields) | A dashed line; the text can still be selected and copied |
| Selected | `aria-selected="true"` (tabs, options) | |
| Current (navigation) | `aria-current="page"` or another token | |
| Expanded | `aria-expanded="true"` on the controlling element | |
| Busy or loading | `aria-busy="true"` | Shows a spinner, keeps the label for assistive technology |
| Invalid | `:user-invalid`, or `aria-invalid="true"` | `:user-invalid` is Widely available |
| Checked | `:checked`, or `aria-checked` for custom roles | |
| Hover, active, focus | `:hover`, `:active`, `:focus-visible` | `:hover` styles are wrapped in `@media (hover: hover)` |

The `@abgin/css/utilities.css` entry includes `visually-hidden` for assistive-technology text, `skip-link`,
`mirror-rtl` (glyphs that point along the inline axis), `responsive` (a query container), and
`text-halo` (text of your own on the page itself, readable over a picture in Glass). They are not modifiers and
combine with any component.

Use native attributes such as `disabled`, `readonly`, `required`, and `checked` where appropriate.
Navigation uses `aria-current`, disclosure behaviors maintain `aria-expanded`, and overlay styles
follow `:popover-open` or `dialog[open]`. The component pages describe the visual cues for invalid,
indeterminate, pressed, selected, and busy states.

**Same job, same look.** A state looks the same in every component of a style, so people learn it once. Each one shows
in at least two ways, and never by color or by depth alone. The colors below are primary, or the component's own color
class; danger takes the error color.

| What it says | Where | How it looks, in every style |
|---|---|---|
| On: a small thing | Checkbox, radio, toggle, chip, the current page number, the chosen day | It fills with the color, and its mark or label turns to the color's content. A toggle's knob also moves to the other end |
| Chosen: a bigger thing | Tile, pressed button | It keeps its surface and gets a ring of the color |
| Chosen, or where you are: a row | Menu, sidebar, tree, list, table | A soft wash over the whole row, and heavier text (a table row keeps its weight and has its checkbox). No line beside it |
| Chosen, or where you are: one of a few side by side | Segmented control, tabs, navbar | One mark stands at the chosen one (a thumb or a line), and its label takes the color |
| Danger | Buttons, alerts, fields | The error color on the thing itself or on its icon. An invalid field also has a thicker line, an icon and a message |
| Disabled | Everything you can use | It fades to `--ab-state-disabled-opacity` and loses most of its depth. A field stays readable: a flat box, a faint line and quiet text |
| Read-only | Input, textarea | A flat box with a dashed line. The text keeps its full color |
| New | Indicator, badge | A small dot or count in the error color, or in the color you give it |

What each style adds:

| Style | On: a small thing | Chosen: a bigger thing or a row | Side by side |
|---|---|---|---|
| Standard | A flat fill | The ring; the wash | A white thumb, or a line under the label |
| Glass | A flat fill, tinted glass on a checkbox and a toggle | As in Standard | A lens of glass as the thumb |
| Neumorphism | Filled and pressed in; the chosen day stands up | Pressed into the page, inside the ring or along the row | A raised thumb in a tray |
| Clay | A puffy bead of the color | The ring with a soft glow; a pastel row | A white puffy thumb in a groove |
| Jelly | A drop of jelly of the color | The ring with a glow; a row tinted with the color | A drop of clear jelly as the thumb |
| Skeuo | It lights up instead of filling: a ring of light, and the label glows | Lit from inside, with the same ring of light; a lit row | A raised key, its label lit |

The soft look of a chip (`chip-soft`) keeps its surface when it is on, and gets the wash and a label in the color. The
grouping check page of the playground (`gestalt.html#similarity`) shows all of this side by side.

### 2.6 Configuration attributes

| Attribute | Values | Scope |
|---|---|---|
| `data-theme` | `light`, `dark`, `auto`, or a custom name | Element and descendants |
| `data-primary` | a name from `primaries` in a [theme file](../THEMES.md#another-main-color-for-one-part) | Element and descendants: another main color |
| `data-person` | `1` to `8` | On a `chat-group` or a `chat-quote`: the color of a person in a [chat](../components/chat.md#in-a-group) |
| `data-style` | `standard`, `glass`, `neumorphism`, `clay`, `jelly`, `skeuo`, or the name of a loaded style | Element and descendants |
| `data-shape` | `square`, `soft`, `regular`, `round` | Element and descendants: scales the radii |
| `data-density` | `compact`, `regular`, `roomy` | Element and descendants: control heights, padding, and spacing |
| `data-quality` | `lite`, `balanced`, `ultra`, `auto` | Element and descendants (glass only) |
| `data-material` | `regular`, `clear`, `frosted`, or a custom name | Element and descendants (glass only) |
| `data-transparency` | `auto`, `reduced` | Element and descendants |
| `data-motion` | `auto`, `reduced` | Element and descendants |
| `dir` | `ltr`, `rtl`, `auto` (standard HTML) | Element and descendants |
| `data-surface` | `bar`, `control`, `overlay`, `container`, `text` | Gives a custom element a material role |
| `data-backdrop-source` | (boolean) | Declares an image, picture, video, or canvas as a potential optical backdrop |
| `data-glass-group` | a name, or empty | Groups surfaces for shared rendering and merging |
| `data-glass-merge` | `off` | Excludes a surface or subtree from its group's shared surface |
| `data-glass-shape` | `auto`, `rect`, `capsule`, `circle`, `squircle` | Shape of the Glass surfaces inside |
| `data-glass-morph` | `circle`, `capsule`, `rect`, `squircle` | Origin shape for a surface morph |
| `data-glass-motion` | `snappy`, `smooth`, `bouncy`, `none`, or a custom name | Motion preset for Glass surfaces inside. `data-motion` controls the preference |
| `data-glass-drag` | `x`, `y`, `both` (or empty) | Enables elastic dragging on the chosen axis |
| `data-glass-id` | string, unique within a group | Reserved: shape identity for morphing across elements; no component needs it (D-97) |
| `data-placement` | `<side> <align>` with side `block-start`, `block-end`, `inline-start`, or `inline-end` and alignment `start`, `center`, or `end` | Places a panel by its control or a toast region in the viewport |
| `data-activation` | `manual` | Makes tab arrow keys move focus without selecting |
| `data-delay` | milliseconds | Time before the tooltip appears |
| `data-close-delay` | milliseconds | Time a tooltip stays after the pointer leaves its control |
| `data-copy-from` | literal element ID in the mounted document or shadow root | Enables a copy button and identifies its text source |
| `data-copy-status` | optional literal element ID in the mounted document or shadow root | Identifies the status region for a copy button |

The glass-specific attributes (`data-quality`, `data-material`, `data-backdrop-source`, `data-glass-*`) are inert in
the standard appearance, so the same markup works in both. The geometry tokens and attributes are in
[DESIGN_TOKENS.md](DESIGN_TOKENS.md#geometry-tokens). Material preset
names (`regular`, `clear`, `frosted`) are attribute values, never class modifiers, and no class vocabulary
may reuse them.

### 2.7 Optional prefix

With prefix `ab-`, classes become `ab-btn ab-btn-primary` and prefixed appearance attributes include
`data-ab-theme` and `data-ab-style`. Keep `dir`, `data-copy-from`, and `data-copy-status` literal.
Custom properties always use `--ab-`.

### 2.8 Colors and sizes for every component

Every component takes the eight semantic colors and the five sizes, unless there is a good reason not to. That reason is
written in the component's metadata (`exceptions`) and repeated here, so a missing class is never an accident. The unit tests
fail when a component has neither the classes nor a reason.

| Component | Colors | Sizes |
|---|---|---|
| accordion | A disclosure takes the colors of the surface it sits on. Put color on its content instead. | Yes |
| appbar | Bars take their colors from the theme and the material, so every screen matches. | Bars have one height, as on iOS. Their content sets the rest. |
| breadcrumbs | Breadcrumbs are a quiet trail, so they use the theme's link and text colors. | Yes |
| button-extra | They are parts of a button and take its colors, such as btn-primary. | They are parts of a button and grow with its size, such as btn-lg. |
| calendar | Yes | A calendar has one size, as on iOS; --ab-calendar-day changes the size of a day. |
| fog | Its color is the milk in the fog. It comes from the page, or from --ab-fog-color. | It is as large as the box you give it, and the photo fills it. |
| handwriting | It has the color of the text around it, as ink on that page. | Yes |
| beads | The beads are buttons, avatars and pictures, with their own colors. --ab-beads-color-seed colors the small ones. | A bead is as large as what hangs there. --ab-beads-size is the width all of them share. |
| voice | Its button and its bars take the main color, or in a chat the color of the bubble; --ab-voice-color is another one. | It is one line, as high as its button. --ab-voice-height changes the bars. |
| chat | Your own messages take the main color, the others the color of the surface or of the person (data-person), so it is always clear who said what. | A message is as big as its words, in the text size of the page. |
| composer | Its round button takes the color, such as btn-primary; the frame of the field stays quiet. | It is as high as its words. composer-large is for the start of a chat. |
| carousel | The items are yours and keep their own colors; the buttons take the page's colors. | An item is as wide as --ab-carousel-size says, and as tall as what is in it. |
| code | Code uses the colors of its syntax theme. | Code follows the font size of the text around it. |
| combobox | The field takes the colors of an input, such as input-primary, and the list those of a menu. | The field takes the sizes of an input, such as input-sm. The list has one size, like a menu. |
| command | An overlay has no semantic color of its own. The row that Enter runs is marked in gray, as in a menu. | It has one size, like Spotlight. --ab-command-size sets its width and --ab-command-font-size its text. |
| compare | The two versions keep their own colors; the handle is a button, and btn-primary and the others color it. | It is as large as its versions. The handle has one size, large enough for a finger; --ab-compare-handle-size changes it. |
| context-menu | An overlay has no semantic color of its own. Its content carries the color. | A context menu has one size, as on iOS: its items take the size of a menu. |
| countdown | The numbers take the colors of the surface they sit on. | Yes |
| cropper | The picture brings the color. The frame is white on every picture, and the slider and the buttons take their own color classes. | It is as wide as its place, and --ab-cropper-height says how high the picture's room is. |
| cutout | A picture keeps its own colors. | It keeps the width you give the picture; the shape sets its height. |
| data-table | Yes | The table inside has the sizes, from table-xs to table-xl. |
| date-field | The field takes the colors of an input, such as input-primary, and the calendar its own. | The field takes the sizes of an input, such as input-sm. The panel has one size, like a menu. |
| divider | Yes | A divider is a line. Its thickness and spacing come from tokens. |
| dock | Each app has its own color: its icon is a button, and btn-primary and the others color it. | Yes |
| drawer | An overlay has no semantic color of its own. Its content carries the color. | Yes |
| dropdown | An overlay has no semantic color of its own. Its content carries the color. | Yes |
| fab | It is a button: btn-primary and the other button colors give it its color. | It is a button: btn-lg and btn-xl give it its size, and btn-circle its round shape. |
| to-top | It is a button: btn-primary and the other button colors give it its color. | It is a button: btn-sm to btn-xl give it its size, and btn-circle its round shape. |
| fab-openings | They are ways for a fab to open, and take the colors of its button, such as btn-primary. | They are ways for a fab to open, and take the size of its button, such as btn-xl. |
| empty-state | An empty state is quiet gray text so that its button stands out. Color goes on the button. | An empty state has one look, from the iOS text styles; it fills the space it is given. |
| field | A field is the label, help text and error around a control. The control carries the color, and an error is always shown in the error color. | Yes |
| footer | A footer takes the colors of the page, in quieter text. --ab-footer-bg gives it a band of its own color. | Yes |
| gallery | The pictures bring the color. What is around them takes --ab-gallery-room. | The small pictures take --ab-gallery-size, and the large one fills the screen. |
| hero | A hero takes the colors of the page. The buttons and badges in it keep their own. | Yes |
| input-group | The box is an input, so it takes its colors, such as input-primary. | The box is an input, so it takes its sizes, such as input-sm. |
| join | Join only groups other components, and each of them keeps its own color. | Yes |
| kbd | A key should look like a key wherever it appears. | Yes |
| link | Yes | A link takes the size of the text it sits in. |
| list | Rows take the colors of the surface. Put color on what is inside a row, such as an icon or a badge. | Yes |
| loader | It has the color of the page; --ab-loader-color gives it another. | It is as large as the window, or as the box it stands in. |
| mockup | It is a picture of a device: mockup-silver and mockup-material change what it is made of, and --ab-mockup-body takes any color. | It is as wide as its place, up to the real size of the device; --ab-mockup-size makes it smaller. |
| look-switch | It shows the colors a visitor can choose, each in its own dot; its controls take their own colors. | Its chips, its button and its switch take their own sizes. |
| modal | An overlay has no semantic color of its own. Its content carries the color. | Yes |
| navbar | Bars take their colors from the theme and the material, so every screen matches. | Yes |
| navbar-mega | Bars take their colors from the theme and the material, so every screen matches. | It is an item of the bar and takes the bar's size. |
| page-control | Yes | A page control has one size, as on iOS; --ab-page-control-dot changes the size of a dot. |
| refresh | The spinner is gray, as on iOS, so it never competes with the content; --ab-refresh-color changes it. | The spinner has one size, as on iOS; --ab-refresh-size and --ab-refresh-height change it. |
| picker | The value sits on a gray band and the text keeps the color around it, as on iOS. | A picker has one size, as on iOS; --ab-picker-row and --ab-picker-text change it. |
| popover | An overlay has no semantic color of its own. Its content carries the color. | Yes |
| screen | A screen is a whole page of the app, on the page's own background; color goes on what is inside it. | A screen is as wide as the place you give it and as tall as its content. |
| search | The search field takes the look of the bar or page it sits in, as it does on iOS. | Yes |
| sheet | An overlay has no semantic color of its own. Its content carries the color. | A sheet has detents, medium and expanded, instead of sizes. |
| skeleton | A skeleton stands in for content that hasn't loaded, so it stays a quiet gray on any surface. | A skeleton takes the size of what it stands in for: the text inside it, or the size you give it. |
| spinner-kinds | They are kinds of a spinner and take its colors, such as spinner-primary. | They are kinds of a spinner and take its sizes, such as spinner-lg. |
| status-motion | They move a status dot and take its color, such as status-online or status-primary. | They move a status dot and take its size, such as status-lg. |
| stack | A stack only lays out what is inside it, and each thing keeps its own color. | Yes |
| stat | Figures take the colors of the surface. Put color on what is inside a note, such as a badge for the change. | Yes |
| swap | It takes the color of the control it sits in. | It takes the size of the control it sits in: its icons are an icon's size, its words the control's text. |
| icon-grid | Each icon in it has its own color. | Its cells follow the icons: --ab-app-icon-size on the grid changes both. |
| sortable | It has no color of its own. The slot and the line take --ab-sortable-color. | It has the size of the list it sorts. |
| masonry | A layout has no color. What is in it brings its own. | --ab-masonry-size is the smallest width of a column, and the items are as tall as what is in them. |
| split | The panes bring the color. The line takes --ab-split-line and --ab-split-active. | Each pane takes --ab-split-size, and the split has the size of its place. |
| swipe | The actions are buttons, and each takes its own color, such as btn-error for Delete. | A swipe row is as tall as the row inside it. |
| shell | The shell is the layout of the page, not a control, so it has neither colors nor sizes. | The shell is the layout of the page, not a control, so it has neither colors nor sizes. |
| tabbar | Yes | The tab bar has one height, as on iOS. |
| table | Tables take the colors of the surface. Color the content of a cell instead. | Yes |
| tour | An overlay has no semantic color of its own. Its light takes --ab-tour-color. | The card has one size, like a small popover; --ab-tour-max-size gives it another. |
| toolbar | Bars take their colors from the theme and the material, so every screen matches. | Yes |
| file-tabs | It is made of tabs: the color class of the tabs colors it. | It is made of tabs: their size class sizes it, and the cross follows the text. |
| menubar | It is made of the window or the bar it stands in, and its menus take their colors from the theme. | Yes |
| window-bar | It is made of the window it belongs to. Only the close button turns red, and the three beads have the colors people know. | Yes |

Every other component takes both. A component that takes colors names its default in section 2.1.

### 2.9 Surfaces and nesting

1. A surface is a page, a region, a raised thing, or an overlay ([the surface ladder](DESIGN_TOKENS.md#the-surface-ladder)).
   A component takes its level from the slots and has no fill, line, or shadow of its own.
2. One edge has at most two cues: of a tint, a line, and a shadow, pick two.
3. Groups nest at most two deep: a list in a card is fine, a card in a list in a card is not. Inside the second level,
   part things with space or a separator.
4. A line is a separator, a border, or a connector ([Lines](DESIGN_TOKENS.md#lines)), and never a gray of its own.

### 2.10 One main action

An area has one main action, and it is the only button there filled with a color. People see it first.

1. An area is what people take in at one look: a dialog, a sheet, a card, a toolbar, a form, a hero, or a whole screen. A
   button counts for the nearest area around it.
2. The main action takes a color class with no look class: `btn btn-primary`, or `btn btn-error` when it deletes on a
   page. In a dialog or a sheet a red action, such as Delete, is red words on a soft fill, `btn btn-soft btn-error`:
   people stop and read before they delete, and nothing invites the press.
3. The other actions are quiet: `btn`, `btn-ghost`, or a color with `btn-soft` or `btn-outline`.
4. A bar at the top of a page doesn't compete with the page: when it repeats the main action, it uses `btn-soft`.
5. Actions behind a swiped row, app icons and the icons of a dock are the exception. Each has its color, since the color says
   which is which.
6. A button inside another component is a `btn` too, so it takes every style and every feature of the button; the
   component only places it and sizes it. A component keeps a look of its own only for what is not a button by role: a
   day of a calendar, a tab, an option of a segmented control, the mark that removes a chip, a row of a tree or a list,
   a page of a pagination, a menu item, and the keys and helpers in the well of a field.
7. The same goes for every other component inside a component: when a component needs something Abgin already has, it
   uses that component. A count on a tab is an `indicator-item`, a key on a button is a `kbd`, a picture in an option
   is an `avatar`, the bar of an upload is a `progress`. The component may place it and size it, but never draws its
   own. Where there is no element to use, as for the ring of a busy button drawn in its `::before`, the drawing comes
   from one shared file in `src/shared`, as the look of a field and a panel do: the busy ring, the arrow that turns, the
   check and the cross, the clear mark, the magnifier, and the sheet's grabber. A component whose script writes another
   component lists it in `requires` in its JSON, so a selective build takes its CSS too. Every class a script writes also
   stands under `created` there, by the word in people's files that tells the script runs (`gallery openGallery`); the
   Tailwind plugin writes those classes with that word. `node tools/check-drawings.ts`,
   part of the lint, refuses a mark drawn by hand in a component or a style; one that truly belongs to its part is listed
   in `tools/drawing-exceptions.json` with the reason.

The packages don't check this, and print no warning. A browser test checks every example and starter
(`tests/browser/grouping.e2e.ts`), and that no dialog there has a filled red button. In the playground, `?focal=1` on the gallery and on the grouping check
outlines every area with more than one main action.

### 2.11 Grouping and emphasis

What people see as one group, and what they see first, comes from a few cues. Each has one job, and a component uses the
weakest one that does it. [How Abgin groups things](../GROUPING.md) shows the same with examples.

| Cue | Says | Where it is defined |
|---|---|---|
| Space | These belong together | The named [gaps](DESIGN_TOKENS.md#gaps) |
| A tint, a line, a shadow | This is a region, a thing, or on top of the page | [Surfaces and nesting](#29-surfaces-and-nesting) |
| A connector | These follow each other | [Lines](DESIGN_TOKENS.md#lines) |
| The same color and shape | These do the same job | [Semantic colors](#21-semantic-colors), [States](#25-states) |
| The one filled button | Start here | [One main action](#210-one-main-action) |
| Moving together | This is one group | [Motion](#51-motion), rule 9 |

1. **Space comes first.** The space around a group is at least twice the space inside it. Add a tint or a line only when
   space can't do it, for example in a long list.
2. **Every distance between two things has a name.** A component, a starter, and an example use `--ab-gap-tight` to
   `--ab-gap-page`, or a [stack](../components/stack.md), and no length of their own. Padding inside a box is a multiple
   of `--ab-space`. The lint rule `abgin/named-gap` holds the stylesheets to it. The space inside a drawing, such as the
   bars of a chart, is free, and says so: `/* stylelint-disable-next-line abgin/named-gap -- between the bars */`.
3. **One edge.** Text in one column starts on one line, with or without an icon in front of it.
4. **One look for one job.** Two components that show the same state show it the same way. A new component takes the look
   that exists.
5. **Quiet first.** Muted text, plain buttons, and thin lines are the default. Color is for the main action, for what is
   chosen, and for what needs attention.
6. **Room inside a field.** Whatever stands inside a field keeps the same room from its edges and its line: a button such
   as Go, the small buttons that clear, show, or copy, the keys of a stepper, the swatch of a color field, chips, and a
   spinner. The room is `--ab-gap-tight`, or 15% of the field's height in a field too short for it, and it is the same
   in every look: inside the border in box, filled, outline, and solo, and above the line in underline and ghost. What
   stands inside takes its height from the field (the field's height less that room twice), so fields of one size are
   equal in every look, and a button in a field is smaller than a button of the same size on its own. Where it is
   smaller than a whole target, the room around it is no one else's, so it keeps the room a target needs (WCAG 2.5.8).
   A style whose keys stand up, such as Skeuo, leaves room for their side too. Fields share the room as
   `--ab-private-field-inset`, from the field look; `tests/browser/grouping.e2e.ts` measures it in every look and
   size.
7. **Centered by the letters.** A label of one line in a button, chip, tab, segment, page number, avatar, day, menu
   row, badge, key, or tooltip stands in the middle of its part as the eye sees it: as much room above its capitals as
   below its baseline. A font keeps more room above its letters than below, so a box centered by its line box shows the
   text low, by a screen pixel or two. The part includes `/* @include label-line <class> */`
   (`packages/css/src/shared/label-line.css`), which trims the label with `text-box: trim-both cap alphabetic` and
   gives back the room it takes, so no part changes its size. Only a block container can be trimmed: a part that holds
   only text becomes one; a part with an icon, a count, or a key next to its text keeps its flex, and its text goes in a
   `<span>` of its own, which is trimmed. A part whose own mark stands in its flow (a spinner, a check, an arrow) keeps
   its display through `--ab-private-label-flow`. A key centers its letters on the face its style draws, and a style
   whose face sits lower or higher than the box says by how much in `--ab-kbd-face-offset`. Text of more lines, and
   every part in a browser without `text-box`, keep the look they had. `tests/browser/label-center.e2e.ts` measures
   the painted letters at a real 2× scale.
8. **Room at the corners.** A round corner cuts into the padding, so what stands in it comes closer to the edge there
   than along the sides. A roomy container (card, stat, popover, drawer, dialog, sheet, list, widget) pads at least 65%
   of its own radius. A dense one (menu, combobox, command, table, and the `xs` and `sm` sizes) keeps its rows and gets
   less round instead. No container is rounder than 40px. Both numbers are
   [tokens](DESIGN_TOKENS.md#room-at-the-corners), and both follow the style, the theme and the shape dial.
   `tests/browser/corner-room.e2e.ts` measures the painted curve in every style, from square themes to very round
   ones, and fails when a new container is not in it.

## 3. Theme and appearance inheritance

- Theme and appearance values inherit through the DOM. The nearest ancestor-or-self attribute wins.
- Overrides nest to any depth: a `standard` region inside a `glass` page, a `dark` card inside a
  `light` page, or a single button in glass:

```html
<html data-theme="auto" data-style="standard">
  <body>
    <nav class="navbar" data-style="glass">
      <button class="btn btn-primary btn-sm">Sign in</button>
    </nav>
    <section data-theme="dark">
      <article class="card">...</article>
    </section>
  </body>
</html>
```

- Implementation contract (CSS): appearance and theme select values of inherited custom properties;
  component rules read those properties. Selectors never depend on ancestor attribute chains, so
  nesting and per-component overrides work without specificity conflicts.

## 4. Surface roles

Each part of a component is assigned a role. A style draws its material on the roles, so every part in a role gets it,
a new one too ([the Look Contract](../LOOK_CONTRACT.md)). The table shows Standard and Glass; each style of
`@abgin/styles` has its own material for each role. Besides these material roles there is `item`, a row you can
choose in a menu, a bar, a tree or a list, which takes the chosen look of the style.

| Role | Components | Standard appearance | Glass appearance |
|---|---|---|---|
| `bar` | navbar, toolbar, tab bar, segmented control, search, stepper, sidebar | Opaque surface with elevation 2 | Glass (regular material); forms a glass group |
| `overlay` | dropdown menu, popover, tooltip, modal box, drawer, toast | Opaque surface with elevation 3 or 4 | Glass, thicker material |
| `control` | button, checkbox, radio, toggle, range, the tabs' indicator | Solid fills | Glass, tinted by the semantic color modifier. A control placed on another glass surface (for example, a button in a glass navbar) draws no material of its own, only its tint or label |
| `container` | card, table, list, input field background | Opaque surface | Standard material by default (content layer), per the reference guidance against glass in the content layer |
| `text` | display text | Solid text | Glass letters. The Optical engine draws them in the shape of their own letters, never as a box; they get none of the box rules below and mark no children (D-112) |

The role list and its selectors are published as `@abgin/css/surfaces.json`; the styles build reads them from `roles.json`. `data-surface` gives a custom
element a role, or overrides the default role of a component.

Core components (D-90)

- `.btn` is a control surface. Its ghost and link variants have no material, so the engine draws nothing on them.
- `.checkbox`, `.radio`, `.toggle`, and `.range` are control surfaces with `"layer": false` in the manifest: native inputs have no child
  elements, so their material is CSS in every quality. The engine skips every element that cannot host a layer
  (`<input type="submit" class="btn">`), and such an element keeps its CSS material.
- `.card`, `.table`, `.accordion`, `.alert`, `.input`, `.select`, and `.textarea` are containers: opaque, except in pure glass, and
  no reason to load the engine elsewhere. `data-surface="overlay"` (or `bar`, `control`) makes one card a glass surface that holds text of any kind to
  its contrast (D-89).
- `.list`, `.tile` and `.badge` are containers with `"look": false`: in pure glass the engine bends the photo at their rim, and no style
  draws them by their role.
- Links, button groups, progress, spinners, and dividers have no role.

Navigation and overlays (D-95 to D-97)

- `.navbar`, `.toolbar`, and `.tabs-list` are bars, `.tabs-indicator` is a control, and `.dropdown-menu`, `.popover`, `.tooltip`,
  `.modal-box`, `.drawer`, and `.toast` are overlays. They hold text of any kind to its contrast (D-89).
- `data-surface="container"` takes the material from a bar and leaves it to what is in it: with `data-glass-group` the buttons of a toolbar
  merge, and the mark of a tab list is the glass.
- The engine draws what moves with its source: bars in the flow over a declared source, panels in the top layer over a fixed one. Sticky bars,
  modals, drawers, tooltips, toasts, and panels with something to scroll keep the CSS material, which has the same contrast.
- Menus, breadcrumbs, and pagination have no role.

### Nested surfaces (no glass on glass)

A surface placed inside a glass surface draws no material of its own, while explicit appearance
boundaries keep working at any depth. The mechanism is CSS only, so it holds in the `lite` tier:

```css
@layer abgin.design {
  /* Appearance of the parent element, set on the children of every appearance boundary. */
  :root { --ab-private-parent-glass: initial; --ab-private-in-glass: initial; }
  [data-style="glass"] > * { --ab-private-parent-glass: ; }
  [data-style="standard"] > * { --ab-private-parent-glass: initial; }

  /* Generated from the surface manifest: children of a glass surface (every role except container) are
     inside glass. An explicit data-surface replaces the role implied by the class. */
  :where(:is(.navbar, .toolbar, .tabs-list, .tabbar, .sidebar, .btn, .toggle, .segmented, .checkbox, .radio, .range, .dropdown-menu, .popover, .tooltip, .modal-box, .drawer, .toast):not([data-surface]),
    [data-surface="bar"], [data-surface="control"], [data-surface="overlay"]) > * {
    --ab-private-in-glass: var(--ab-private-parent-glass);
  }
  /* A standard boundary restores standard rendering for its subtree. */
  [data-style="standard"] { --ab-private-in-glass: initial; }
  /* Overlays in the top layer start a new glass layer. An overlay outside the top layer stays under its
     glass ancestor's backdrop root, keeps the flag, and uses the opaque material below. */
  :where(:is(.dropdown-menu, .popover, .tooltip, .modal-box, .drawer, .toast):not([data-surface]), [data-surface="overlay"]):where(:popover-open, :modal),
  :where(:popover-open, :modal) > :where(:is(.dropdown-menu, .popover, .tooltip, .modal-box, .drawer, .toast):not([data-surface]), [data-surface="overlay"]) {
    --ab-private-in-glass: initial;
  }

  .btn {
    backdrop-filter: var(--ab-private-in-glass, var(--ab-private-control-filter));
    --ab-btn-bg: var(--ab-btn-tint, var(--ab-private-in-glass, var(--ab-material-control-fill)));
  }
  :where(:is(.dropdown-menu, .popover, .tooltip, .modal-box, .drawer, .toast):not([data-surface]), [data-surface="overlay"]) {
    /* Valid only inside glass (space toggle): the opaque fallback for overlays outside the top layer. */
    --ab-private-overlay-opaque: var(--ab-private-in-glass) var(--ab-color-base-100);
    background-color: var(--ab-private-overlay-opaque, var(--ab-private-in-glass, var(--ab-material-overlay-fill)));
  }
}
```

How it works:

1. Every appearance boundary passes its own appearance to its direct children in
   `--ab-private-parent-glass`: an empty value for glass, the guaranteed-invalid value (`initial`) for
   standard. Boundaries never declare it on themselves, so on every element it holds the appearance of that
   element's parent.
2. The children of a surface set `--ab-private-in-glass` from `--ab-private-parent-glass`. The flag
   therefore turns on exactly when the surface itself renders glass, whatever appearance the child declares.
   Descendants inherit it through any number of wrappers. Every role except `container` and `text` marks its
   children: the selector lists every bar, control, and overlay class of the surface manifest and every
   `data-surface` value except `container` and `text`. An explicit `data-surface` replaces the role implied by the class
   (`:not([data-surface])`), so `<nav class="navbar" data-surface="container">` marks nothing.
3. A `standard` boundary resets the flag, so standard rendering returns at any depth. A `glass` boundary
   keeps the inherited flag: inside a glass surface it stays on, so a redundant `data-style="glass"`
   cannot produce glass on glass; inside standard content it is off, so the region draws its own material.
4. Overlays in the top layer (`:popover-open`, `:modal`, or a direct child of either) reset the flag on
   themselves and start a new glass layer; their children are marked by the surface rule. An overlay outside
   the top layer keeps the inherited flag: inside glass it draws no backdrop filter and uses the opaque
   material through `--ab-private-overlay-opaque`, a space toggle that is valid only while the flag is on.
5. Material properties use `var(--ab-private-in-glass, X)`. When the flag is invalid they get `X`. When it is
   empty, the declaration becomes invalid at computed-value time and the property takes its initial value
   (`none` for `backdrop-filter`, transparent for the background). This is standard CSS custom-property
   behavior.
6. Semantic tints survive: `--ab-btn-tint` is read first, so `btn-primary` keeps its color on a glass bar
   without a second backdrop filter.
7. With a class prefix, the generated selectors use the prefixed attribute and class names
   (`[data-ab-style="glass"] > *`, `.ab-navbar`).

Precedence: the reset `[data-style="standard"]` (specificity 0,1,0) wins over the surface-children
rule (0,0,0). The overlay reset and the surface-children rule both have zero specificity, so the generated
CSS emits the overlay reset after the surface-children rule. The two child-combinator rules on appearance
boundaries are private plumbing for this flag; component styles still never depend on ancestor attributes
(D-13).

Desktop browser tests cover nested controls, custom roles, appearance resets, and overlays in both directions.
The historic CSS-resolution matrix includes prefixed classes and light, dark, and automatic themes (D-55).
Genuine Safari verification remains open.

If an engine mishandles empty custom-property values,
the same pattern works with a non-empty sentinel token that is invalid for every material property (for example
the keyword `abgin-in-glass`), except the opaque overlay fallback, which a keyword cannot express (E11: the
sentinel variant passed every other assertion); if the pattern fails otherwise, nested-surface suppression is
switched off for that engine, so nested surfaces draw their own material. That is a visual degradation
(possible glass on glass), never a loss of content or function.

Limitation: an overlay outside the top layer (for example a positioned fallback where `popover` is not
supported) that sits inside a glass bar is under that bar's backdrop root, so its own backdrop filter would
only see the bar. Such overlays use the opaque material (item 4 above). E11 screenshots confirm both cases in
Chrome and Edge, and in Firefox through an operating-system capture: a top-layer overlay blurs the page behind
it, an overlay outside the top layer inside a glass bar renders opaque, and a forced backdrop filter on such an
overlay sees only the bar.

Authors decide where glass appears by scoping `data-style`: on the root for an all-glass interface, or
only on bars and overlays for the layering the design reference recommends.

### Material presets

A surface role says *what* a surface is; a material preset says *which glass* it uses. They are independent:
any role can use any preset.

| Preset | Use |
|---|---|
| `regular` (default) | Most surfaces; legibility first |
| `clear` | Surfaces over photos and video; applies a dimming layer |
| `frosted` | Text-heavy surfaces such as long menus and sidebars |
| custom name | A preset defined in application CSS |

- Global default: `<html data-material="regular">` (or omit it).
- Subtree: `<header data-material="clear">` over a hero video.
- Per component: `<div class="dropdown-menu menu" popover data-material="frosted">`.
- Emphasis is expressed by semantic color modifiers, not by a preset: `btn-primary` renders as tinted
  glass in any preset.
- Reduced transparency and increased contrast override every preset with an opaque material; forced colors
  removes material effects.
- Preset parameters are documented CSS custom properties
  ([DESIGN_TOKENS.md](DESIGN_TOKENS.md#material-presets)); no shader code or JavaScript is needed.
- Set tokens on a subtree, such as `<section style="--ab-material-opacity: 0.7">`, or directly on a component.
  Built-in legibility floors and the optical label contrast minimum are raise-only.

```html
<header class="navbar" data-style="glass" data-material="clear">
  <a class="navbar-brand" href="/">Studio</a>
  <button class="btn btn-primary btn-sm">Watch</button>
</header>
```

## 5. Behavior independent of appearance

- Keyboard handling, focus management, ARIA state, and dismissal are implemented once, in HTML
  semantics or `@abgin/ui`, and never in the glass engine or a style. No behavior reads which style is on
  (`tools/check-boundaries.ts`).
- The glass engine reads layout and state (for example `aria-expanded`) but never writes ARIA or focus.
- Appearance changes never change element size, layout, or focus order. Glass effects are painted in a
  layer that does not affect layout.

### 5.1 Motion

Motion tells you the interface heard you. In Abgin it is short, quiet, and the same in every component, in both
appearances. Each kind of moment gets one kind of motion:

| Moment | What moves | Timing | Example |
|---|---|---|---|
| Hover | Color and light only | `--ab-duration-fast`, `--ab-ease-standard` | A list row tints under the pointer |
| Press | The control shrinks a little, or its moving part grows | `snappy` spring, and back on release | A button scales to 97% while held |
| Change of state | The part that shows the state travels, and colors fade | `snappy` spring for movement, `--ab-duration-fast` for color | A toggle's knob slides, a tab's indicator glides |
| Keyboard focus | The focus ring fades in | `--ab-duration-fast` | Pressing Tab lands on a field |
| Open | The panel grows out of what opened it | `smooth` spring, or `--ab-duration-normal` with `--ab-ease-emphasized` | A menu grows out of its button, a sheet slides up |
| Close | The same way back, faster | `--ab-duration-fast` | A popover fades and shrinks toward its button |
| Busy | A steady loop | `--ab-duration-loop`, linear | A spinner turns |

Every component follows these rules:

1. **Move with `transform` and `opacity`.** Size and position animate only where nothing around the element is pushed: a
   progress fill inside its track, a toggle's knob, a tab indicator, the floating tab bar, a sheet. The sidebar is the one exception, because
   collapsing it is meant to widen the page.
2. **Take every time and curve from the motion tokens,** and multiply durations by `--ab-motion-scale`. A value such as `0.2s`
   or `ease-in-out` in a component stylesheet is a bug.
3. **Keep it short.** Nothing takes longer than `--ab-duration-slow` (320 ms), except a spring settling and the busy loops.
4. **Close faster than you open,** and leave the way you came in.
5. **Never block input.** A control works while it still moves, and a new change turns the motion around from where it is.
6. **`bouncy` is never a default.** A page or a section can choose it with `data-glass-motion="bouncy"`.
7. **Follow the direction.** Inline movement is multiplied by `--ab-direction-sign`, so it reverses in right-to-left pages.
8. **Reduced motion always wins.** With `data-motion="reduced"` or the system setting, `--ab-motion-scale` is 0: movement
   stops, and only short fades remain.
9. **A group moves as a group.** Items that come or go together take one direction and one curve, and each starts
   `--ab-motion-stagger` (30 ms) after the one before it. The whole group is done within `--ab-duration-slow`, so a long
   one follows more closely. What stays closes the gap on one spring. The content of a panel moves with the panel and has
   no motion of its own.

The items of a menu do this in the stylesheet, and toasts in `@abgin/ui/toast`. For lists of your own, `@abgin/core/motion`
has three functions:

```js
import { enterTogether, leaveTogether, moveTogether } from "@abgin/core/motion";

enterTogether(newRows); // rows you just added come in
await leaveTogether(archived); // rows leave to the end side and are removed, and the rest close the gap
moveTogether(list.children, () => list.append(row)); // rows glide to their new places after a change
```

When a framework owns the rows, pass `remove` to `leaveTogether` and change your data there.

The unit tests check rules 1 and 2 for every stylesheet. The [design tokens](DESIGN_TOKENS.md#motion) list the durations,
curves, and springs.

### 5.2 Touch

Most people will meet Abgin on a phone, so every component follows these rules:

1. **Big enough to hit.** A control's target is at least `--ab-target-min` (24 px), and `--ab-target-coarse` (44 px) on a
   touch screen, even when the control looks smaller. Fields, checkboxes, radios, chips and the remove button of a chip,
   the segmented control, the sidebar, and the navbar do this today. Check it by hit testing, not by the box: on a touch
   screen every point of a 44 px square over the control lands on it (`chip.e2e.ts` does this for the remove button).
   A round control may lose the corners of that square, as a 44 px circle does.
2. **Targets don't overlap.** Where the targets of two controls that do different things would cross, the one painted
   last takes the tap, so the other is smaller than it looks. Keep them 8 px apart on a touch screen, or stop a
   control's target where its neighbour begins, as the remove button of a chip stops at the chip's end. Choices of one
   group may touch: the stars of a rating, a row of swatches, the chips of one row, the rows of a menu, a list or a tree.
3. **Clear of the notch and the home indicator.** Bars, sheets, drawers, and toasts add `env(safe-area-inset-*)` to their
   padding or offsets. The page needs `viewport-fit=cover` in its viewport meta tag for the insets to apply.
4. **Press feedback comes from the component,** not from the browser's gray tap highlight, a rectangle that ignores the
   control's shape. The base styles turn the highlight off for the whole page (`-webkit-tap-highlight-color:
   transparent` on the root), so every control shows its own press state, and that state works on iPhone, where
   `:active` alone is not reliable.
5. **No double-tap zoom on controls people tap quickly,** such as a stepper's buttons: they use `touch-action: manipulation`.
6. **Full-height surfaces use `dvh`, not `vh`,** so the browser's address bar never covers them.
7. **Dragging is a shortcut, never the only way.** A sheet you can pull down also closes with a button and the Escape key,
   and the actions of a row you can swipe are buttons that Tab and screen readers reach without swiping.

## 6. JavaScript requirements in the standard appearance

The release catalog (section 13) lists the JavaScript need of every component. This table gives the
reasoning for the components whose needs are not obvious.

| Component | Native basis | JavaScript | Reason |
|---|---|---|---|
| Button | `<button>`, `<a>` | None | Native semantics |
| Input | `<input>`, `<textarea>` | None | Native; `field-sizing` auto-growth is progressive (Newly available 2026-06) |
| Select | `<select>` | None | Native; the list is drawn with `appearance: base-select` where the browser and a mouse allow it (Limited: not in Firefox; D-130) |
| Toggle | `<input type="checkbox" role="switch" switch>` | Optional | A native checkbox with the switch role. `@abgin/ui/toggle` lets you drag the knob and keeps its speed when you flip it twice; without it the knob still slides. Safari's `switch` attribute adds the haptic tick on iPhone (Limited) |
| Checkbox, radio | `<input>` | None | Native |
| Field (label, hint, and error wrapper) | `<label>` | Optional | Static. `@abgin/ui/field` writes the error of a `field-validate` in your words, connects it to the control, and moves the focus to the first wrong field |
| Input group | `<div>` around a control | Optional | Icons, units, states and the label inside are CSS. `@abgin/ui/input-group` shows, clears, copies and counts; `@abgin/ui/input-rules` ticks off what a password needs |
| Card | `<article>` or `<div>` | None | Static |
| Menu (links and expandable navigation) | `<ul>`, `<details>`, `<summary>` | None for navigation | Native links and disclosure |
| Table | `<table>` | None | Static; scroll wrapper is focusable |
| Data table | `<section>` around a `<table>` | Optional | The rows read and scroll without a script. The browser can't sort, search, or page rows, or choose several with Shift, so `@abgin/ui/data-table` does it with the rows in the page, or asks the application for others with `abgin:rows` |
| Navbar | `<nav>`, `<details>` or `popover` for the collapsed menu | None | Native disclosure |
| Accordion | `<details name>` | None | Exclusive groups via `name` (Newly available 2024-09); without it several panels may open |
| Modal | `<dialog>` | Optional | Invoker commands (`command="show-modal"`, Newly available 2025-12) open dialogs without script; `@abgin/ui/modal` provides a fallback and light dismiss (`closedby` is Limited: not in Safari) |
| Dropdown menu (`role="menu"`) | `popover` + `<button popovertarget>` | Required | Menu keyboard pattern (arrow keys, typeahead) needs script; positioning is CSS anchor positioning, with a script where it is missing or wrong (D-94) |
| Disclosure dropdown (list of links) | `popover` | None (positioning script optional) | Native show and hide |
| Context menu | `popover` with `role="menu"` | Required | The browser has no way to open a popover from a right click or a long press; the script also places it at the point and gives it the menu keys |
| Picker (wheels) | radio inputs in a `<fieldset>` | Optional | Each wheel scrolls and snaps without a script, and a click or the arrow keys check a row. The browser cannot tell which row stopped in the middle, so `@abgin/ui/picker` checks it, turns a wheel to the row you pick, lets a mouse drag a wheel, and moves past rows you cannot choose |
| Screen | a `<section>` with an id for each screen, opened by links to `#its-id` | Optional | The address picks the screen with `:target`, and the back button goes back, without a script. Moving between screens the iOS way needs both on the page at once, each at its own scroll, so `@abgin/ui/screen` slides them, follows a swipe from the edge, grows a card into its screen, and keeps the way back and the scroll positions in the history |
| Carousel | `<section>` around a row that scrolls sideways | Optional | The row scrolls and stops at each item without a script, with a finger, a trackpad, or the arrow keys. A mouse has no way to scroll it a page at a time, so `@abgin/ui/carousel` shows previous and next buttons, glides a page with each, and turns off the one that can go no further |
| Tree view | `<ul>` of folders made of `<details>`, and files that are links or buttons | Optional | Folders open and close with a click or Enter, and Tab goes from row to row, without a script. A long tree then takes many Tab presses to get past, and the browser has no arrow keys for it, so `@abgin/ui/tree` makes it one Tab stop, moves from row to row with Up and Down, opens and closes folders with the arrows along the line, and goes to a row when you type its first letters |
| Page control | `<nav>` of links to the pages of a row that scrolls sideways | Optional | Each dot is a link, so a click scrolls the row to its page without a script. The browser cannot tell which page is on show, so `@abgin/ui/page-control` lights its dot as the row scrolls, glides to a page without changing the address, and makes the dots one Tab stop with the arrow keys |
| Pull to refresh | a `<div>` with `aria-busy` | Optional | `aria-busy="true"` makes room above the content and turns the spinner without a script, so a Refresh button can show it. The browser has no gesture for a list of the page, only its own reload of the whole page, so `@abgin/ui/refresh` follows a finger that pulls the top of the list down, starts the update once the pull is far enough, and tells the page with `abgin:refresh` |
| Combobox | `<input list>` with a `<datalist>` | Optional | The browser shows the datalist in a popup of its own, with no way to style it. `@abgin/ui/combobox` shows the suggestions in a list of the page instead, filters them as you type, and moves through them with the arrow keys, while the focus stays in the field |
| File input | `<input type="file">` | Optional | The field opens the picker and takes dropped files by itself, in a zone too. The browser shows only the name of one file, or how many, so `@abgin/ui/file-input` lists the chosen files with a preview, the size, and a button to remove each, and lets a drop land anywhere in the zone |
| Cropper | `<img>` in a `<div>`, or `<input type="file">` | Required | The browser has no way to cut a picture. `@abgin/ui/cropper` moves, zooms and turns it under a frame and writes the part that stays, and `@abgin/ui/crop-field` opens it in a dialog between choosing a file and the `change` the page hears |
| Calendar (date picker) | `<input type="date">` | Required | The browser's own date input opens a month in a popup it draws itself, and only for a moment. `@abgin/ui/calendar` keeps a month on the page instead, drawn from the input in the page's language and calendar, and keeps the two in step; without it the native input shows |
| Date field | `<input type="date">` or `<input type="time">`, two date inputs for a range | Optional | The browser's own date and time inputs open a picker it draws itself, in its own look, and never a range. `@abgin/ui/date-field` adds a button that opens the calendar or a list of times in the look of the page, keeps two dates in one box for a range, and types the date in the page's language; without it the native inputs show and send the same values |
| Command palette | `<dialog>` with a search field and lists of links and buttons | Required | A dialog opens without a script, but the browser can't search its rows or open it from a key on the keyboard. `@abgin/ui/command` keeps the rows that match what you type, marks the best one, moves the mark with the arrow keys while the keyboard stays in the field, runs the row on Enter, and opens the palette with ⌘K or Ctrl+K from anywhere on the page. Without the script the field stays hidden, and the dialog is a plain list of links and buttons |
| Tabs | `role="tablist"` | Required | Arrow-key navigation and selection state |
| Tooltip | `popover="manual"` | Required | Show on hover and focus, hide on Escape; `popover="hint"` and interest invokers are Limited |
| Toast | live region | Required | Timing and queueing |
| Drawer | `<dialog>` | Optional | Same as modal; swipe gestures optional |

Buttons, tabs, and ghost fields use typed CSS custom properties to animate interactive colors. Browsers without
that support apply the same colors immediately. Focus indicators and selection marks remain visible.

## 7. Accessibility contract

The shared contracts (keyboard, focus, names, direction, responsive layout, preferences, touch, transforms) are in
[ACCESSIBILITY.md](ACCESSIBILITY.md). Each component must document and test the following requirements.

1. Role and accessible name source (visible label, `aria-label`, or `aria-labelledby`).
2. Keyboard interaction, following the WAI-ARIA Authoring Practices pattern where one exists [P1].
3. Focus behavior: visible `:focus-visible` indicator meeting the focus tokens; focus order; focus return
   after dismissal.
4. Contrast in every theme and appearance, including over the glass test backdrops (see
   [QUALITY_STRATEGY.md](QUALITY_STRATEGY.md#accessibility)).
5. Target size: at least 24 by 24 CSS pixels for every pointer target (WCAG 2.2 success criterion
   2.5.8) [P2]; 44 CSS pixels where `pointer: coarse`.
6. Behavior with reduced motion, reduced transparency, increased contrast, and forced colors.
7. No information conveyed by color, motion, or transparency alone.

## 8. RTL and direction

1. Layout uses logical properties only (`margin-inline-start`, `inset-inline-end`, `padding-block`).
   Physical properties need a comment explaining why they are physical.
2. Direction-dependent glyphs (breadcrumb separators, "next" arrows, disclosure chevrons that point
   inline) mirror with `mirror-rtl`. Symmetric and vertical glyphs do not.
3. Keyboard: in horizontal widgets, the arrow that points toward the inline end moves to the next item,
   so in RTL `ArrowLeft` moves to the next tab. `@abgin/ui/keyboard` implements this mapping and browser
   tests cover it. Validation with RTL users and screen readers remains open.
4. Motion: inline-axis transitions use `--ab-direction-sign` (`1` in LTR, `-1` in RTL), so a drawer
   opening from the inline start slides the correct way in both directions.
5. Popovers and menus position relative to inline start and end; their fallback positioning script reads
   the resolved direction when it places (`@abgin/ui/direction`).
6. Mixed content: component text inherits `dir`; numbers and code in RTL text use `<bdi>` or `dir="ltr"`
   where needed (documentation guidance).

## 9. Responsive variants

- With `@abgin/tailwind`, every variant of Tailwind applies to every component class: responsive (`md:btn-lg`), state
  (`hover:btn-outline`), and theme (`dark:btn-accent`) (D-101).
- To use responsive class variants, use the Tailwind plugin. Standalone CSS supports responsive layout through
  the component rules and application CSS (D-26).
- Components adapt internally with container queries where layout depends on available space (for
  example, a navbar collapsing its menu). `class="responsive"` makes any element the `abgin` query container.
- The widths, reflow rules, and target sizes every component meets are in
  [ACCESSIBILITY.md](ACCESSIBILITY.md#6-responsive-layout).

## 10. Examples

The examples show markup only. The components are documented in [docs/components](../components/README.md).

### 10.1 Button

```html
<button class="btn btn-primary btn-lg">Save changes</button>
<button class="btn btn-outline btn-sm" aria-pressed="false">Bold</button>
<button class="btn btn-ghost btn-circle" aria-label="Close">
  <svg aria-hidden="true" focusable="false"><!-- icon --></svg>
</button>
<a class="btn btn-link" href="/terms">Terms</a>
<button class="btn btn-primary" aria-busy="true">Save changes</button>
```

### 10.2 Input

```html
<div class="field">
  <label class="field-label" for="email">Email</label>
  <input class="input" id="email" type="email" name="email" required autocomplete="email"
         aria-describedby="email-hint">
  <p class="field-hint" id="email-hint">We never share your address.</p>
</div>

<div class="field">
  <label class="field-label" for="code">Verification code</label>
  <input class="input input-error" id="code" name="code" inputmode="numeric"
         autocomplete="one-time-code" aria-invalid="true" aria-describedby="code-error">
  <p class="field-error" id="code-error">Enter the 6-digit code from the email.</p>
</div>
```

The label element contains only the label text, so the hint and error are descriptions
(`aria-describedby`), not part of the accessible name. `input-error` is a color modifier; it never replaces
`aria-invalid`.

### 10.3 Select

```html
<div class="field">
  <label class="field-label" for="country">Country</label>
  <select class="select select-sm" id="country" name="country" autocomplete="country-name">
    <option value="IR">Iran</option>
    <option value="DE">Germany</option>
  </select>
</div>
```

### 10.4 Toggle

```html
<label class="field field-inline">
  <input class="toggle toggle-success" type="checkbox" role="switch" switch checked>
  <span class="field-label">Notifications</span>
</label>
```

`switch` turns on the haptic tick in Safari on iPhone; other browsers ignore it.

### 10.5 Card

```html
<article class="card">
  <img class="card-media" src="cover.jpg" alt="">
  <div class="card-body">
    <h2 class="card-title">Quarterly report</h2>
    <p>Revenue grew in every region.</p>
    <div class="card-actions">
      <a class="btn btn-primary btn-sm" href="/report">Open</a>
    </div>
  </div>
</article>
```

### 10.6 Modal

```html
<button class="btn" command="show-modal" commandfor="confirm">Delete</button>
<dialog class="modal" id="confirm" aria-labelledby="confirm-title">
  <form class="modal-box" method="dialog">
    <h2 class="modal-title" id="confirm-title">Delete this file?</h2>
    <p>This cannot be undone.</p>
    <div class="modal-actions">
      <button class="btn btn-ghost" value="cancel">Cancel</button>
      <button class="btn btn-soft btn-error" value="delete">Delete</button>
    </div>
  </form>
</dialog>
```

For a short question with two or three answers, add `modal-alert` to the dialog and `role="alertdialog"`. The box gets
narrow and round, and its buttons become capsules across its width, as alerts on a phone are.

### 10.7 Dropdown menu

```html
<div class="dropdown">
  <button class="btn" popovertarget="file-menu" aria-haspopup="menu">File</button>
  <ul class="dropdown-menu menu" id="file-menu" popover role="menu">
    <li role="none"><button class="menu-item" role="menuitem">New</button></li>
    <li role="none"><button class="menu-item" role="menuitem">Open</button></li>
  </ul>
</div>
```

Requires `@abgin/ui/dropdown` for the menu keyboard pattern and positioning fallback.

### 10.8 Tabs

```html
<div class="tabs tabs-outline">
  <div class="tabs-list" role="tablist" aria-label="Account">
    <button class="tab" role="tab" id="t1" aria-controls="p1" aria-selected="true">Profile</button>
    <button class="tab" role="tab" id="t2" aria-controls="p2" aria-selected="false" tabindex="-1">Security</button>
  </div>
  <div class="tabs-panel" role="tabpanel" id="p1" aria-labelledby="t1">...</div>
  <div class="tabs-panel" role="tabpanel" id="p2" aria-labelledby="t2" hidden>...</div>
</div>
```

Requires `@abgin/ui/tabs`. Server-rendered initial state keeps the selected panel visible without script.

### 10.9 Navbar

```html
<nav class="navbar" aria-label="Main">
  <a class="navbar-brand" href="/">Abgin</a>
  <ul class="navbar-items">
    <li><a class="navbar-link" href="/docs" aria-current="page">Docs</a></li>
    <li><a class="navbar-link" href="/blog">Blog</a></li>
  </ul>
  <div class="navbar-end">
    <button class="btn btn-primary btn-sm">Sign in</button>
  </div>
</nav>
```

### 10.10 Table

```html
<div class="table-scroll" role="region" aria-label="Invoices" tabindex="0">
  <table class="table table-zebra table-sm">
    <caption>Invoices, last 30 days</caption>
    <thead><tr><th scope="col">Number</th><th scope="col">Amount</th></tr></thead>
    <tbody><tr><td>1042</td><td>120.00</td></tr></tbody>
  </table>
</div>
```

### 10.11 Right-to-left example

The same classes, with Persian content, to show that direction needs no markup change:

```html
<nav class="navbar" dir="rtl" lang="fa" aria-label="اصلی">
  <a class="navbar-brand" href="/">آبگین</a>
  <button class="btn btn-primary btn-sm">ورود</button>
</nav>
```

## 11. Component-specific modifiers

Components may define additional modifiers only when no shared vocabulary fits (for example
`table-zebra`, `tabs-outline`). Each must be documented with the component and must not reuse a
reserved word with a different meaning. Examples include `join-vertical`, `field-inline`, `table-scroll`,
`table-zebra`, `navbar-floating`, `navbar-sticky`, `drawer-end`, and `drawer-block-end`. The documented parts
`field-error` and `navbar-link` use reserved words as exceptions (D-88, D-95).

## 12. Public API surface

The following are public API, versioned with semantic versioning:

1. Class names: base classes, modifiers, and parts.
2. Configuration attributes and their values (section 2.6).
3. System and component custom properties (`--ab-*`).
4. JavaScript exports of `@abgin/core`, `@abgin/ui`, `@abgin/glass`, and `@abgin/styles/engine`, and the events listed in
   `@abgin/ui/events`.
5. The surface manifest format, `classes.json`, and `components.json`.

Internal custom properties use the `--ab-private-` prefix and may change in any release.

## 13. Release catalog

The 31 components marked **Required** ship in the default stylesheets. **Implemented optional** components ship
as selective stylesheets. **Optional** identifies unimplemented candidates, and **Deferred** identifies work
outside the current catalog.

Every Required component must provide:

1. The standard appearance, defined by this standard and the tokens.
2. Glass-appearance rules through its surface role (section 4), or no material of its own when the role
   column shows "none".
3. RTL and LTR behavior (section 8).
4. The accessibility contract (section 7), following the Authoring Practices pattern where one exists.
5. The shared modifier families listed for it, with no component-specific synonym.
6. Documentation and the tests required by [QUALITY_STRATEGY.md](QUALITY_STRATEGY.md).

Columns: **JS** is JavaScript needed in the standard appearance (None, Optional, Required); **Role** is the
surface role; **Modifiers** lists the shared families (color, size, variant, shape, layout).

### Actions

| Component | Classes | Native basis | JS | Role | Modifiers | Status |
|---|---|---|---|---|---|---|
| Button | `btn` | `<button>`, `<a>` | Optional (busy, done, failed and progress while work runs, one send per form, and actions you hold or press twice to confirm) | control | color, size, variant, shape, layout | Required |
| Button extras | `btn-label`, `btn-sub`, `btn-fold`, `btn-count`, `btn-dot`, `btn-kbd`, `btn-external`, `btn-dash`, `btn-split`, `btn-split-toggle`, `btn-say`, `btn-hold`, `btn-copy` | Elements inside a `<button>` or `<a>` with `btn` | None | none | none | Implemented optional |
| Chip | `chip`, `chip-remove`, `chip-group`, `chip-filter`, `chip-reset` | `<label>` around a checkbox or radio button, `<button aria-pressed>`, or a `<span>` with a remove button; a `<fieldset>` of checkbox chips for filters | Optional (keeps the chosen chip of a row of filters in view) | none | color, size, variant | Implemented optional |
| Swap | `swap`, `swap-theme`, `swap-on` | two pieces in a `<button>` with `aria-pressed` or `aria-expanded`, or beside a checkbox in a `<label>` | Optional (the light and dark switch: follows the system until you choose, remembers the choice) | none | none | Implemented optional |
| Tile | `tile`, `tile-media`, `tile-label`, `tile-group` | `<a>` or `<button>` holding a picture and a label, or a `<label>` around a radio button or checkbox | None | none | color, size, variant | Implemented optional |
| Button group | `join`, `join-item`, `join-vertical` | element with `role="group"` | None | none; glass group | size | Required |
| Floating action button | `fab`, `fab-start`, `fab-icon`, `fab-dial`, `fab-action` | `<button>` or `<a>`, with `btn`; a speed dial is a `<button aria-expanded>` and a `<menu>` of buttons | None | none; the button is the control | none | Implemented optional |
| FAB openings | `fab-morph`, `fab-quarter`, `fab-half`, `fab-row` | the `<button>` of a `fab` that opens a `fab-dial` | None | none | none | Implemented optional |
| Link | `link` | `<a>` | None | none | color | Required |
| Segmented control | `segmented`, `segmented-item` | radio inputs in a `<fieldset>` | None | bar | color, size, layout | Implemented optional |

### Form controls

| Component | Classes | Native basis | JS | Role | Modifiers | Status |
|---|---|---|---|---|---|---|
| Search field | `search`, `search-icon`, `search-input`, `search-clear` | `<form role="search">` with `<input type="search">` | None | bar | size | Implemented optional |
| Field | `field`, `field-label`, `field-hint`, `field-error`, `field-optional`, `field-inline`, `field-validate`, `field-box`, `field-filled`, `field-outline`, `field-underline`, `field-ghost`, `field-solo`, `field-solo-filled`, `field-solo-inverted` | `<label for>` with a wrapper, or `<fieldset>` and `<legend>` | Optional (error messages that show by themselves, in your words) | none | size, variant | Required |
| Input | `input` | `<input>` | None | container | color, size | Required |
| Textarea | `textarea` | `<textarea>` | None | container | color, size | Required |
| Select | `select` | `<select>` | None | container | color, size | Required |
| Checkbox | `checkbox` | `<input type="checkbox">` | None | control | color, size | Required |
| Radio | `radio` | `<input type="radio">` | None | control | color, size | Required |
| Toggle | `toggle` | `<input type="checkbox" role="switch" switch>` | Optional (drag, springs) | control | color, size | Required |
| Range | `range` | `<input type="range">` | None | control (knob) | color, size | Required |
| Input group | `input-group`, `input-addon`, `input-float`, `input-bar`, `input-action`, `input-reveal`, `input-clear`, `input-copy`, `input-count`, `input-rules` | `<div>` around an `<input>`, `<textarea>` or `<select>` | Optional (show, clear, copy, count, password rules) | none | none | Implemented optional |
| Knob | `knob`, `knob-input`, `knob-value`, `knob-label` | `<input type="range">` in a wrapper, with an optional value and label | Optional (lets you drag the dial; a plain slider where scripts are off) | none | color, size | Implemented optional |
| Stepper | `stepper`, `stepper-button`, `stepper-input` | `<input type="number">` between two `<button>` | Required (the buttons step the input) | bar | color, size | Implemented optional |
| File input | `file-input`, `file-input-zone`, `file-input-list`, `file-input-item`, `file-input-thumb`, `file-input-name`, `file-input-remove` | `<input type="file">`, in a `<label>` for a drop zone | Optional (the whole zone takes drops and lights up, the chosen files are listed and can be removed) | container | color, size | Implemented optional |
| Rating | `rating` | radio inputs in a `<fieldset>`, or a `<meter>` to show a score | None | none | color, size | Implemented optional |
| Combobox | `combobox`, `combobox-list`, `combobox-option` | `<input list>` with a `<datalist>` | Optional (a list of the page instead of the browser's popup, filtering, arrow keys) | overlay | none | Implemented optional |
| Picker (wheels) | `picker`, `picker-wheel`, `picker-item`, `picker-label` | radio inputs in a `<fieldset>`, one group per wheel | Optional (checks the row that stops on the band, mouse drag, moves past rows you cannot choose) | none | none | Implemented optional |
| Code entry | `code-entry` | `<input inputmode="numeric" autocomplete="one-time-code" maxlength>` in a `<div>` | Optional (rings the box the next character goes in, with a caret in the middle) | none | color, size | Implemented optional |
| Color field | `color-field`, `color-field-swatch`, `color-field-code` | `<input type="color">` beside a text `<input>` for its code | Optional (keeps the swatch and the code in step, reads short and named codes, takes a preset from a color well group) | bar | color, size | Implemented optional |
| Color well | `color-well`, `color-well-group` | `<input type="color">`, or radio inputs in a `<fieldset>` for a few colors to choose from | None | none | color, size | Implemented optional |
| Date picker (calendar) | `calendar`, `calendar-header`, `calendar-title`, `calendar-button`, `calendar-grid`, `calendar-week`, `calendar-weekday`, `calendar-weeks`, `calendar-day` | `<input type="date">`, which the script turns into a month of days | Required (draws the month from the input, moves with the keys, keeps the two in step) | none | color | Implemented optional |
| Date field | `date-field`, `date-field-button`, `date-field-box`, `date-field-part`, `date-field-dash`, `date-field-panel`, `date-field-presets`, `date-field-foot`, `date-field-summary`, `date-field-times`, `date-field-time` | `<input type="date">`, two for a range, or `<input type="time">`, in a `<div>` | Optional (a button that opens a calendar or a list of times beside the field, or as a sheet on a phone; typing with the date format; quick choices) | overlay | none | Implemented optional |

#### A form keeps what people put in it

An error never costs anyone what they typed or chose. When the browser refuses a form, or a server answers with an
error (`setCustomValidity()` and `reportValidity()`), every control keeps its value, and so does what Abgin draws
over it: the chips of a select of many and of a tags field, the day of a calendar, the number of a stepper. The first
wrong field takes the focus and says why under it. Only a reset of the form empties it. No behavior clears, redraws
from scratch, or reloads a control because of an error. `tests/browser/form-data.e2e.ts` checks it.

### Data display

| Component | Classes | Native basis | JS | Role | Modifiers | Status |
|---|---|---|---|---|---|---|
| Card | `card`, `card-media`, `card-body`, `card-title`, `card-actions` | `<article>` | None | container | color, size, variant | Required |
| Table | `table`, `table-scroll`, `table-zebra` | `<table>` | None | container | size | Required |
| Data table | `data-table`, `data-table-bar`, `data-table-title`, `data-table-selection`, `data-table-tools`, `data-table-sort`, `data-table-select`, `data-table-details`, `data-table-row-link`, `data-table-foot`, `data-table-pin-start`, `data-table-pin-end` and [the rest](../components/data-table.md#classes) | `<section>` around a `<table>` in its `table-scroll` | Optional (sorts, chooses rows, searches, filters, pages, opens rows, and asks a server for rows) | none | color | Implemented optional |
| Badge | `badge` | `<span>` | None | none | color, size, variant | Required |
| Accordion | `accordion`, `accordion-item` | `<details name>` | None | container | size | Required |
| Avatar | `avatar`, `avatar-group` | `<img>`, or a `<span>` with initials | None | none | color, size, shape | Implemented optional |
| Chart | `chart`, `chart-bars`, `chart-line`, `chart-split`, `chart-heat`, `chart-days`, `chart-values`, `chart-plain`, `chart-scale`, `chart-average`, `chart-legend`, `chart-name`, `chart-name-row` | `<div>` read as a list, with an `<i>` for each number: its name and the number in words | Optional (draws the numbers of `data-values`, with a scale, names, a tooltip and the arrow keys) | none | color, size | Implemented optional |
| Chat | `chat`, `chat-group`, `chat-mine`, `chat-avatar`, `chat-stack`, `chat-meta`, `chat-name`, `chat-time`, `chat-bubble`, `chat-day`, `chat-quote`, `chat-reactions`, `chat-typing`, `chat-answer`, `chat-now`, `chat-steps` | `<ol>` of messages, a `<li>` for each run from one person, with a `<time>` in each | None | none | none | Implemented optional |
| Fog | `fog`, `fog-page`, `fog-words`, `fog-clear` | `<div>` with an `<img>` | Optional (the glass people wipe, drawn with WebGL 2); without it a plain mist | none | none | Implemented optional |
| Handwriting | `handwriting` | Any element with words | Optional (the hand that writes); without it a script font | none | size | Implemented optional |
| Beads | `beads`, `beads-garland`, `beads-curtain`, `beads-label`, `beads-seed` | `<ul>` or `<ol>` with an `<li>` for each bead, whose first element is the bead | Optional (swinging, pulling, taking off); without it they hang still | none | none | Implemented optional |
| Voice message | `voice`, `voice-recorder`, `voice-play`, `voice-sign`, `voice-bars`, `voice-time`, `voice-says`, `voice-cancel`, `voice-done` | `<div>` around an `<audio>`; the bars are an `<input type="range">` | Required (the bars, the row that records); without it the browser's own player | none | none | Implemented optional |
| Composer | `composer`, `composer-large`, `composer-add`, `composer-files`, `composer-send` | `<form>` around an input group with a `<textarea>`, an `<input type="file">` and one `<button>` | Optional (Enter sends, the files as chips, stop); without it a plain form | none | none | Implemented optional |
| Sortable | `sortable`, `sortable-handle`, `sortable-empty`, `sortable-tilt`, `sortable-stretch`, `sortable-line`, `sortable-plain`, `sortable-layer`, `sortable-lane`, `sortable-slot`, `sortable-lift` | `<ul>`, `<ol>`, `<div>`, `<tbody>` with a `<button>` as the handle | Optional (drag, keyboard and touch; Livewire and Alpine bring their own) | overlay (the item in the hand) | none | Implemented optional |
| Masonry | `masonry`, `masonry-ordered`, `masonry-two`, `masonry-full` | `<div>`, `<ul>` or `<ol>` around any elements | Optional (the places in browsers without grid lanes, and the motion); without it a grid with rows | none | none | Implemented optional |
| Split panes | `split`, `split-vertical`, `split-pane`, `split-rail`, `split-label`, `split-grip`, `split-gap`, `split-quiet`, `split-stack`, `split-handle`, `split-grabber` | `<div>` with panes of any element | Optional (the lines, drag and keyboard); without it the panes stand in their sizes | none | none | Implemented optional |
| Gallery | `gallery`, `gallery-grid`, `gallery-rows`, `gallery-columns`, `gallery-iris`, `gallery-curtain`, `gallery-sharp`, `gallery-fade`, `gallery-page`, `gallery-dark`, `gallery-blur`, `gallery-view`, `gallery-room`, `gallery-track`, `gallery-slide`, `gallery-photo`, `gallery-bar`, `gallery-count`, `gallery-close`, `gallery-in`, `gallery-out`, `gallery-previous`, `gallery-next`, `gallery-foot`, `gallery-caption`, `gallery-strip` | Any element around `<a href>` with an `<img>` in it, and a `<dialog>` that the script makes | Optional (opens the photo over the page, zooms and pulls it; without it the link opens the photo) | none | none | Implemented optional |
| Swipe actions | `swipe`, `swipe-actions` | `<li>` or `<div>` around a row and its `<button>` actions | Optional (mouse drag, one open row, tap and Escape to close) | none | none | Implemented optional |
| Grouped list | `list`, `list-section`, `list-header`, `list-row`, `list-leading`, `list-content`, `list-trailing`, `list-chevron`, `list-check`, `list-plain` | `<ul>`, `<ol>` | None | none | size | Implemented optional |
| Code | `code-block`, `code-inline`, `code-caption`, `code-label`, `code-scroll`, `code-block-terminal`, `code-block-numbered`, `code-line`, `code-line-highlight`, `code-line-added`, `code-line-removed` | `<code>`, `<pre>`, `<figure>` | None | none | none | Implemented optional |
| Keyboard key | `kbd`, `kbd-group`, `kbd-sm`, `kbd-lg` | `<kbd>` | None | none | size | Implemented optional |
| Image shape | `cutout`, `cutout-circle`, `cutout-squircle`, `cutout-hexagon`, `cutout-diamond`, `cutout-arch`, `cutout-flower`, `cutout-blob` | `<img>`, `<video>`, `<canvas>`, or `<svg>`: the picture itself | None | none | shape | Implemented optional |
| Icon | `icon`, `icon-mask`, `icon-flip`, `icon-spin` | `<svg>`, `<img>`, `<i>`, `<span>` | None | none | color, size | Implemented optional |
| Display text | `display-text` | any text element, such as `<time>` or `<h1>` | Optional (paints a new text at once in Glass) | none; glass letters | color, size | Implemented optional |
| Statistic | `stat`, `stat-plain` | `<dl>`, with a `<div>` around the `<dt>` and `<dd>` of each figure | None | container | size | Implemented optional |
| Countdown | `countdown`, `countdown-unit`, `countdown-value`, `countdown-digit`, `countdown-text`, `countdown-label` | `<div role="timer">` with a part for each unit: its number and its word | Optional (counts down every second, rolls the digits, says the numbers to a screen reader) | none | size | Implemented optional |
| Cropper | `cropper`, `cropper-tools`, `cropper-stage`, `cropper-picture`, `cropper-frame`, `cropper-corners`, `cropper-row`, `cropper-shapes`, `cropper-sliders`, `cropper-slider`, `cropper-turn`, `cropper-flip`, `cropper-reset`, `cropper-dialog` | `<div>` around an `<img>`, or `<input type="file" data-crop>` and a `<dialog>` that the script makes | Required (cuts the picture; without it the whole picture shows and is sent) | none | none | Implemented optional |
| Compare | `compare`, `compare-item`, `compare-range`, `compare-handle`, `compare-label`, `compare-vertical` | `<input type="range">` beside the two versions | Required (moves the line, adds the handle) | none | none | Implemented optional |
| Mockup | `mockup`, `mockup-phone`, `mockup-tablet`, `mockup-laptop`, `mockup-window`, `mockup-browser`, `mockup-hole`, `mockup-long`, `mockup-signs`, `mockup-landscape`, `mockup-bare`, `mockup-full`, `mockup-desktop`, `mockup-silver`, `mockup-material`, `mockup-screen`, `mockup-status`, `mockup-bar`, `mockup-title`, `mockup-address` | <div> around the content, or around an <iframe> | None | container, bar | none | Implemented optional |
| Contents list | `toc`, `toc-title`, `toc-list`, `toc-part`, `toc-sticky` | `<nav>` with an `<ol>` of links | Optional (marks the part that is read, writes the list) | none | color, size | Implemented optional |
| Timeline | `timeline`, `timeline-icon` | `<ol>`, with a `<time>` in each item and `aria-current="time"` on now | None | none | color, size | Implemented optional |
| Carousel | `carousel`, `carousel-track`, `carousel-item`, `carousel-previous`, `carousel-next`, `carousel-center` | `<section>` around a row of items that scrolls sideways, with `<button>`s for previous and next | Optional (shows the previous and next buttons and makes them go a page at a time) | control (buttons) | none | Implemented optional |
| Tree view | `tree`, `tree-item`, `tree-lines` | `<ul>` of `<li>`s: a folder is a `<details>` with a `<summary>`, a file a link or a button | Optional (one Tab stop, the arrow keys of a file list, typing a name) | none | color, size | Implemented optional |

### Navigation

| Component | Classes | Native basis | JS | Role | Modifiers | Status |
|---|---|---|---|---|---|---|
| Navbar | `navbar`, `navbar-brand`, `navbar-items`, `navbar-link`, `navbar-end`, `navbar-toggle`, `navbar-floating`, `navbar-sticky` | `<nav>` | None | bar; glass group | size | Required |
| Mega menu | `navbar-mega`, `navbar-mega-panel`, `navbar-mega-group`, `navbar-mega-title`, `navbar-mega-list`, `navbar-mega-link`, `navbar-mega-note` | A `<button popovertarget>` in an item of a navbar, and a popover panel after it with a `<section>` for each group of links | None | none | none | Implemented optional |
| App bar (iOS navigation bar) | `appbar`, `appbar-title`, `appbar-group`, `appbar-large-title` | `<header>` | Optional (scroll edge, title hand-over) | bar (groups), control (buttons) | none | Implemented optional |
| App icon | `app-icon`, `app-icon-face`, `app-icon-label`, `app-icon-layers`, `app-icon-mark`, `app-icon-new`, `app-icon-folder`, `app-icon-sheet`, `app-icon-flap`, `app-icon-group`, `app-icon-mini`, `app-icon-panel`, `app-icon-title`, `app-icon-file`, `app-icon-page`, `app-icon-kind`, `app-icon-squircle`, `app-icon-arch`, `app-icon-free`, `app-icon-row`, `app-icon-dark`, `app-icon-tinted` | `<button>` or `<a>` around a picture and a name | None | control (its face, the flap of a folder, the page of a file); no layer | color, size, shape | Implemented optional |
| Icon grid | `icon-grid`, `icon-grid-columns`, `icon-grid-pages`, `icon-grid-title`, `icon-grid-remove`, `icon-grid-hand`, `icon-grid-box` | `<ul>` of app icons, folders, files and widgets | Optional (moving, folders, choosing, arranging, keyboard); without it a grid of links | none | none | Implemented optional |
| App dock | `dock`, `dock-item`, `dock-label`, `dock-tips`, `dock-fixed` | `role="toolbar"` of `<button>`s | Optional (one wave under the pointer and the keyboard, smaller icons where there is little room, a loading state) | none; the toolbar is the bar | size | Implemented optional |
| Toolbar | `toolbar` | `role="toolbar"` | Required (roving focus) | bar; glass group | size | Required |
| Tabs | `tabs`, `tabs-list`, `tab`, `tabs-panel`, `tabs-indicator` | `role="tablist"` | Required | bar (tab list) | color, size, variant | Required |
| Menu | `menu`, `menu-item` | `<ul>` with links or native disclosure. `role="menu"` for commands. | None for navigation. Required with `role="menu"`. | overlay when inside a dropdown | color, size | Required |
| Breadcrumbs | `breadcrumbs` | `<nav>` with `<ol>` | None | none | size | Required |
| Pagination | `pagination` | `<nav>` with links | None | none | color, size | Required |
| Steps | `steps`, `steps-vertical` | `<ol>` with `aria-current="step"` on the current item | None | none | color, size | Implemented optional |
| Back to top | `to-top`, `to-top-pop`, `to-top-roll`, `to-top-flip`, `to-top-drop`, `to-top-launch`, `to-top-ring`, `to-top-number`, `to-top-level`, `to-top-center`, `to-top-start`, `to-top-inside`, `to-top-read` | `<a href="#top">` with `btn`, in a `<div>` | Optional (lets it come and go, moves a box that scrolls) | none | none | Implemented optional |
| Tab bar (bottom navigation) | `tabbar`, `tabbar-dock`, `tabbar-item`, `tabbar-search`, `tabbar-accessory` | `<nav>` | Optional (minimize on scroll) | bar | color | Implemented optional |
| Sidebar navigation | `sidebar`, `sidebar-item`, `sidebar-collapsed`, `sidebar-floating` | `<nav>`, `<aside>` | Optional | bar | color, size | Implemented optional |
| Page control | `page-control`, `page-control-dot` | `<nav>` of links to the pages of a row that scrolls sideways | Optional (lights the dot of the page on show, glides to a page, arrow keys) | none | color | Implemented optional |
| Screen | `screen`, `screen-back`, `screen-zoom` | a `<section>` with an id for each screen of an app, opened by links to `#its-id` | Optional (slides between screens, swipe back from the edge, a card that grows into its screen, history and scroll) | none | none | Implemented optional |
| Look switcher | `look-switch`, `look-switch-swatch`, `look-switch-mode` | a `<form>` of fieldsets: radio buttons for the style and the colors, and a button and a switch for light and dark | Required (puts the style and the colors on the page, remembers them; in `@abgin/styles/look`) | none | none | Implemented optional |

### Feedback

| Component | Classes | Native basis | JS | Role | Modifiers | Status |
|---|---|---|---|---|---|---|
| Alert | `alert` | element with `role="status"` or `role="alert"` | None | container | color, size, variant | Required |
| Toast | `toast`, `toast-region`, `toast-body` | live region | Required | overlay | color, size | Required |
| Progress | `progress` | `<progress>` | None | none | color, size | Required |
| Spinner | `spinner` | decorative element inside an `aria-busy` region | None | none | color, size | Required |
| Spinner kinds | `spinner-dots`, `spinner-bars`, `spinner-pulse`, `spinner-orbit`, `spinner-morph` | a `spinner` element | None | none | none | Implemented optional |
| Page loader | `loader`, `loader-fade`, `loader-doors`, `loader-iris`, `loader-stairs`, `loader-wave`, `loader-tiles`, `loader-through`, `loader-inside`, `loader-breathe`, `loader-draw`, `loader-fill`, `loader-percent` | `<div role="status">`, first in the `<body>` | Optional (opens it when the page is there; without it a time does) | none | none | Implemented optional |
| Skeleton | `skeleton` | a `<div>` or `<span>` with `aria-hidden="true"`, or around placeholder text | None | none | shape | Implemented optional |
| Empty state | `empty-state`, `empty-state-icon`, `empty-state-title`, `empty-state-actions` | a `<div>` in the place of the empty content, with a heading | None | none | none | Implemented optional |
| Indicator | `indicator`, `indicator-item` | a `<span>` around the thing it marks, with a count or a dot | None | none | color, size, shape | Implemented optional |
| Status dot | `status`, `status-online`, `status-busy`, `status-away`, `status-offline`, `status-label`, `status-title`, `status-note` | a `<span>`: `role="img"` with `aria-label` alone, `aria-hidden="true"` beside a word that says it; a label, a link or a button around it with its words | Optional: `@abgin/ui/status` pings a dot once when its status changes | none | color, size, shape | Implemented optional |
| Status motions | `status-ping`, `status-pulse`, `status-bounce`, `status-blink`, `status-live` | a status dot | None | none | none | Implemented optional |
| Meter | `meter`, `meter-circle` | `<meter>`, or `<progress>` for the ring of a task under way | Optional (the value of the ring, where the browser can't read it in CSS) | none | color, size, shape | Implemented optional |
| Pull to refresh | `refresh`, `refresh-indicator` | a `<div>` around the content at the top of something that scrolls, with `aria-busy="true"` while it updates | Optional (follows the finger, starts the update, and sends `abgin:refresh`) | none | none | Implemented optional |

### Overlays

| Component | Classes | Native basis | JS | Role | Modifiers | Status |
|---|---|---|---|---|---|---|
| Modal | `modal`, `modal-box`, `modal-title`, `modal-actions`, `modal-alert` | `<dialog>` | Optional | overlay | size | Required |
| Drawer | `drawer`, `drawer-end`, `drawer-block-end` | `<dialog>`, or an element with the `popover` attribute when it is not modal | Optional | overlay | size | Required |
| Dropdown | `dropdown`, `dropdown-menu` | `popover` | Required for `role="menu"` | overlay | size | Required |
| Popover | `popover` | element with the `popover` attribute | Optional (positioning fallback) | overlay | size | Required |
| Tour | `tour`, `tour-liquid`, `tour-iris`, `tour-comet`, `tour-fade`, `tour-blur`, `tour-gray`, `tour-clear`, `tour-dots`, `tour-line`, `tour-light`, `tour-shade`, `tour-ring`, `tour-foot`, `tour-count`, `tour-close` | `<div popover="manual">` with a `<div>` for each step | Required (the light, the buttons, the keyboard) | overlay | none | Implemented optional |
| Tooltip | `tooltip` | `popover="manual"` | Required | overlay | color, size | Required |
| Sheet | `sheet`, `sheet-grabber`, `sheet-header`, `sheet-title`, `sheet-body`, `sheet-medium`, `sheet-expanded`, `sheet-actions` | `<dialog>` | Optional (drag to resize and close) | overlay; control (buttons) | none | Implemented optional |
| File tabs | `file-tabs`, `file-tabs-close` | `<div class="tabs file-tabs">` with a `role="tablist"` | Required (closing, sorting, and the way to another pane) | none | none | Implemented optional |
| Menu bar | `menubar` | `role="menubar"` of `<button role="menuitem">`, each with its `role="menu"` popover | Required (one Tab stop, and the way from one open menu to the next) | None (it stands in a window or a toolbar) | size | Implemented optional |
| Window bar | `window-bar`, `window-bar-title`, `window-bar-tools`, `window-bar-buttons`, `window-bar-minimize`, `window-bar-maximize`, `window-bar-close`, `window-bar-dots`, `window-bar-signs`, `window-bar-plain` | a `<header>` or `<div>` with a heading and buttons | Optional (`data-window-bar="auto"`, the layout of the visitor's computer) | None (it is made of the window it belongs to) | size | Implemented optional |
| Context menu | `context-menu` | `popover` with `role="menu"`, named by `data-context-menu` on its item | Required (right click, menu key, long press) | overlay | none | Implemented optional |
| Command palette | `command`, `command-input`, `command-list`, `command-group`, `command-item`, `command-empty` | `<dialog>` with a search field and lists of links and buttons | Required (searches the rows, the arrow keys, ⌘K or Ctrl+K from anywhere) | overlay | none | Implemented optional |

### Layout

| Component | Classes | Native basis | JS | Role | Modifiers | Status |
|---|---|---|---|---|---|---|
| Divider | `divider` | `<hr>` or `role="separator"` | None | none | color | Required |
| Stack | `stack`, `stack-horizontal`, `stack-layered`, `stack-spacer` | `<div>` | None | none | size | Implemented optional |
| Hero | `hero`, `hero-content`, `hero-title`, `hero-lead`, `hero-actions`, `hero-media`, `hero-center`, `hero-cover` | `<section>` or `<header>` with a heading | None | none | size | Implemented optional |
| Footer | `footer`, `footer-brand`, `footer-nav`, `footer-title`, `footer-bottom`, `footer-center` | `<footer>` | None | none | size | Implemented optional |
| Application shell | `shell`, `shell-sidebar`, `shell-main`, `shell-aside` | `<div>` with landmark children | None | none | none | Implemented optional |

The registry has 72 implemented components, with 31 required and 41 implemented optional. Every entry in the catalog
is implemented.

### Optional styles and behaviors

| Capability | Import | Purpose |
|---|---|---|
| [Prose](../PROSE.md) | `@abgin/css/prose.css` | Scoped typography for semantic HTML |
| [Text classes](../TYPE.md) | `@abgin/css/type.css` | The named text styles as classes, and headings on request |
| [Background](../BACKGROUND.md) | `@abgin/css/background.css` | Decorative artwork and media behind normal-flow content |
| [Clipboard](../../packages/ui/README.md#clipboard) | `@abgin/ui/clipboard` | Copy text from a native button and report the result |

Not separate components, to avoid duplicates: icon buttons are `btn-square` or `btn-circle`; a plain bottom
panel is a `drawer` that opens from the block end, and the iOS sheet with heights and a grabber is `sheet` (D-106); a date field is the native date `input`; toggle buttons are
`btn` with `aria-pressed`. Class names that Tailwind CSS uses as utilities (for example `container`,
`group`, `grid`) are not used for components.

## References

- [P1] W3C WAI, ARIA Authoring Practices Guide (patterns: menu button, tabs, dialog). https://www.w3.org/WAI/ARIA/apg/
- [P2] W3C, Web Content Accessibility Guidelines (WCAG) 2.2. https://www.w3.org/TR/WCAG22/
- daisyUI, component class conventions (usability reference). https://daisyui.com/components/
- MDN, the `popover` attribute. https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/popover
- MDN, invoker commands (`command`, `commandfor`). https://developer.mozilla.org/en-US/docs/Web/API/Invoker_Commands_API
