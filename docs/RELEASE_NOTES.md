# Abgin 0.3.0 release notes

Abgin 0.3.0 gives the components four new looks, a light that moves, and new pieces to build with. Your markup stays
the same: a look is one attribute, for the whole page or one part of it.

## What's new

- **Six styles.** Standard and Glass come with `@abgin/css`. Four new ones are in the new package `@abgin/styles`, a
  preview: Neumorphism (soft plastic, lit from one side), Clay (puffy modelling clay), Jelly (deep, wet jelly
  sweets, see-through or opaque) and Skeuo (studio hardware: keys, knobs, faders and LEDs). A style redraws the
  components themselves, not only their surfaces. Load its file after Abgin's CSS and set `data-design="clay"`
  ([styles](STYLES.md)).
- **Styles everywhere.** The Tailwind plugin takes them by name, like Glass (`languages: clay`), `selectCss` picks
  their files for the components you use, and they work with a class prefix. A Standard or Glass region inside a
  style looks and moves as it does on its own.
- **Motion of its own.** A design language can now set its springs, how deep a press sinks, how much it squeezes, and
  how far a dragged knob stretches, with a handful of motion profile tokens (`--ab-spring-*`, `--ab-press-depth`,
  `--ab-press-squish`, `--ab-drag-stretch`). Standard keeps its springs.
- **A moving light.** The one light of the page can follow the pointer or the tilt of a phone (`--ab-light-follow`),
  and the styles draw their shadows and shine from it. Each style's small optional engine moves it and adds the motion
  CSS can't do alone, such as a knob that stretches as you drag it. People can turn it off, and reduced motion keeps it
  still.
- **New components.** The [knob](components/knob.md), a dial you drag, and the [tile](components/tile.md), a square
  with a picture and a short label. A button can hold its arrow or icon in a round bead at its end (`btn-bead`), and a
  range can stand up (`range-vertical`).
- **Smaller things.** Hover darkens a color in its own hue. The command palette and the combobox scroll only their
  list, never the page. Escape closes the modal on top. Phones no longer draw a gray box over what you tap.
- **Tested in four browsers.** The browser tests now run in Chrome, Edge, Firefox and WebKit. That run found and fixed
  a few things, such as the segmented control's thumb, which jumped in Safari instead of sliding.
- **Size budgets.** The new pieces cost a little: the budgets of the components they touch were raised by what they
  add, each about 2.5% above its new size, with the reasons in [quality strategy](spec/QUALITY_STRATEGY.md).

The full list is in the [changelog](../CHANGELOG.md#030---2026-12-21).

## Upgrading

From 0.2.0 there is nothing to rename: everything new is opt-in, and what you have looks the same apart from hover,
which keeps the color's hue now.

From 0.1.2, the last version on npm, a few names changed in 0.2.0. Each one is a search and replace:

| Before | Now |
|---|---|
| `data-appearance="glass"` | `data-design="glass"` |
| `configure({ appearance })`, `resolve().appearance` | `configure({ design })`, `resolve().design` |
| `Appearance`, `APPEARANCES` from `@abgin/core/config` | `Design`, `BUILT_IN_DESIGNS` |
| `--ab-optics-light-angle` | `--ab-light-angle` |
| `selectCss({ glass: false })` | `selectCss({ languages: [] })` |
| Tailwind `glass: true` | Tailwind `languages: glass` |
| `--ab-sidebar-padding` | Nothing: it had no effect, so remove it |

With a class prefix, the attributes are prefixed too: `data-ab-appearance` becomes `data-ab-design`. Then run your
build, interaction, and visual tests again.

To try a style:

| You want | Add |
|---|---|
| A style with plain CSS | `@import "@abgin/styles/clay.css";` after Abgin's CSS, and `data-design="clay"` |
| A style with Tailwind | `languages: clay` in the plugin's options |
| Jelly without the see-through | `data-transparency="reduced"` on the Jelly region |
| The moving light and the style's motion | `start(region)` from `@abgin/styles/clay/engine` |
| Clay's and Jelly's rounded font | `@import "@abgin/styles/fonts/nunito.css";` |

## Known limits

- The styles are a preview: their look, their token names and the package layout may still change, so pin the version
  if you use one in production.
- Under a theme of your own, a Standard region inside a style takes the built-in themes' colors unless it names your
  theme too. Nesting goes as deep as Glass's: a style, Standard inside it, and the style again inside that.
- The pack format (the surface slots, the motion profile and the manifest) is still experimental, and becomes stable in
  the next release.
- Firefox can't keep a closing menu or popover on top of the page, so there it disappears at once instead of shrinking.
- A surface with no shadow of its own, such as an app bar button, stays flat in every design language.
- A number field shows Latin digits in a Persian page; that is the browser's choice.

Review the [outstanding browser and accessibility checks](RELEASE_READINESS.md#outstanding-release-gates) when you
decide which configurations to test in your app. WCAG 2.2 AA is the audit target.

## Packages

`@abgin/abgin`, `@abgin/core`, `@abgin/css`, `@abgin/ui`, `@abgin/glass`, `@abgin/icons`, `@abgin/tailwind`,
`@abgin/create`, and, new in this release, `@abgin/styles` (preview). Use the [installation guide](INSTALLATION.md) to
choose a package and the [example projects](../examples/README.md) for working integrations.
