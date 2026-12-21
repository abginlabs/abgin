# Styles

> **Preview.** The styles are new in 0.3. Their look, their token names and the package layout may still change in a
> later release, so pin the version if you use one in production.

A style is a whole new look for the components: not only new surfaces, as a [pack](PACKS.md) gives, but buttons,
switches, sliders and cards drawn in a new way. `@abgin/styles` has four:

| Style | What it looks like |
|---|---|
| Neumorphism (`neumorphism`) | Soft plastic: things rise out of the page and press into it, lit from one side |
| Clay (`clay`) | Puffy modelling clay: thick rounded pieces floating over a calm pale page, in cheerful colors |
| Jelly (`jelly`) | Jelly sweets: deep, wet, see-through pieces that squash when pressed and wobble back. It also has an opaque mode |
| Skeuo (`skeuo`) | Studio hardware: keys that travel and click, knobs, faders in grooves, LEDs and dark glass screens |

Your markup stays the same. A style is one more value of `data-design`, for the whole page or for one part of it.

## Use a style

Install the package next to `@abgin/css`:

```sh
npm install @abgin/styles
```

Load the style after Abgin's CSS, then set the attribute:

```css
@import "@abgin/css/abgin.css";
@import "@abgin/styles/clay.css";
```

```html
<html data-design="clay">
```

`@abgin/styles/clay.css` is the whole style. If your build picks components, use the pieces instead:
`@abgin/styles/clay/base.css` and one file for each component, such as `@abgin/styles/clay/button.css`.
`@abgin/styles/styles.json` lists them, in the same format as a pack's manifest, so `selectCss` can pick them for you:

```js
import { readFileSync, writeFileSync } from "node:fs";
import { selectCss, importCss } from "@abgin/css/select";

const styles = JSON.parse(readFileSync("node_modules/@abgin/styles/dist/styles.json", "utf8"));
const selection = selectCss({ manifest, sources, designs: styles.designs, languages: ["clay"] });
writeFileSync("abgin-selected.css", importCss(selection));
```

You can load several styles at once. Each one only touches its own `data-design` region.

## The engine

Each style has a small optional script, its engine. It makes the light follow the mouse or the tilt of the phone, and
adds the motion CSS can't do alone: a toggle's knob that stretches as you drag it, a badge that bounces when its count
changes, a piece of jelly that wobbles after a quick tap. The CSS works without it.

```js
import { start } from "@abgin/styles/clay/engine";

const engine = start(document.documentElement);
```

Pass the element that has `data-design`. `engine.light.follow("none")` keeps the light still, for a switch people
can turn off, and `engine.light.stop()` stops it for good. Reduced motion stops all of it, and nothing runs while
nothing moves.

## The font

Clay and Jelly use Nunito, a rounded typeface, when you load it:

```css
@import "@abgin/styles/fonts/nunito.css";
```

Without it they use the system's rounded font. The font file is served from your app, never from another site, and
is fetched only when a page shows text in it. It has Latin letters only: Arabic and Persian fall back to the system's
font. Nunito is under the SIL Open Font License 1.1 (`fonts/OFL.txt` in the package).

## Jelly's two modes

Jelly is see-through by default: the page shows through, blurred and tinted. Its opaque mode is solid gummy color.
Jelly turns opaque the same way Glass turns solid:

```html
<section data-design="jelly" data-transparency="reduced">…</section>
```

It is also opaque when the person has asked their system for less transparency. A page can make Jelly opaque, but
never clearer than the person asked for.

## With Tailwind

The Tailwind plugin takes a style by name, the way it takes Glass:

```css
@import "tailwindcss";
@plugin "@abgin/tailwind" {
  languages: clay; /* or several: glass, clay, jelly */
}
```

The plugin carries the styles' CSS: install `@abgin/styles` as well only for an engine. It writes the style's
rules for the components your sources use, in the same layers as the components, so the style draws over them and
your Tailwind utilities still win. What it writes draws the same as `@abgin/css` with the style's file: the browser
tests compare every computed property of every component, in development and production builds.

## With a class prefix

The styles take the class prefix like the rest of Abgin. With the Tailwind plugin's `prefix: "ab-"`, the style's rules
are written for `.ab-btn` and `data-ab-design="clay"`. Without Tailwind, the prefix transform of `@abgin/css`
(BUILD_AND_DISTRIBUTION.md section 5) works on a style's files as it does on Abgin's own. The engines read the prefix
from the CSS (`--ab-prefix`), as the behaviors do, so they need no option.

## What every style keeps

Like a pack, a style keeps the markup, the colors of your theme, keyboard behavior, focus rings and what screen
readers hear. Each style is tested in Chrome, Edge, Firefox and WebKit for:

- text that stays readable (4.5:1) on every surface, in light and dark, whatever shows through;
- solid surfaces when people ask for less transparency, and no backdrop in forced colors;
- a focus ring you can see on a text field and a button;
- rules that stay inside the style's own region and in Abgin's design layer, so your own CSS always wins;
- a size limit of about 17 KB compressed for the whole style;
- a Standard region inside it that looks and moves as it does on its own: the style's rules stop at its edge, and its
  colors go back to your theme's, and its motion and typeface to Standard's. The same goes for Glass, or another style, inside it.

## What a style can't do yet

- A Standard region inside a style keeps a theme of your own when `@abgin/css/theme` or the theme builder made it.
  Under a theme written by hand it takes the colors of the built-in themes, unless it names your theme too
  (`data-theme="brand"`).
- Nesting is exact to the depth Glass handles: a style, Standard inside it, and the same style again inside that.
  Standard once more inside all of those may still pick up the style.
