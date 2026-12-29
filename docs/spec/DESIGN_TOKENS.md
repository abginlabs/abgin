# Design Tokens

Abgin exposes CSS custom properties for color, type, spacing, shape, elevation, material, motion, and
optics. Standard and Glass share semantic tokens. CSS Glass uses material tokens, and the optional optical
renderer reads the optical values. Use `@abgin/css/tokens.json` for the generated inventory and values.

The CSS build checks gamut and contrast for the bundled themes and derives legibility floors (D-66).

## Token tiers

| Tier | Example | Public API | Purpose |
|---|---|---|---|
| Reference | `blue.500` in the token source | No (source only) | Raw palette and scales used to build themes |
| System | `--ab-color-primary`, `--ab-radius-control` | Yes | Semantic decisions shared by all components |
| Component | `--ab-btn-bg`, `--ab-card-padding` | Yes | Per-component hooks that default to system tokens |
| Private | `--ab-private-*` | No | Internal plumbing; may change in any release |

Naming: `--ab-<category>-<role>[-<variant>]`, lowercase, hyphen-separated. The `--ab-` namespace is
fixed and independent of the optional class prefix. One metadata token, `--ab-prefix` (a string), exposes
the configured class prefix to JavaScript
([BUILD_AND_DISTRIBUTION.md](BUILD_AND_DISTRIBUTION.md#5-class-prefixing)).

## Source format and generation

- Tokens are authored in JSON following the Design Tokens Community Group format (2025.10) [K1], with
  `$value`, `$type`, and `$description` per token.
- The [CSS build script](../../packages/css/scripts/build.ts) reads [token sources](../../packages/css/tokens/)
  and emits custom properties and the token inventory. The Tailwind package uses generated CSS data.
- Reference tokens never appear in generated CSS; system tokens reference them at build time.

## Dimensions

Four independent dimensions, two dials, a glass material preset, and two accessibility preferences. Attribute
names gain the class prefix when one is configured
([COMPONENT_STANDARD.md](COMPONENT_STANDARD.md#26-configuration-attributes)).

| Dimension | Attribute | Values | Default | Changes | Never changes |
|---|---|---|---|---|---|
| Theme | `data-theme` | `light`, `dark`, `auto`, custom | `auto` | Color, elevation colors, material tint colors | Layout, size, shape, behavior |
| Design | `data-style` | `standard`, `glass`, or a pack name | `standard` | Material rendering (opacity, backdrop filter, edge, highlight) | Color roles, layout, size, behavior |
| Shape dial | `data-shape` | `square`, `soft`, `regular`, `round` | `regular`, or the design's own | Control, container, and indicator radii | Pills and circles, color, size |
| Density dial | `data-density` | `compact`, `regular`, `roomy` | `regular`, or the design's own | Control heights and padding, the spacing unit | Text size, radii, color |
| Direction | `dir` | `ltr`, `rtl`, `auto`; absent means inherited | inherited (document default `ltr`) | Inline orientation, directional glyphs, inline motion sign | Colors, materials, light direction |
| Quality | `data-quality` | `lite`, `balanced`, `ultra`, `auto` | `auto` | Glass effect fidelity only | Anything in the standard appearance; layout |
| Material preset | `data-material` | `regular`, `clear`, `frosted`, `vivid`, or a custom name | `regular` | Glass material parameters ([Material presets](#material-presets)) | Anything in the standard appearance; color roles; layout |
| Legible glass | `data-glass-legible` | present, or `off` | absent (off) | A soft shade behind every word and icon in pure glass (D-132) | Anything outside pure glass; the material itself |
| Glass tint | `data-glass-tint` | `auto`, a semantic color name, or empty with `--ab-glass-tint-color` | none | The tint of every glass material inside (D-134) | Anything in the standard appearance; color roles; layout |
| Transparency preference | `data-transparency` | `auto`, `reduced` | `auto` | Material opacity (forced opaque when reduced) | Layout, color roles |
| Motion preference | `data-motion` | `auto`, `reduced` | `auto` | Motion durations and springs | Layout, final states |

Combination rules:

1. Quality and material presets are ignored in the standard appearance.
2. `auto` follows `prefers-color-scheme` at every nesting level; see [Theme resolution](#theme-resolution).
3. Transparency is reduced when `data-transparency="reduced"` is set on the element or an ancestor, or
   when `prefers-reduced-transparency: reduce` matches (Chromium only), or when `prefers-contrast: more`
   matches. A page cannot force transparency back on against the user's media preference.
4. Motion is reduced when `data-motion="reduced"` is set or `prefers-reduced-motion: reduce` matches.
   A page cannot force motion on against the user's preference.
5. `forced-colors: active` disables all glass effects and uses system colors, in every theme.

## Theme resolution

Contract:

1. An element's theme is the value of the nearest `data-theme` attribute on the element or an ancestor.
   Without any attribute, the document behaves as `auto`.
2. `light` and `dark` override the operating-system preference; `auto` follows it. This holds at every
   nesting level and in both directions (`auto` inside `dark`, `light` inside `auto`, and so on).
3. Resolution is pure CSS; no JavaScript is involved.
4. Every element that carries a theme attribute declares the **complete** set of theme tokens, so no token
   can leak in from an ancestor theme. Built-in themes satisfy this by construction; the token build
   rejects a theme that omits a token, and custom themes are generated from a complete base.
5. With a prefix, the attribute is `data-<prefix>theme` (for example `data-ab-theme`) and the selectors
   below change accordingly.

Required selector pattern. The `auto` value must appear in the light block as well as in the dark media
block; otherwise a nested `auto` under a dark ancestor inherits dark tokens while the system prefers
light:

```css
@layer abgin.tokens {
  :root, [data-theme="light"], [data-theme="auto"] { color-scheme: light; /* all light tokens */ }
  [data-theme="dark"] { color-scheme: dark; /* all dark tokens */ }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme]), [data-theme="auto"] { color-scheme: dark; /* all dark tokens */ }
  }
}
```

**Derived tokens.** A custom property containing `var()` is resolved on the element that declares it, and
descendants inherit the resolved value. A token derived from tokens of different dimensions (for example a
material fill computed from a theme tint and an appearance opacity) must therefore be redeclared on every
element where any of its inputs can change:

```css
@layer abgin.tokens {
  :root, [data-theme], [data-style], [data-material], [data-transparency] {
    --ab-material-bar-fill: color-mix(in oklch, var(--ab-material-bar-tint)
      calc(min(1, var(--ab-material-opacity) * var(--ab-material-bar-thickness)) * 100%), transparent);
  }
}
```

Declaring derived tokens only where they are introduced (for example only on `[data-style="glass"]`)
makes a nested theme override keep the ancestor's resolved fill.

**Verification matrix.** Expected theme of an element (`nested`) inside a parent (`outer`), for a document
without a root attribute. "absent" means no attribute.

| `outer` \ `nested` | absent | `light` | `dark` | `auto` |
|---|---|---|---|---|
| absent | OS | light | dark | OS |
| `light` | light | light | dark | OS |
| `dark` | dark | light | dark | OS |
| `auto` | OS | light | dark | OS |

"OS" is light when the system prefers light and dark when it prefers dark, so the matrix covers 32 cases.
The CSS-resolution tests cover nested theme values and appearance boundaries, including prefixed builds.
See [nested surfaces](COMPONENT_STANDARD.md#nested-surfaces-no-glass-on-glass) for the inheritance rules.

## CSS custom-property strategy

1. **Layers.** All Abgin CSS lives in cascade layers, declared once in every file:
   `@layer abgin.reset, abgin.tokens, abgin.base, abgin.components, abgin.design, abgin.utilities;`
   Unlayered application CSS overrides any Abgin rule without specificity contests.
2. **Inheritance-based switching.** Theme, appearance, material, and preference attributes set tokens on
   the element that carries the attribute; descendants inherit them. Component rules read tokens and never
   test ancestor attributes. Derived tokens are redeclared at every such boundary
   ([Theme resolution](#theme-resolution)). Nested overrides therefore work at any depth.
3. **Low specificity.** Component selectors are single classes; state selectors use `:where()` so that
   states do not raise specificity.
4. **Component tokens.** A component declares its tokens with defaults from system tokens, and modifiers
   change only tokens:

   ```css
   @layer abgin.components {
     .btn {
       --ab-btn-bg: var(--ab-color-neutral);
       --ab-btn-fg: var(--ab-color-neutral-content);
       background: var(--ab-btn-bg);
       color: var(--ab-btn-fg);
       border-radius: var(--ab-btn-radius, var(--ab-radius-control));
     }
     .btn-primary {
       --ab-btn-bg: var(--ab-color-primary);
       --ab-btn-fg: var(--ab-color-primary-content);
     }
   }
   ```

5. **Typed registration.** Tokens that animate or that the glass engine parses (optical, motion, and
   material numbers, lengths, angles) are registered with `@property` (Newly available since 2024-07)
   with `inherits: true` and an initial value. Without registration they still work as untyped values;
   only interpolation is lost.
6. **No JavaScript dependency.** Every token resolves in CSS alone. The glass engine reads computed
   values; it never writes system tokens.

## Color

- **Color space.** Source values are OKLCH. `oklch()` and `color-mix()` are Widely available
  (since 2025-11) [K2]. Lightning CSS emits fallbacks automatically if build targets require them.
  Relative color syntax is only Newly available (2024-09) and is not used in generated output.
- **Gamut.** Default theme colors stay inside sRGB. Wide-gamut accents are optional and wrapped in
  `@media (color-gamut: p3)`.
- **Roles.** Each role has a fill color and a content (foreground) color:

| Token | Role |
|---|---|
| `--ab-color-base-100`, `-200`, `-300` | Page and surface backgrounds, from lightest to deepest |
| `--ab-color-base-content` | Text and icons on base colors |
| `--ab-color-primary`, `-secondary`, `-accent`, `-neutral` | Brand and emphasis fills |
| `--ab-color-info`, `-success`, `-warning`, `-error` | Status fills |
| `--ab-color-<role>-content` | Foreground on each fill |
| `--ab-color-region` | The quiet fill of a region: a list, an accordion, or a table. In Glass by day half of it is `--ab-color-base-200`, so it keeps the warmth of the page. |
| `--ab-color-border` | The edge of a group, and a divider between groups |
| `--ab-color-separator` | The line between the things of one group: softer than its edge |
| `--ab-connector-color` | The line that joins things |
| `--ab-color-focus` | Focus indicator color |
| `--ab-color-scrim` | Overlay behind modal dialogs |
| `--ab-color-muted` | Secondary text. The bundled themes target 4.5:1 on each base color |
| `--ab-color-border-strong` | Form-control borders. The bundled themes target 3:1 on each base color |

- **Derived states.** Hover and active colors are computed with `color-mix(in oklch, ...)` from the role
  color and its content color, by amounts set in `--ab-state-hover-mix` (provisional 8%) and
  `--ab-state-active-mix` (provisional 14%).
- **Colors as text (D-89).** Fill colors are paired with content colors. Use the text-specific token for legible semantic text. The
  build derives, per theme and role, the share of the text color that makes it so (`--ab-private-ink-<role>`): 4.6:1 on every base
  color and on the soft fill, hovered or not. Light: warning 52 %, neutral 100 %; dark: neutral 100 %; all others 0 %. Components mix
  the share into the color they were given, so a color set for a subtree or one element follows. Neutral has no hue to keep: where it
  must stand out from the page (soft fills, range and progress), its text color takes the place.
- **Soft fills** are `--ab-state-soft-mix` (12 %) of the color in base-100.
- **Disabled** controls fade to `--ab-state-disabled-opacity` (0.5), the same in every component. Text fields and the labels
  of disabled fields turn muted instead, so what was entered stays readable.
- **Muted text and control borders** (72 % and 56 % of the text color) are declared on `:root` and every theme boundary, so custom themes
  derive their own; the build checks both built-in themes.
- **Contrast.** Every content color must meet WCAG 2.2 contrast against its fill: at least 4.5:1 for
  normal text and 3:1 for large text and non-text UI [K3]. Contrast is computed on sRGB values after gamut
  mapping; OKLCH lightness differences are a design aid, not the test. The token build fails when a theme
  violates these ratios.

## Typography

| Token | Meaning | Default |
|---|---|---|
| `--ab-font-sans` | UI font stack | `system-ui, sans-serif` (no bundled fonts) |
| `--ab-font-field` | The text typed in a field, when neither the page nor the theme names a font: the sans stack, with Segoe UI set so its capitals sit in the middle of the line (from the system, never downloaded; a Mac keeps its own font first). A style with a font of its own sets this to `var(--ab-font-sans)` | `-apple-system, "Abgin Field"`, then the sans stack |
| `--ab-field-font` | The page's own font for the text typed in a field. A field takes it first, then the theme's text font (`font.text`), then `--ab-font-field` | not set |
| `--ab-font-mono` | Code font stack | `ui-monospace, monospace` |
| `--ab-text-xs` to `--ab-text-2xl` | Font sizes in `rem` | 0.75, 0.875, 1, 1.125, 1.25, 1.5 rem |
| `--ab-text-min` | The smallest text, at any size of any component: 11 px at the usual font size. A text that shrinks with its part takes `max(var(--ab-text-min), …)` | 0.6875 rem |
| `--ab-leading-tight`, `-normal`, `-relaxed` | Unitless line heights | 1.25, 1.5, 1.7 |
| `--ab-weight-regular`, `-medium`, `-semibold`, `-bold` | Font weights | 400, 500, 600, 700 |

Sizes use `rem` so user font-size settings scale the interface.

### Text styles

Named text styles, modeled on iOS Dynamic Type at its default size. Use them for app screens, where a large title, a
headline, and a footnote should look the same everywhere. Each style has four tokens, `--ab-type-<style>-size`, `-leading`,
`-weight`, and `-tracking` (in `em`):

```css
.screen-title {
  font-size: var(--ab-type-large-title-size);
  line-height: var(--ab-type-large-title-leading);
  font-weight: var(--ab-type-large-title-weight);
  letter-spacing: calc(var(--ab-type-large-title-tracking) * 1em);
}
```

| Style | Name | Size | Line height | Weight | Tracking |
|---|---|---|---|---|---|
| Large title | `large-title` | 2.125 rem (34 px) | 1.21 | bold | -0.022 |
| Title 1 | `title-1` | 1.75 rem (28 px) | 1.21 | bold | -0.018 |
| Title 2 | `title-2` | 1.375 rem (22 px) | 1.27 | bold | -0.012 |
| Title 3 | `title-3` | 1.25 rem (20 px) | 1.25 | semibold | -0.008 |
| Headline | `headline` | 1.0625 rem (17 px) | 1.29 | semibold | -0.004 |
| Body | `body` | 1.0625 rem (17 px) | 1.29 | regular | -0.004 |
| Callout | `callout` | 1 rem (16 px) | 1.31 | regular | 0 |
| Subheadline | `subheadline` | 0.9375 rem (15 px) | 1.33 | regular | 0 |
| Footnote | `footnote` | 0.8125 rem (13 px) | 1.38 | regular | 0 |
| Caption 1 | `caption-1` | 0.75 rem (12 px) | 1.33 | regular | 0 |
| Caption 2 | `caption-2` | 0.6875 rem (11 px) | 1.18 | regular | 0.005 |

Body text on iOS is 17 points, so `body` is 1.0625 rem, a step above `--ab-text-md`. Because the sizes are in `rem`, a
larger text setting in the browser or the system makes every style larger, and layouts should still work at 200%.

The optional [text classes](../TYPE.md) (`@abgin/css/type.css`) give each style a class, `type-title-1` and so on, and
`type-headings` gives the headings of a part of the page the styles.

Three classes go beyond Large title, for one headline at the top of a page: `type-display-1`, `type-display-2` and
`type-display-3`, up to 4.5, 3.5 and 2.75 rem and smaller on a phone. Set `--ab-type-display-1-size` (or 2, 3) for a size
of your own.

### The type of each style

Each style sets its type to suit its material through eight settings. They are off without a style, so Standard draws
the tokens as they are. The text classes and the titles inside components read them: dialogs and sheets, cards, empty
states, heroes, app bars, the calendar, the data table, the timeline, toasts and the headings of groups, all through
two shared titles (`packages/css/src/shared/title.css`, and `small-title.css` up to the size of a headline). A theme's
own title weight and fonts (`font.title-weight`, `font.small-title`, [Themes](../THEMES.md)) win over the style's. A
region of another style inside a style takes them back. Set one on a region of a style to change it there.

| Setting | What it changes | Without one |
|---|---|---|
| `--ab-style-type-title-font` | The font of titles, after the theme's title and text fonts | the page's font |
| `--ab-style-type-title-weight-shift` | Added to the weight of every title, Large title to Headline | `0` |
| `--ab-style-type-title-tracking-shift` | Added to the letter spacing of titles, in `em` | `0` |
| `--ab-style-type-title-leading-scale` | Multiplies the line height of titles | `1` |
| `--ab-style-type-body-weight-shift` | Added to the weight of running text, Body to Caption 2 and the lead | `0` |
| `--ab-style-type-body-leading-scale` | Multiplies the line height of running text | `1` |
| `--ab-style-type-label-caps` | `font-variant-caps` of `type-label` | `normal` |
| `--ab-style-type-label-tracking` | Letter spacing of `type-label`, in `em` | `0.01` |

| Style | Titles | Running text | Why |
|---|---|---|---|
| Standard | the tokens | the tokens | Modeled on the system's own text styles |
| Glass | letter spacing +0.006 em | medium (+100) | Letters over a blurred, moving background lose their thin parts |
| Neumorphism | semibold (−100), +0.008 em, line height × 1.06 | line height × 1.08 | Soft surfaces with little contrast: heavy titles fight them |
| Clay | extra bold (+100), −0.004 em, Nunito | medium (+100), Nunito | Nunito at regular looks thin beside the round, thick pieces |
| Jelly | black (+200), −0.01 em, line height × 0.95, Nunito | medium (+100), Nunito | Bouncy and glossy: tight, heavy candy letters |
| Skeuo | the system's serif, semibold (−100), +0.012 em | line height × 1.04 | Printed and engraved; labels are small capitals spaced 0.06 em |

Weights stay between 100 and 900. Text in Arabic script has no letter spacing in any style.

### Colored icons and big text

A colored icon, a dot, a check and big colored text need less of the page's ink than a word does: 3:1 is enough to see
them, and they keep more of their color. `--ab-style-mark-ink` says how much of the ink of colored text they take, from
`0` to `1`. Clay, Jelly and Skeuo set it in the dark, where their colored text is mostly ink. Standard takes `0.8` for
icons and big text.

## Spacing

- `--ab-space` is the base unit (`0.25rem`). Component sizes use multiples such as `calc(var(--ab-space) * 3)`.
- Control sizes (`xs` to `xl`) are defined as heights and inline padding derived from the base unit,
  per component.

### Gaps

The space between things says how they belong together, so it has a name. The padding inside a box is not a gap: it
stays a multiple of `--ab-space`.

| Token | Between | Units | At the regular density |
|---|---|---|---|
| `--ab-gap-tight` | The parts of one control: an icon and its label, a field and its label | 1.5 | 6 px |
| `--ab-gap-related` | The items of one group: chips, buttons in a row, the parts of a list row | 2 | 8 px |
| `--ab-gap-group` | Groups in a card, a sheet, or a form | 4 | 16 px |
| `--ab-gap-section` | Sections of a page | 8 | 32 px |
| `--ab-gap-page` | The edges of a page, and heroes | 16 | 64 px |

- A group stands at least twice as far from the next group as its own items stand from each other. Each name from
  `related` up is twice the one before it, so a step up in meaning is a step up in the names.
- A title and the paragraph right under it are one group: in a card and a dialog they stand half as far apart as the
  other parts do. The buttons are the next group.
- A component uses a name for every gap. One that needs another value says why in a comment, such as the two lines of a
  list row, or the room for the ring of a chosen tile.
- The gaps are worked out from `--ab-space` wherever the density is, so `data-density` moves them too.
- `--ab-gap-scale` (built-in `1`) is the one factor that makes every gap larger or smaller. A style sets it on its
  `[data-style]` rule, and an application on an element with `data-style`, `data-shape`, or `data-density`. A style
  never gives a gap another name or value.

## Radius and concentricity

| Token | Meaning |
|---|---|
| `--ab-radius-control` | Fixed radius for buttons, inputs, and selects (`0.5rem`) |
| `--ab-radius-container` | Fixed radius for cards, menus, and dialogs (`1rem`) |
| `--ab-radius-indicator` | Radius for checkboxes and badges (`0.25rem`) |
| `--ab-radius-pill` | Capsule radius (`9999px`, clamped by the browser to half the box size) |

Concentric radius, following the shape model in [DESIGN_REFERENCE.md](DESIGN_REFERENCE.md#24-shape-and-concentricity):
a container that holds nested surfaces sets `--ab-radius-outer` (its own radius) and `--ab-inset` (its
padding). A nested surface that opts into concentricity uses:

```css
border-radius: max(var(--ab-radius-min, 0.25rem), calc(var(--ab-radius-outer) - var(--ab-inset)));
```

Inside the components, every such corner is written one way, and the lint rule `abgin/inner-corner` keeps it so:
a custom property named for it, worked out where it is used, which the corner then takes.

```css
--ab-private-segmented-inner-radius: max(0px, calc(var(--ab-segmented-radius) - var(--ab-segmented-inset)));
border-radius: var(--ab-private-segmented-inner-radius);
```

The floor is `0px`, or `--ab-radius-indicator` for a part that must never look square, such as a row in a list you
choose from. When CSS `@function` is in every browser, it can be the one place for the formula.

The `data-shape` dial scales the first three ([Dials](#dials)).

`corner-shape` (Limited) may refine corner curvature as progressive enhancement. The glass `squircle` shape uses it
where supported (Geometry tokens, below).

### Room at the corners

The rounder a corner is, the more it cuts into the padding, so a title or a button that stands 16px from the sides can
end up 4px from the curve. Two settings tie the padding and the corner together in every container:

| Setting | Built in | Meaning |
|---|---|---|
| `--ab-corner-room` | `0.65` | The share of its own radius that a container keeps free inside its edges |
| `--ab-corner-max` | `2.5rem` | The roundest a container gets |

```css
--ab-card-padding: max(calc(var(--ab-space) * 5), calc(var(--ab-card-radius) * 0.65));
```

- With 65%, about three quarters of the room along the sides is left at the corner. Up to a radius of 30px a card keeps
  its usual padding, so most themes look as they did.
- It is all CSS, worked out from the radius the container has at that moment. Another style, theme or `data-shape`
  moves the padding with it, with no script.
- A list pads the sides of its rows. Its first and last row also get 70% of what the sides gained, over and under them,
  so the space around the rows keeps its shape.
- A dense panel works the other way around. A menu, a combobox, a command palette, a small table and the `xs` and `sm`
  sizes keep their rows, and their corners get less round.
- Set them where you set the [dials](#dials): on `:root`, or on an element with `data-style`, `data-theme`, `data-shape`
  or `data-density`. `--ab-corner-room: 0` turns the extra padding off. A padding you set yourself, such as
  `--ab-card-padding`, always wins.
- A style gives its own starting point with `--ab-style-corner-room` and `--ab-style-corner-max`. Clay does, where the
  browser draws squircles: they cut less off a corner, so 40% is enough there and they may go up to `3rem`.

A component reads `--ab-private-corner-room` and `--ab-private-corner-max`, which hold the values that apply there.

## Borders

| Token | Meaning | Default |
|---|---|---|
| `--ab-border-width` | Default border | `1px` |
| `--ab-border-width-strong` | Emphasis and increased-contrast borders | `2px` |
| `--ab-connector-width` | A line that joins things | `2px` |

### Lines

A line does one of three jobs, and looks the same wherever it does it. Every component takes its lines from these, and a
style sets each one once.

| Job | Color | Weight | Where |
|---|---|---|---|
| Parts the things of one group | `--ab-color-separator` (12% of the text color) | `--ab-border-width` | Rows of a list, table, or accordion; menu, toolbar, sidebar, and stepper separators; the figures of a stat |
| Shows where a group ends | `--ab-color-border` | `--ab-border-width` | Cards, panels, bars, and a divider between two groups |
| Joins things | `--ab-connector-color` (28% of the text color) | `--ab-connector-width` | Steps, timeline, the guides of a tree |

A control you type in or switch keeps the stronger `--ab-color-border-strong`. With increased contrast, separators and
connectors take that color too.

### Scroll bars

The page and every part that scrolls draw a thin rounded thumb of the theme's ink on a clear track, with no arrows. It
is stronger under the pointer and while it is dragged, keeps 3:1 against the deepest surface of every theme, and the
bar a pointer can grab is wider than the thumb it sees. Chrome, Edge and Safari draw it from `::-webkit-scrollbar`,
Firefox from `scrollbar-color` and `scrollbar-width: thin`. A touch screen keeps the system's overlay bars, forced
colors the system's own, and an area that sets `scrollbar-width` itself keeps what it set.

| Token | Default | What it changes |
|---|---|---|
| `--ab-scrollbar-color` | 56% of the text color | The thumb |
| `--ab-scrollbar-thickness` | `6px` | How thick the thumb looks |
| `--ab-scrollbar-radius` | `--ab-radius-pill` | The corners of the thumb |

## Shadows and elevation

Elevation levels describe distance from the content plane; each level maps to a shadow per theme.

| Level | Token | Used by |
|---|---|---|
| 0 | none | Flat content |
| 1 | `--ab-elevation-1` | Small raised parts: a knob, the thumb of a segmented control |
| 2 | `--ab-elevation-2` | Bars (navbar, toolbar) |
| 3 | `--ab-elevation-3` | Menus, popovers, tooltips |
| 4 | `--ab-elevation-4` | Modal dialogs, drawers |

Values are `box-shadow` lists in OKLCH with alpha. Both appearances use the authored elevation values.
Optical adaptation changes tint, dimming, edge light, and scattering (D-75).

## The surface ladder

A page has four levels, and each one differs from the level below by one or two cues: a tint, a line, or a shadow.
Never all three, since more cues say nothing more.

| Level | What it is | In Standard | Slots |
|---|---|---|---|
| Page | The ground everything lies on | `--ab-color-base-100` | |
| Region | A quiet group on the page or in a card: list, accordion, table | A tint, `--ab-color-region` | `--ab-surface-region-*` |
| Raised | A thing of its own: card, tile, stat | A line and the page's fill | `--ab-surface-container-*` |
| Overlay | What opens over the rest: menu, popover, sheet, dialog | A line and a shadow | `--ab-surface-overlay-*` |

Only what floats over the page casts a shadow in Standard. The other styles choose their own cue for each level:
Neumorphism, Clay, Jelly and Skeuo raise a region a little and a card more, and draw no line.

## Surface slots

A design language paints components through these slots (D-113). Nothing sets them in Standard: each component reads
them with its own value as the fallback, so Standard looks exactly as before and costs a few bytes.

| Slot | Read by |
|---|---|
| `--ab-surface-overlay-fill`, `-edge`, `-shadow`, `-backdrop` | menus, popovers, context menus, combobox lists, modals, drawers, sheets, toasts, command palette; tooltips read the shadow and the backdrop only (their fill is inverted) |
| `--ab-surface-bar-fill`, `-edge`, `-shadow`, `-backdrop` | navbar, toolbar, tab bar, sidebar |
| `--ab-surface-control-fill`, `-shadow` | buttons read the shadow, after `--ab-control-depth`; no component reads the fill, which controls take from `--ab-control-fill` (the Look Contract), and `@abgin/styles` reads it only to see whether a style is loaded |
| `--ab-surface-control-shadow-pressed` | buttons while pressed |
| `--ab-surface-container-fill`, `-edge`, `-shadow` | cards (not the soft and outline looks), stats |
| `--ab-surface-region-fill`, `-edge`, `-shadow` | lists, accordions, tables in a `table-scroll` |
| `--ab-surface-well-fill`, `-edge`, `-shadow` | surfaces pressed into the page: text fields (input, textarea, select, file input), search field, segmented control, stepper; only text fields have an edge |

`fill` and `edge` replace the component's own fill and border color. `backdrop` is a `backdrop-filter`. `shadow` adds
layers in front of the component's own shadow: `--ab-surface-bar-shadow: inset 0 1px 0 white` gives every bar that
highlight on top of its height. The component's own shadow comes from its height, the `--ab-elevation-1` to `-4`
tokens, which a pack redefines to change how every raised surface looks. A surface with no shadow of its own (`none`:
sidebar, sheet and app bar buttons) stays flat: the pack adds nothing to it. `shadow-pressed` takes the place of
`shadow` while a button is pressed.

Wells are different: they have no height, so `--ab-surface-well-shadow` is their whole shadow, usually inset.

To add nothing, leave a shadow slot unset or set it to `initial`. Never leave it empty (`--ab-surface-bar-shadow: ;`)
or set it to `none`: the component would get a shadow list with a gap in it, which the browser drops, and the surface
would lose its own shadow and the focus halo. (A first version asked packs to end the value with a comma. Prettier
removes that comma, so the components now put a clear layer with no size there instead.)

A slot sets the whole role: a pack that sets `--ab-surface-overlay-fill` gives menus and modals the same fill.

Glass is the first pack to set them. It declares the overlay and bar slots on each surface, so they resolve against
the surface's nesting and its own material tokens: nested in glass, an overlay is opaque and a bar has no material of
its own. Outside glass, or with reduced transparency, each of its slots is invalid and the component keeps its own
value. Inside another pack its rules don't match, so a navbar in a Clay region inside a Glass page takes Clay's slots.
That holds for two levels of nesting; a third (a pack inside Glass inside a pack) gets Standard surfaces.

Not on slots: tab lists, the app bar group, checkboxes, radios, and toggles. Glass still paints the wells, and the
round carousel, sheet, and app bar buttons, with patches. The `sheen` and `depth` slots come with the first shipped pack
that needs them; the test packs did without.

### Packs

A pack is one stylesheet and a JSON manifest (`DesignPack` in `@abgin/css/select`):

```json
{ "version": 1, "name": "legible", "label": "Legible", "css": "legible.css" }
```

`patches` (component name to stylesheet) and `engine` (a package with rendering code) are optional; Glass has both.

```css
@layer abgin.design {
  [data-style="legible"] {
    --ab-surface-overlay-fill: var(--ab-color-base-100);
    --ab-surface-overlay-edge: var(--ab-color-base-content);
    /* ...every slot in the table above... */
  }
  :where([data-style]:not([data-style="legible"])) {
    --ab-surface-overlay-fill: initial;
    /* ...every slot again, so a Standard or Glass region inside the pack starts clean... */
  }
}
```

The reset has no specificity, so several packs can be loaded at once and each region keeps its own. A pack selects no
component. It may also change shared tokens, such as the elevations and radii; those reach everything inside its
region, nested regions too, because only the slots are reset. Colors stay with the theme. A pack that uses
transparency or blur also gives opaque fills under `[data-transparency="reduced"]` and
`@media (prefers-reduced-transparency: reduce)`, and drops its backdrop under `@media (forced-colors: active)`; a pack
without either, like Legible, has nothing to add. Packs set no motion.

`tests/browser/design-packs.e2e.ts` is the conformance test. It checks every pack in `tests/packs/`: one stylesheet in
the design layer, no component selector, every slot set and reset, no empty shadow, text contrast of at least 4.5:1 on
each role in light and dark, opaque fills with reduced transparency, no backdrop in forced colors, the focus halo of a
text field, and Standard and Glass regions nested inside it. Two test packs pass it: Legible (253 B Brotli), solid,
and Frosty, with a see-through bar that turns solid with reduced transparency.

## Surface materials

Materials are defined per surface role (`bar`, `control`, `overlay`, `container`). The same tokens exist in
both appearances; the appearance decides their values.

| Token (per role) | Type and unit | Meaning |
|---|---|---|
| `--ab-material-<role>-fill` | `<color>` with alpha | Tint layer drawn over the backdrop |
| `--ab-material-<role>-fill-opaque` | `<color>` | Fill used when transparency is reduced |
| `--ab-material-<role>-blur` | `<length>` in CSS px | Standard deviation passed to `blur()` |
| `--ab-material-<role>-saturation` | `<number>`, 1 = unchanged | Factor passed to `saturate()` |
| `--ab-material-<role>-brightness` | `<number>`, 1 = unchanged | Factor passed to `brightness()` |
| `--ab-material-<role>-edge` | `<color>` | Edge highlight color |
| `--ab-material-<role>-edge-width` | `<length>` | Edge highlight width |
| `--ab-material-<role>-elevation` | elevation token | Shadow for the role |

Standard appearance values: fill equals an opaque base color, blur `0px`, saturation and brightness `1`,
edge equals `--ab-color-border`.

In the glass appearance, the role tokens above are derived (redeclared at every boundary, see
[Theme resolution](#theme-resolution)) from three sources:

| Source | Tokens | Set by |
|---|---|---|
| Theme | `--ab-material-<role>-tint` (`<color>`, opaque): the base color of the tint layer; `--ab-material-<role>-fill-opaque` | Theme blocks |
| Material preset | `--ab-material-opacity`, `--ab-material-blur`, `--ab-material-saturation`, `--ab-material-brightness`, `--ab-material-dim`, `--ab-material-edge-strength` | `data-material` blocks |
| Role | `--ab-material-<role>-thickness` (`<number>`, multiplier of opacity and blur, with bar `1`, control `0.8`, and overlay `1.3`) | Token defaults on `:root` |

Derived values: fill alpha = `min(1, opacity × thickness)`; blur = `blur × thickness`; saturation and
brightness from the preset; edge color = role tint mixed with white by `edge-strength`; around it lie a faint dark line and a small shadow, so glass can be seen on a white page. In the CSS material the
fill alpha is raised to the legibility floor (below).

### Legibility floor

The CSS material uses a minimum tint alpha because it cannot sample the backdrop directly.
The following defaults apply to the bundled themes (D-58, D-75).

| Token | Type | Meaning | Default (light, dark) |
|---|---|---|---|
| `--ab-material-legibility-floor` | `<number>`, 0 to 1 | Lowest tint alpha of neutral surfaces in the CSS material; raise-only (D-75) | 0.60, 0.74 |
| `--ab-material-legibility-floor-<role>` | `<number>`, 0 to 1 | Lowest tint alpha of one semantic color (`primary`, ..., `error`); used by the component's color modifier | 0.65 to 0.93, 0.68 to 0.85 (`tokens.json`) |
| `--ab-material-legibility-floor-color` | `<number>`, 0 to 1 | Highest of the per-role floors: a safe floor for a semantic surface whose role is unknown | 0.93, 0.85 |
| `--ab-material-legibility-floor-text` | `<number>`, 0 to 1 | Minimum tint alpha for text-bearing surfaces, including Glass cards and native controls | 0.72, 0.87 |
| `--ab-material-legibility-floor-soft` | `<number>`, 0 to 1 | Minimum fill alpha for soft and outline buttons | 0.85, 0.92 |
| `--ab-material-text-contrast` | `<number>`, 4.5 to 21 | Label contrast target for text-bearing surfaces. The optical tiers apply it per pixel | 8 |
| `--ab-material-color-opacity` | `<number>`, 0 to 1 | Design alpha of semantic-color tints in glass | 0.9 |
| `--ab-material-min-contrast` | `<number>`, 4.5 to 21 | Label contrast target the GPU engine enforces per pixel; raise-only: lower values are clamped to 4.5 (D-75) | 4.5 |

- **CSS material:** tint alpha = `max(min(1, opacity × thickness), floor)`.
- **Raise-only safeguards (D-75).** Each theme block also writes its derived floors as private copies
  (`--ab-private-floor`, `--ab-private-floor-<role>`, `--ab-private-floor-color`), and every fill uses the higher
  of the public and the private value. An application, a preset, or an override can raise a floor but not lower
  it. `--ab-material-min-contrast` is clamped to at least 4.5, and the GPU tiers enforce the raised target where
  the fill color can reach it (the neutral tint reaches 7:1; a semantic color reaches what its theme color allows).
- **Derivation:** a floor is the lowest alpha at which every label color of the theme keeps 4.6:1 (4.5:1 plus a
  margin for rounding) against the tint composited over black and over white, which are the worst cases (blur
  and saturation keep channels within 0 to 1, and the mixed luminance grows with every backdrop channel). The
  hover tint is included. The token build computes each role's floor from the theme colors, allowing light and dark
  semantic colors to have different floors. Desktop browser tests measure button label contrast over black and white.
  Custom themes inherit their parent theme's floors (D-66), unless they are made with `@abgin/css/theme`, which
  derives them the same way (D-110). Verify the resulting contrast when changing colors by hand.
- **GPU tiers** start from the design fill, exposed as `--ab-private-glass-fill` (registered `<color>`, never
  transitioned), and add tint only on the pixels whose measured backdrop requires it; labels reach the same
  target with a clearer material where the backdrop allows. Glass buttons generate a design fill (the neutral
  control tint, or the semantic color at `--ab-material-color-opacity`), and the WebGL 2 backend applies it with a
  target of 4.6:1 (D-74). A design fill without a usable color (alpha 0, as with opacity or tint 0, or a color
  that cannot reach 4.5:1 against the label) would leave the floor nothing to tint toward: the backend then tints
  toward the CSS fill's color, and failing that toward black or white, whichever contrasts more with the label
  (at least 4.58:1 for any label color; D-75).
- **Dimming (D-75).** `dim` is applied as `brightness(brightness × (1 - dim))` in the CSS filter, which equals a
  black layer at alpha `dim` over the backdrop, and as the GPU dimming layer. It narrows the backdrop toward black,
  which the floors (derived over black and white) already cover. Every preset, a custom preset, and the neutral,
  primary, and warning colors were measured in both themes over white, black, stripes, and a bright gradient:
  the CSS material from screenshots (Chrome and Edge; Firefox headless screenshots omit the backdrop filter), the
  GPU material from layer pixels (Chrome, Edge, and Firefox). Large-text targets are not used; every label is
  held to 4.5:1.
- **Text-bearing surfaces (D-89).** Cards carry muted text, links, and semantic colors, which have less contrast than the label the
  floor was made for. A floor that held all of them would be 0.95 and 0.97, which is no glass. Instead such a surface holds its label to
  8:1, and in glass regions semantic text, muted text, and control borders move toward the text color as far as that floor needs (up to
  34 and 23 percentage points for colors, 7 and 3 for muted text, 10 and 4 for borders). The build derives the numbers and
  fails where no share suffices. The GPU tiers read the target from `--ab-private-text-contrast` (registered, not inherited), which only
  raises `--ab-material-min-contrast`. `--ab-material-text-fill` is the fill at that floor.
- **Text on the page itself.** Text with no surface under it (a timeline, breadcrumbs, the names of steps, a label or a hint, the
  title above a list) can lie over any picture in Glass. It gets a halo in the page's color, `--ab-text-halo`, and its quiet parts
  come closer to the text color, `--ab-text-bare-muted`. On a plain page the halo can't be seen. Every surface switches both off for
  what is inside it. Other styles don't set them. For text of your own, use the `text-halo` utility.

### Material presets

`data-material` selects a preset for the glass appearance. It inherits like the other configuration
attributes, so it works as a global default (on the root), per subtree, and per component. The standard
appearance ignores it.

| Preset | Meaning | `opacity` | `blur` | `saturation` | `dim` | `contrast` | `edge-strength` |
|---|---|---|---|---|---|---|---|
| `regular` (default) | Legibility-first material for most surfaces; adapts to the backdrop where the tier allows | 0.55 | 12px | 1.8 | 0 | 1 | 0.55 |
| `clear` | Highly translucent, for surfaces over photos and video; adds a dark dimming layer for legibility | 0.15 | 2px | 1.2 | 0.35 | 1 | 0.7 |
| `frosted` | Dense, low-translucency material for text-heavy surfaces such as long menus and sidebars | 0.8 | 24px | 1.4 | 0 | 1 | 0.4 |
| `vivid` | See-through bars in the iOS 27 manner: the backdrop shows through, vivid and softened, with labels in the full text color (D-105) | 0.3 | 16px | 2.2 | 0.25 | 0.55 | 0.75 |

Optical tokens per preset (GPU tiers only; D-75):

| Preset | `--ab-optics-blur` (scattering) | `--ab-optics-specular` | `--ab-optics-rim-light` |
|---|---|---|---|
| `regular` | 6px | 0.6 | 0.4 |
| `clear` | 2px | 0.7 | 0.5 |
| `frosted` | 16px | 0.4 | 0.3 |
| `vivid` | 4px | 0.85 | 0.6 |

`brightness` is 1 for each built-in preset (D-75). The source values are in
`packages/css/tokens/material.tokens.json` (`presets.<name>` and `presets.<name>.optics`), and the token build
rejects a preset that omits a key another preset declares. In the CSS material every fill is raised to its
legibility floor, so `clear` and `regular` differ there mainly in blur and dimming; the GPU tiers start from the
design alpha and add tint only where the measured backdrop needs it, so `clear` stays clear wherever it can.

Preset token definitions:

| Token | Type and unit | Meaning |
|---|---|---|
| `--ab-material-opacity` | `<number>`, 0 to 1 | Base opacity of the tint layer before role scaling |
| `--ab-material-blur` | `<length>`, CSS px | Base backdrop blur (standard deviation for `blur()`) before role scaling |
| `--ab-material-saturation` | `<number>`, 1 = unchanged | `saturate()` factor |
| `--ab-material-brightness` | `<number>`, 1 = unchanged | `brightness()` factor |
| `--ab-material-dim` | `<number>`, 0 to 1 | Alpha of a black dimming layer between backdrop and tint; 0 disables it |
| `--ab-material-contrast` | `<number>`, 1 = unchanged | `contrast()` factor, applied last: below 1 it narrows the backdrop toward mid gray |
| `--ab-material-edge-strength` | `<number>`, 0 to 1 | Strength of the edge highlight |

Rules:

- **Clear and dimming.** Apple's guidance suggests a dark dimming layer of about 35% opacity under clear
  glass over bright content [K4]. The `lite` tier cannot measure the backdrop, so `clear` always applies its
  `dim` value there; GPU tiers lower it over declared sources whose measured luminance is low
  ([Adaptation](#adaptation)). Authors who know their media is dark can set `--ab-material-dim: 0`.
- **Vivid.** The legibility floors assume any backdrop from black to white. The `vivid` filter dims the
  backdrop and lowers its contrast, which leaves at most the grays from about 0.22 to 0.64, so its floors are
  derived over that range instead and are much lower: text-heavy glass needs about half the tint of `regular`
  (light 0.46, dark 0.52, against 0.72 and 0.87). Labels, muted text, and control borders on it use the full
  text color, and semantic text takes the share of the text color that keeps 4.5:1 there (D-105). A nested
  `data-theme` restores the theme's own, higher floors. It is opt-in: import `@abgin/styles/glass/vivid.css` after
  the glass stylesheet, so other applications do not pay for it.
- **Custom presets.** Any other name is a custom preset defined in CSS:
  `[data-material="brand"] { --ab-material-opacity: 0.4; --ab-material-blur: 16px; }`. Tokens a custom
  preset does not set keep the values of the surrounding material. An undefined name therefore behaves like
  the surrounding material. A custom preset may set the preset tokens above, the optical tokens, and the
  adaptation tokens; it cannot lower the legibility floors or the contrast target (raise-only, above), and
  reduced transparency, increased contrast, and forced colors override it like any preset. Colors (the tint and
  the label) are theme tokens, not preset tokens: a custom theme keeps its own contrast (D-66).
- **Override hierarchy.** From lowest to highest precedence: framework defaults (`:root`), the theme, the
  appearance and material preset (`data-style`, `data-material`; the nearest ancestor wins), subtree
  configuration (an attribute or tokens on an element inside that preset), and component overrides (an attribute
  or tokens on the surface itself). A preset sets its tokens on its own element, so a token set on an ancestor
  applies until a nearer `data-material` sets it again. Surfaces (`.btn`, `[data-surface]`) redeclare the derived
  tokens (fill and filter), so token overrides on a component reach its own material (D-75).
  `configure({ material })` in `@abgin/core` sets the global default on the root.
- **Emphasis is not a preset.** `prominent` was considered and rejected: emphasis is already expressed by
  the semantic color modifiers (`btn-primary` renders as tinted glass), and a second emphasis mechanism
  would conflict with them.
- **Optics per preset.** Presets set `--ab-optics-blur`, `--ab-optics-specular`, and `--ab-optics-rim-light`
  (table above); unset optical tokens keep their global values. One shader renders every preset.
- **Accessibility wins.** Reduced transparency and increased contrast override every preset: fills become
  `-fill-opaque`, blur and dimming become `0`, and increased contrast adds borders. Forced colors removes
  material effects entirely.
- **No JavaScript needed.** Presets are CSS; `configure({ material })` in `@abgin/core` only writes the
  root attribute.

The `lite` tier composes them in CSS:

```css
backdrop-filter: blur(var(--ab-material-bar-blur)) saturate(var(--ab-material-bar-saturation))
  brightness(var(--ab-material-bar-brightness));
background: var(--ab-material-bar-fill);
```

The `container` role keeps standard values in the glass appearance by default (content layer).

### Adaptation

The optical tiers use the pixels behind a B1 surface (its declared source) and adjust the material to
them, within bounds, uniformly over the surface. The per-pixel legibility floor (D-58) still guarantees every
pixel; adaptation decides how clear or dense the material looks while it does.

| Token | Type | Meaning | Default |
|---|---|---|---|
| `--ab-material-adaptivity` | `<number>`, 0 to 1 | Strength of every adjustment below; 0 keeps the preset values | `1` |
| `--ab-material-min-contrast` | `<number>`, 4.5 to 21 | Label contrast target (raise-only, above) | `4.5` |

| Adjustment | Rule (at adaptivity 1) | Bound |
|---|---|---|
| Tint | Base alpha = the alpha that keeps 90% of the cells under the surface at the contrast target | Design alpha to 1 |
| Dimming | `dim × smoothstep(0.08, 0.3, mean luminance)`: kept over bright backdrops, removed over dark ones | 0 to `dim` |
| Edge lighting | Scale `1 + (0.25 - 0.5 × mean luminance)` of specular and rim light | 0.75 to 1.25 |
| Scattering | Scale `1 + 0.5 × smoothstep(0.08, 0.25, luminance deviation)` of `--ab-optics-blur` | 1 to 1.5 |

- **Backdrop data:** the mipmap level of the source texture with at most 128 texels per side (at most 64 KiB),
  read back once per content version, never per frame. At most 256 cells under the surface (plus the reach of
  refraction and blur, clamped to the visible image) are evaluated, chosen by a fixed golden-ratio sample.
  Structure finer than one cell (source size / 128) is averaged away.
- **Timing:** static content is read synchronously when it changes, so its first frame is already adapted.
  Content that changes faster than every 300 ms (video, animated canvas) is read at most every 200 ms,
  asynchronously, and the material moves toward each new result with a time constant of 400 ms (no flicker). When
  such content stops, the material settles with a few bounded redraws and the engine goes idle.
- **Scope:** B1 only. B0 and B2 surfaces keep the deterministic CSS material (P2: adaptive tint from the computed
  colors of B2). Labels keep their theme color; a light/dark flip of the label is not implemented.

## Motion

| Token | Type | Meaning | Default |
|---|---|---|---|
| `--ab-duration-fast`, `-normal`, `-slow` | `<time>` | Transition durations | 120ms, 200ms, 320ms |
| `--ab-duration-loop` | `<time>` | One turn of a busy indicator: the spinner, a loading button, a spinning icon. The indeterminate progress bar takes two | 800ms |
| `--ab-ease-standard`, `-emphasized`, `-loop` | easing function | Non-spring transitions; `-loop` for a motion that goes on, such as a progress bar without a value | `cubic-bezier()` values in `tokens.json` |
| `--ab-spring-<name>-response` | `<time>` | Period of the undamped oscillation; natural frequency ω₀ = 2π / response | see presets |
| `--ab-spring-<name>-damping` | `<number>`, 0 < ζ ≤ 1 | Damping ratio; 1 is critically damped (no overshoot) | see presets |
| `--ab-spring-<name>` | `linear()` easing | Generated CSS approximation of the spring's step response | generated |
| `--ab-spring-<name>-duration` | `<time>` | Time until the response stays within 0.1% of the target | generated |
| `--ab-direction-sign` | `<number>` | `1` in LTR, `-1` in RTL, for inline-axis motion and glyphs | set by `[dir]` and inherited; `:dir()` for `dir="auto"` and `<bdi>` only (D-80) |
| `--ab-motion-scale` | `<number>` | `1` normally, `0` with reduced motion | preference-driven |
| `--ab-motion-stagger` | `<time>` | How long after the one before it each item of a group starts to move | `30ms` |
| `--ab-press-depth` | `<number>`, 0 to 1 | How far a pressed control sinks into the page; a design language's motion profile | `0` |
| `--ab-press-squish` | `<number>`, 0 to 1 | How much a pressed control gives under the finger; a design language's motion profile | `0` |
| `--ab-drag-stretch` | `<number>`, 0 to 1 | How much a dragged knob or thumb stretches; a design language's motion profile | `0` |
| `--ab-light-follow` | `none`, `pointer`, `tilt` | What the light of the page (`--ab-light-angle`) follows; read by the engine of a pack. `none` in every style: the app turns it on (STYLES.md, A moving light) | `none` |

A design language can set any of the motion tokens on its `[data-style]` scope: its own springs (the curve, duration,
response, and damping of a preset, printed by `node tools/spring-curve.ts`) and the four above, its motion profile
(WRITING_A_STYLE.md, section 6).

Spring presets are `snappy` (response 0.3s, damping 0.86), `smooth` (0.45s, 1.0), and `bouncy`
(0.5s, 0.7). Mass is normalized to 1. The generator samples the analytic step response of a damped
harmonic oscillator to produce `linear()` stops (`linear()` is Widely available since 2026-06 [K2]); the
glass engine and the component scripts use the same parameters in the solver of `@abgin/core/motion` (D-109), so CSS and
JavaScript motion agree. `readSpring(element, "snappy")` reads them as an element sees them.

Reduced motion: springs become critically damped, inline translations become opacity changes, and
`--ab-motion-scale` multiplies durations to zero except for a minimal opacity transition
(`--ab-duration-reduced`, 80ms).

### Lens

In glass, a knob turns into a lens while you hold it: clear glass that shows the color under it, with a bright rim, a lit
top edge, a slightly darker bottom edge, and a soft shadow, and a little larger. The toggle uses it first; the range thumb
and the selection marks of the segmented control, tabs, and tab bar use the same recipe next. In the standard appearance
the knob stays solid.

A component can grow its lens more than the rest with its own `--ab-<component>-lens-scale`. The toggle does
(`--ab-toggle-lens-scale`, `1.4`): your thumb covers its knob, so the lens grows past the track, as on iOS.

| Token | Type | Meaning | Default |
|---|---|---|---|
| `--ab-lens-scale` | `<number>` | How much the knob grows while you hold it; `1` keeps its size | `1.15` |
| `--ab-lens-opacity` | `<number>`, 0 to 1 | How much white the clear knob keeps | `0.15` |
| `--ab-lens-highlight` | `<number>`, 0 to 1 | Strength of its bright rim | `0.8` |

## Optical tokens

Read only by the glass engine (`balanced` and `ultra`). The `lite` tier ignores them. All are registered
with `@property`.

| Token | Type and unit | Meaning | Default |
|---|---|---|---|
| `--ab-optics-thickness` | `<length>`, CSS px | Virtual thickness of the glass slab; scales the bevel profile height | `12px` |
| `--ab-optics-bevel` | `<length>`, CSS px | Width of the curved rim, measured inward from the edge; the interior inside the rim is flat and undisplaced | `16px` |
| `--ab-optics-ior` | `<number>` ≥ 1 | Refractive index used for Snell's law at the curved rim; 1 means no refraction | `1.45` |
| `--ab-optics-max-shift` | `<length>`, CSS px | Upper bound on sample displacement, to avoid sampling outside the backdrop | `24px` |
| `--ab-optics-dispersion` | `<number>`, 0 to 1 | Relative spread of per-channel refractive index; 0 disables chromatic dispersion (`ultra` only) | `0.15` |
| `--ab-optics-specular` | `<number>`, 0 to 1 | Specular highlight intensity | `0.6` |
| `--ab-optics-rim-light` | `<number>`, 0 to 1 | Edge light intensity | `0.4` |
| `--ab-light-angle` | `<angle>` | The one light of the page (D-113): direction toward it, clockwise from the top of the viewport; physical, not mirrored in RTL. Not an optics-only token: future packs draw their shadows from it | `-45deg` |
| `--ab-optics-lens` | `<number>`, 0 to 1 | Interior magnification `1 + lens / 2` about the center | `0.1` |
| `--ab-optics-blur` | `<length>`, CSS px, 0 to 48 | Optical scattering radius, approximated with mipmaps and taps | `6px` |
| `--ab-optics-tint` | `<number>`, 0 to 1 | Scales the design fill alpha. The per-pixel legibility floor still applies | `1` |
| `--ab-glass-merge-distance` | `<length>`, CSS px | Largest gap between members that merge. Zero disables merging | `16px` |

The optical model uses the same token family across roles. The tokens are generated from
`packages/css/tokens/material.tokens.json` (group `optics`) and
registered with `@property` in glass CSS only, so their initial values apply until a preset or an author sets them.
The engine also reads the material tokens `--ab-material-saturation`, `--ab-material-brightness`,
`--ab-material-dim`, and `--ab-material-edge-width`. The engine clamps each value to the range in
`OPTICAL_PARAMETERS` (`@abgin/glass`). The light angle is stored in the token file as a number of degrees, because
the token format has no angle type.

## Geometry tokens

The optical surface follows its border box (D-76). CSS `border-radius` (and
`corner-shape` where the browser has it) define it, so the CSS material, the focus ring, hit testing, and the GPU
material always agree. The tokens below change the glass shape only; the standard appearance ignores them.

| Token | Type | Meaning | Default |
|---|---|---|---|
| `--ab-glass-radius` | `<length>` list (as `border-radius`, without a slash) | Corner radius of glass surfaces, per corner; inherits. Unset: the component's own radius. A value set on an element wins over `data-glass-shape` | unset |
| `--ab-glass-corner-smoothing` | `<number>`, 0 to 1 | Corner shape: 0 circular, 1 squircle. In CSS it is `corner-shape: superellipse(1 + value)` where supported; in the GPU tiers a corner exponent of `2 ^ (1 + value)` (2 to 4) | `0` |
| `--ab-glass-merge-distance` | `<length>`, CSS px | Largest gap between two members of a glass group that their shared surface bridges; `0` turns merging off | `16px` |
| `--ab-glass-merge-smoothness` | `<number>`, 0 to 1 | Shape of a junction: 1 the widest and roundest, 0 a narrow neck | `1` |
| `--ab-glass-morph-progress` | `<number>`, 0 to 1 | Progress of a surface with `data-glass-morph`: 0 its origin shape, 1 its own shape (`controller.morph()` overrides it) | `1` |
| `--ab-glass-morph-width`, `-height` | `<length>` or `auto` | Size of the origin shape inside the surface's box (default: a square of the shorter side for a circle, the whole box otherwise) | `auto` |
| `--ab-glass-morph-radius` | `<length>` or `auto` | Corner radius of a `rect` or `squircle` origin (default: the surface's own radii) | `auto` |
| `--ab-glass-morph-align` | one or two of `start`, `center`, `end`, `left`, `right`, `top`, `bottom` | Position of the origin shape in the surface: inline axis, then block axis; `start` and `end` follow the direction | `center` |

Attributes (inert in the standard appearance, like every glass attribute):

| Attribute | Values | Effect |
|---|---|---|
| `data-glass-shape` | `auto`, `rect`, `capsule`, `circle`, `squircle` | Glass shape of the surfaces inside: capsule and circle set `--ab-glass-radius` to `9999px` (a circle is a capsule in a square box, as with `btn-circle`), squircle sets the corner smoothing to 1 |
| `data-glass-group` | a name, or empty | Groups the glass surfaces inside: they are drawn as one surface and merge |
| `data-glass-merge` | `off` | Excludes a surface (or a subtree) from its group's shared surface |
| `data-glass-morph` | `circle`, `capsule`, `rect`, `squircle` | Makes a surface morph from this origin shape to its own shape |

**Shape model.** One parametric shape: center, half size, a radius per corner, and a corner exponent. Rounded
rectangles, capsules, and circles have circular corners (exponent 2); a squircle has exponent 4. Its signed
distance is exact for circular corners; for superellipse corners it is the first-order estimate `(L - r) / |grad L|` of
the p-norm `L`, exact on the edge. The shader and the CPU reference (`packages/glass/src/shape.ts`) compute the same
field (within one 8-bit level at the anti-aliased edge; tested).

**Corner geometry (D-77).** The reference is what CSS renders. Radii are the computed values, reduced only by the CSS
overlap rule (one factor for all corners when the radii of a side exceed it); a single radius may be as long as its sides.
Any combination of circular radii is drawn, with one corner shape (round to `superellipse(3)`) on all rounded corners;
the corner shape is read from the computed `corner-shape` where the browser has it and from
`--ab-glass-corner-smoothing` otherwise. Elliptical corners (`40px / 20px`, or a percentage on a box that is not square),
`calc()` values that mix units, mixed corner shapes, and `bevel`, `scoop`, `notch`, or `square` corners are outside the
supported geometry: the surface keeps the CSS material (`pathReason` `corner-geometry-unsupported`). Use
`data-glass-shape="capsule"` or `9999px` for pills instead of `50%`.

**Merging.** The members of a group over the same source (at least two, at most 16) are drawn on one shared layer with
a smooth union: the polynomial smooth minimum of their distances with exponent `p = 2 + 4 (1 - smoothness)` and
radius `k = p x distance`. Two facing edges connect exactly when their gap is at most `--ab-glass-merge-distance`;
members further apart than `k` keep their own exact edges, so separating them leaves no mask. Tint, label legibility
(per member, D-75), dimming, and lighting are blended with each member's share of the field; refraction, lens, and
scattering parameters come from the group's first member. Members stay separate DOM elements: focus, hit testing, and
accessibility are unchanged, and their CSS material is hidden while the shared surface is drawn (a private
`data-abgin-shared` attribute toggles properties that never transition).

**Morphing.** `data-glass-morph` interpolates every shape parameter linearly (position, size, radii, corner
exponent) between the origin and the surface's own shape; it stays inside the surface's border box, does not change the
DOM, and does not re-measure. The progress is deterministic; springs animate it (Motion tokens, below). Content that lies
outside the current shape has no legibility guarantee (Limitations).

**`lite` and fallbacks.** Without an engine layer (`lite`, standard, B0 and B2 surfaces, unsupported backends) a
surface shows its own shape, a group is drawn as separate surfaces with the CSS material, and a morph shows the
surface's own shape. Squircle corners are circular where `corner-shape` is not supported.

**Scaled and zoomed surfaces (D-78).** Lengths of these tokens are CSS lengths of the element: under `transform: scale()`,
`scale`, or `zoom` they grow with it, like every CSS length.

## Motion tokens

The Glass CSS registers these tokens from the `motion` group in `material.tokens.json`. The engine reads them on each
surface, so they work on the root, a subtree, or one component. They inherit. The standard appearance and `lite` use the
CSS springs of [Motion](#motion) instead.

| Token | Type and range | Meaning | Default |
|---|---|---|---|
| `--ab-motion-enabled` | 0 or 1 | The engine drives motion of the surfaces inside | `1` |
| `--ab-motion-stiffness` | `<number>`, 20 to 10000 | Spring stiffness | `438.65` (`snappy`) |
| `--ab-motion-damping` | `<number>` (damping ratio kept between 0.1 and 3) | Spring damping | `36.02` (`snappy`) |
| `--ab-motion-mass` | `<number>`, 0.05 to 5 | Spring mass | `1` |
| `--ab-motion-press` | `<number>`, 0 to 0.2 | Compression of a pressed control (an edge moves at most 4px); 0 turns it off | `0.04` |
| `--ab-motion-glow` | `<number>`, 0 to 1 | Light response to hover, press, and focus | `0.6` |
| `--ab-motion-drag-elasticity` | `<number>`, 0 to 1 | How closely a dragged surface follows the pointer | `0.6` |
| `--ab-motion-drag-limit` | `<length>` in px, 0 to 400 | Largest displacement | `64px` |
| `--ab-motion-stretch` | `<number>`, 0 to 0.4 | Largest stretch of a dragged surface along its movement | `0.12` |
| `--ab-motion-morph`, `--ab-motion-merge` | 0 or 1 | Changes of the morph progress and merge distance tokens are animated | `1` |
| `--ab-motion-reduced-light` | 0 or 1 | With reduced motion, keep the light response (without animation) | `1` |

`data-glass-motion="snappy | smooth | bouncy"` sets the spring tokens of a subtree to a preset of the Motion section (the
same springs as the CSS easings), and `none` sets `--ab-motion-enabled` to 0. A custom preset is a CSS block that sets the
same tokens. `data-glass-drag` on a surface (`x`, `y`, `both`) allows dragging it. `data-motion="reduced"` and the
preference always win: no springs, deformation, movement, or drag. Invalid values take the default; numbers are clamped.

## Responsive tokens

- Breakpoints: `sm` 40rem, `md` 48rem, `lg` 64rem, `xl` 80rem, `2xl` 96rem. They are build-time constants
  (custom properties cannot be used in media queries). Values match Tailwind CSS v4 defaults so both distributions use the
  same breakpoints.
- `--ab-breakpoint-*` custom properties expose the same values to JavaScript.
- `class="responsive"` makes an element the query container `abgin`; components and layouts query it with the same values
  ([responsive layout](ACCESSIBILITY.md#6-responsive-layout)). Other container sizes are defined per component.

## Focus tokens

| Token | Meaning | Default |
|---|---|---|
| `--ab-focus-width` | Indicator thickness | `2px` |
| `--ab-focus-offset` | Gap between element and indicator | `2px` |
| `--ab-focus-color` | Indicator color | `var(--ab-color-focus)` |
| `--ab-focus-halo` | Contrasting outer ring | Theme-dependent |

The indicator applies to focusable elements. It fades in and grows out from the element's edge over
`--ab-duration-fast`, and appears at once with reduced motion. Components that set `box-shadow` keep the halo in their
`:focus-visible` rule, in front of their own shadow, so a design language's shadow and a field's invalid ring stay
visible while the element has focus (D-113). It is two-toned (color plus halo) so it keeps at least 3:1 contrast against unknown
backdrops, including glass [K3]. It is never translucent and never blurred. Over an unknown adjacent color the
indicator is weakest where that color's luminance lies between the two tones; it then keeps the square root of
the ring-to-halo ratio. The ring must therefore contrast at least 9:1 with the halo (Phase 01 R01: the light
theme ring at `oklch(50% 0.21 262)`, 6.3:1, measured 2.72:1 against article text; at `oklch(40% 0.2 262)`,
9.75:1, the minimum was 3.19:1).

## Control scale

Controls use one shared scale (D-91).

| Token | xs | sm | md | lg | xl |
|---|---|---|---|---|---|
| `--ab-control-height-<size>` | 1.5rem | 2rem | 2.5rem | 3rem | 3.5rem |
| `--ab-control-padding-<size>` | 0.5rem | 0.75rem | 1rem | 1.25rem | 1.5rem |
| `--ab-control-text-<size>` | text-xs | text-sm | text-sm | text-md | text-lg |

Buttons, inputs, and selects take all three; marks, knobs, and tracks are fractions of the height. A field or a button group sets the
size of everything inside through inherited private tokens, and a control's own size wins.

## Dials

Two numbers change the feel of a whole page or any part of it without touching color or material.

| Dial | Number | Attribute | What one step does |
|---|---|---|---|
| Roundness | `--ab-roundness`, `0` to `2`, built-in `1` | `data-shape`: `square` 0, `soft` 0.5, `regular` 1, `round` 2 | Multiplies `--ab-radius-control`, `--ab-radius-container`, `--ab-radius-indicator`, and the corners of lists and sheets. A container stops at [`--ab-corner-max`](#room-at-the-corners) |
| Density | `--ab-density`, `-1`, `0`, or `1` | `data-density`: `compact` -1, `regular` 0, `roomy` 1 | Moves every `--ab-control-height-<size>` by 0.25rem, every `--ab-control-padding-<size>` by 0.125rem, and `--ab-space` by 0.05rem |

```html
<html data-style="glass" data-shape="round" data-density="compact">
<aside data-density="roomy">…</aside>
```

The radius and size tokens are formulas of the two numbers, worked out again on every element that carries
`data-style`, `data-shape`, or `data-density`, so a nested region follows its own dials. Pills and circles keep
their shape: many of them carry meaning (a radio mark, a page dot, a slider thumb), so `--ab-radius-pill` is not a
dial. A pack that wants square capsules sets the component tokens, such as `--ab-segmented-radius`. `configure({ shape, density })` from `@abgin/core/config` writes the attributes, and a theme from
`@abgin/css/theme` sets the numbers themselves (`roundness`, `density`).

A pack can give the dials a starting point by setting `--ab-roundness` or `--ab-density` on its `[data-style]` rule.
The attribute presets live in the `abgin.utilities` layer, after `abgin.design`, so an application's `data-shape` or
`data-density` always wins over the pack. A component token, such as `--ab-btn-radius`, still wins over both.

## Accessibility tokens

| Token | Meaning | Default |
|---|---|---|
| `--ab-target-min` | Minimum pointer target size (WCAG 2.2 SC 2.5.8) | `24px` |
| `--ab-target-coarse` | Target size under `pointer: coarse` | `44px` |
| `--ab-contrast-border-width` | Border width under increased contrast | `var(--ab-border-width-strong)` |
| `--ab-motion-scale` | See Motion | `1` |

Preference handling, in the `abgin.design` layer:

- Reduced transparency swaps every material fill to its `-fill-opaque` value and sets blur to `0px`.
- Increased contrast does the same, adds borders of `--ab-contrast-border-width`, and uses the content
  colors with the highest contrast.
- Forced colors removes backdrop filters, fills, and shadows and uses system colors.

## Example

```css
@layer abgin.tokens {
  /* Role constants. */
  :root { --ab-material-bar-thickness: 1; }

  /* Themes: every block declares the complete token set. */
  :root, [data-theme="light"], [data-theme="auto"] {
    color-scheme: light;
    --ab-color-base-100: oklch(99% 0.005 250);
    --ab-color-base-content: oklch(22% 0.02 250);
    --ab-material-bar-tint: oklch(98% 0 0);
  }
  [data-theme="dark"] {
    color-scheme: dark;
    --ab-color-base-100: oklch(20% 0.015 250);
    --ab-color-base-content: oklch(94% 0.01 250);
    --ab-material-bar-tint: oklch(26% 0.01 250);
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme]), [data-theme="auto"] {
      color-scheme: dark;
      --ab-color-base-100: oklch(20% 0.015 250);
      --ab-color-base-content: oklch(94% 0.01 250);
      --ab-material-bar-tint: oklch(26% 0.01 250);
    }
  }

  /* Appearance: a numeric switch only (1 = glass). */
  :root, [data-style="standard"] { --ab-private-glass: 0; }
  [data-style="glass"] { --ab-private-glass: 1; }

  /* Material presets. */
  :root, [data-material="regular"] { --ab-material-opacity: 0.55; --ab-material-blur: 12px; }
  [data-material="clear"] { --ab-material-opacity: 0.15; --ab-material-blur: 2px; }

  /* Derived tokens: redeclared at every boundary. */
  :root, [data-theme], [data-style], [data-material], [data-transparency] {
    --ab-material-bar-fill: color-mix(in oklch,
      color-mix(in oklch, var(--ab-material-bar-tint)
        calc(min(1, var(--ab-material-opacity) * var(--ab-material-bar-thickness)) * 100%), transparent)
        calc(var(--ab-private-glass) * 100%),
      var(--ab-color-base-100));
    --ab-material-bar-blur: calc(var(--ab-private-glass) * var(--ab-material-blur) * var(--ab-material-bar-thickness));
  }
}
```

The color values are illustrative and are not the final palette. The token build generates the duplicated
dark declarations, so they cannot drift apart.

## References

- [K1] Design Tokens Community Group, Design Tokens Format Module 2025.10. https://www.designtokens.org/TR/2025.10/format/
- [K2] W3C WebDX Community Group, web-features 3.47.0 (Baseline status). https://github.com/web-platform-dx/web-features
- [K3] W3C, WCAG 2.2: 1.4.3 Contrast (Minimum), 1.4.11 Non-text Contrast, 2.5.8 Target Size (Minimum). https://www.w3.org/TR/WCAG22/
- [K4] Apple, Human Interface Guidelines: Materials (clear variant and dimming layer). https://developer.apple.com/design/human-interface-guidelines/materials
- Lightning CSS, custom media queries and color fallbacks. https://lightningcss.dev/transpilation.html
