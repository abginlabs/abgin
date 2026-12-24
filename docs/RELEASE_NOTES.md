# Abgin 0.4 release notes

## 0.4.1

A fix for starting a new app. In 0.4.0, `npm create @abgin@latest my-app` stopped with "could not determine executable
to run". It works again in 0.4.1, with the same options. Nothing else changed, so coming from 0.4.0 you only update the
versions. Coming from 0.3.0, read what is new in [0.4.0](#whats-new) and its [upgrade table](#upgrading).

## 0.4.0

Abgin 0.4.0 makes the six styles a stable part of Abgin, gives you themes you can write in one small file, and adds a
lot of new parts: inputs, a data table, more inside a button, and eight new components. Components now use each other
where they need the same thing, so a badge, a key or a check looks the same everywhere.

This release renames a few things. The [upgrade table](#upgrading) lists each one as a search and replace.

### What's new

- **Six styles, one switch.** Standard comes with `@abgin/css`; Glass, Neumorphism, Clay, Jelly and Skeuo are in
  `@abgin/styles` now, and none of them is a preview. Pick one with `data-style="clay"`. A style fills named slots
  that the components read ([the Look Contract](LOOK_CONTRACT.md)), so every component, new ones too, takes the style's
  material.
- **Themes in one file.** A theme is a small JSON file: a name and one color is enough, and Abgin works out the rest so
  every text reads. It can also set the other colors, the corners, the depth, the fonts and the look of the fields.
  Turn it into CSS with one command, a build call, the Tailwind plugin, or in the browser
  ([make your own theme](THEMES.md)).
- **Twenty color themes** with Persian names, such as Sadaf, Zarin, Lajevard and Mahtab, each in light and dark. They
  work in every style.
- **A theme builder** in the playground: change what you see and take the theme file with you.
- **Your colors your way.** A theme takes colors as `oklch()`, hex or `rgb()`, and gives them back the way you ask.
- **Inputs.** Things inside a field (`input-group`), eight field looks, typing with a format, a searchable select,
  chips and tags in the combobox, a date field, a color field, two handles on a range, and upload progress.
- **A data table** that sorts, chooses rows, searches, filters, pages and keeps columns in view, on your own HTML.
- **Buttons do more:** a second line, a count, a key, a split button, hold to confirm, press twice, and feedback while
  work runs.
- **Eight new components:** a look switcher, a chat, filter chips, a speed dial, a status dot, a countdown, a mega menu
  and image shapes. Plus a swap and a light, dark and system switch.
- **More from what you have:** full-screen modals, a drawer from the top, breadcrumbs with icons, more ways to open the
  floating button, more spinner kinds, and scroll bars in your theme's colors.
- **Components inside components.** A tab bar badge is an indicator, a key in a command row is a key, the password
  strength bar is a progress. The marks with no element of their own, such as the chevron, the check and the busy ring,
  are drawn once and shared.
- **Text styles.** `@abgin/css/type.css` gives the named text styles a class each, from `type-large-title` to
  `type-caption-2`, with `type-lead`, `type-muted` and `type-label`. Put `type-headings` on a part of the page and
  its `h1` to `h6` take them ([text classes](TYPE.md)).
- **Each style has its own type.** Neumorphism's titles are lighter, Clay's and Jelly's heavier, and Skeuo's are in the
  system's serif. The titles inside components, in dialogs, cards, app bars, toasts and more, follow the style too. A
  theme's own font still wins.
- **Grouped screens.** `screen-grouped` lays a screen out as grouped lists and cards on a tinted ground, as a phone's
  settings do.
- **Easier to read and to reach.** No text is under 11 px, controls are big enough to tap, and labels are centered by
  their letters, so they sit in the middle in any font.
- **Faster pages.** A page with every component opens in 4 seconds instead of 28, and the light of the styles no longer
  restyles the page on every mouse move.

The full list is in the [changelog](../CHANGELOG.md#040---2026-12-24).

### Upgrading

#### Names

| Before (0.3.0) | Now (0.4.0) |
|---|---|
| `data-design="clay"` | `data-style="clay"` |
| `data-ab-design` (with a class prefix) | `data-ab-style` |
| `configure({ design })`, `resolve().design` | `configure({ style })`, `resolve().style` |
| `@import "@abgin/css/glass.css"` | `@import "@abgin/styles/glass.css"` |
| `@abgin/css/glass/menu.css` (and the other Glass component files) | `@abgin/styles/glass/menu.css` |
| `@import "@abgin/css"` or `"@abgin/css/abgin.css"` for Standard and Glass | `@import "@abgin/css/standard.css"` and `@import "@abgin/styles/glass.css"` |
| `start()` from `@abgin/styles/clay/engine` (or `jelly`, `neumorphism`, `skeuo`) | `start()` from `@abgin/styles/engine` |
| `input-outline`, `select-outline`, `textarea-outline`, `file-input-outline` | `field-outline` |
| `input-ghost`, `select-ghost`, `textarea-ghost`, `file-input-ghost` | `field-ghost` |
| `--ab-calendar-soft` | Nothing: the chosen day is always a solid circle |

`@import "@abgin/css"` still works, but it now gives Standard only. The all-in-one `@abgin/abgin` keeps its
`abgin.css` and `glass.css`.

#### Markup

| Before (0.3.0) | Now (0.4.0) |
|---|---|
| `<a class="appbar-button" …>` | `<a class="btn btn-soft btn-circle" …>`, or `btn-ghost` for a quieter one |
| `<button class="sheet-button" …>` with an icon | `<button class="btn btn-soft btn-circle" …>` |
| `<button class="sheet-button" …>` with a word | `<button class="btn btn-soft btn-pill" …>`, and `btn-primary` for Done |
| `<span class="tabbar-badge">3</span>` | `<span class="indicator-item tabbar-badge">3</span>` |
| `<kbd>N</kbd>` in a `command-item` | `<kbd class="kbd command-kbd">N</kbd>` |

The tokens of the old buttons are gone with them: `--ab-appbar-button-size`, `--ab-sheet-button-bg`,
`--ab-sheet-button-shadow` and `--ab-carousel-bg`. The button's own tokens size and color them now. The arrows of the
calendar and the carousel and the toggle of a table row are buttons too, and need no change in your markup.

If you load components one by one, load what they need as well: the tab bar needs the indicator, the command palette
the key, the input group the progress, and the combobox the avatar, button, chip and input. `selectCss` does this for
you.

#### What looks or acts different

- **The light keeps still.** In Neumorphism, Clay, Jelly and Skeuo the light no longer follows the mouse by itself. To
  have it back, use `start(region, { follow: "pointer" })` from `@abgin/styles/engine`.
- **Spacing** comes from five named gaps, so most components move by 2 to 8 pixels, and the fields of a form stand
  further apart.
- **Surfaces and lines:** in Standard only what floats has a shadow, so cards, tiles and stats lose their small shadow,
  and accordions and tables lose their outline.
- **Chosen and pressed** look the same in every component and style.
- **A narrow navbar**, below 40rem, puts its logo, menu button and end 8 px apart instead of 16, so they keep to one
  row on a phone.
- **Glass** draws with at most two device pixels per CSS pixel unless a surface asks for `ultra`. It looks the same and
  costs less on very sharp screens.

Then run your build, interaction and visual tests again.

### Known limits

- On Linux, Firefox and WebKit draw letters on whole pixels of the screen, so a large label can sit one screen pixel
  above or below its middle. CSS can't move it closer.
- Firefox can't keep a closing menu or popover on top of the page, so there it disappears at once instead of shrinking.
- A number field shows Latin digits in a Persian page; that is the browser's choice.
- The browser tests run in Chromium, Firefox and Playwright's WebKit. They are not a check in a real Safari or on a
  real phone. Test the browsers and devices your users have.

Review the [outstanding browser and accessibility checks](RELEASE_READINESS.md#outstanding-release-gates) when you
decide which configurations to test in your app. WCAG 2.2 AA is the audit target.

### Packages

`@abgin/abgin`, `@abgin/core`, `@abgin/css`, `@abgin/ui`, `@abgin/glass`, `@abgin/styles`, `@abgin/icons`,
`@abgin/tailwind` and `@abgin/create`, all at one version, 0.4.1 now. Use the [installation guide](INSTALLATION.md)
to choose a package and the [example projects](../examples/README.md) for working integrations.
