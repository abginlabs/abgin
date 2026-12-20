# Abgin 0.2.0 release notes

Abgin 0.2.0 is the biggest release so far. It makes the components feel like an iPhone, more than doubles the number
of components, adds tools to start and theme an app, and turns the look of the whole UI into one setting.

## What's new

- **Design languages.** `data-design` switches the whole look, Standard or Glass, for a page or any part of it. Two new
  dials, `data-shape` and `data-density`, make corners rounder or sharper and controls roomier or more compact. Anyone
  can write a new language as one stylesheet ([design languages](DESIGN_LANGUAGES.md), [write a
  design language](PACKS.md)).
- **An iPhone feel.** Toggles you can drag, buttons that light up under your finger in Glass, menus that grow out of
  the button that opened them, springs instead of fixed timings, and touch rules every component follows.
- **New components.** 72 in all, up from 31. The new ones are optional imports, so each costs nothing until you use it. Among them: the picker wheel, calendar, screens with a back swipe, swipe actions,
  context menu, action sheet, carousel, command palette, tree view, combobox, file input, chips, avatars, and pull to
  refresh. Every component takes the eight colors and five sizes, or says why not.
- **Glass letters.** Display text whose letters are glass, like the clock on a phone's lock screen.
- **Start an app in one command.** `npm create @abgin@latest my-app` asks for a starter (a dashboard, a landing page,
  or a phone app) and writes a Vite project.
- **Your own theme.** The theme builder and `@abgin/css/theme` make a light and a dark theme from a few colors and check
  every contrast, in Standard and in Glass.
- **Better docs.** Every component has a live playground, and every component page has a table of every token and a "Do and don't" section.

The full list is in the [changelog](../CHANGELOG.md#020---2026-12-20).

## Upgrading from 0.1.2

A few names changed. Each one is a search and replace:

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

## Known limits

- The pack format (the surface slots and the manifest) is experimental in this release and may still change. It
  becomes stable in the next one.
- Glass letters have not been checked in Safari on a real device yet.
- Firefox can't keep a closing menu or popover on top of the page, so there it disappears at once instead of shrinking.
- A surface with no shadow of its own, such as an app bar button, stays flat in every design language.
- A number field shows Latin digits in a Persian page; that is the browser's choice.

Review the [outstanding browser and accessibility checks](RELEASE_READINESS.md#outstanding-release-gates) when you
decide which configurations to test in your app. WCAG 2.2 AA is the audit target.

## Packages

`@abgin/abgin`, `@abgin/core`, `@abgin/css`, `@abgin/ui`, `@abgin/glass`, `@abgin/icons`, `@abgin/tailwind`, and, new
in this release, `@abgin/create`. Use the [installation guide](INSTALLATION.md) to choose a package and the
[example projects](../examples/README.md) for working integrations.
