# @abgin/styles

Design styles for [Abgin](https://abgin.dev/): Neumorphism, Clay, Jelly and Skeuo.
Unlike a pack, which only fills in the surface tokens, a style restyles the components themselves. Your markup stays
the same: you switch a style with one attribute, for the whole page or one part of it.

This package is also part of [`@abgin/abgin`](https://www.npmjs.com/package/@abgin/abgin), which has
all of Abgin in one install. There a style is `@abgin/abgin/styles/clay.css`.

```html
<html data-style="clay">
```

## Start a new app in a style

```sh
npm create @abgin@latest my-app -- --style clay
```

## Use a style

Load Abgin's CSS first, then the style:

```css
@import "@abgin/css";
@import "@abgin/styles/clay.css";
```

`@abgin/styles/<style>.css` holds the whole style. To load only what your components need, use
`@abgin/styles/<style>/base.css` and `@abgin/styles/<style>/<component>.css`, or pass the package's `styles.json`
to `selectCss` from `@abgin/css/select`:

```js
import { importCss, selectCss } from "@abgin/css/select";
import styles from "@abgin/styles/styles.json" with { type: "json" };

const selection = selectCss({ manifest, sources, designs: styles.designs, languages: ["clay"] });
```

With Tailwind, name the style in the plugin's `languages` option instead (`@plugin "@abgin/tailwind" { languages: clay; }`):
see [Styles](https://abgin.dev/docs/integrations/tailwind/). A class prefix works too.

## Motion

The styles share one optional script, the engine. It adds the motion CSS can't do alone, such as Clay's stretch when
you drag a knob, as each style asks in its CSS, and it can move the light. The CSS works without it.

```js
import { start } from "@abgin/styles/engine";

start(document.documentElement);
```

The light is still. To let it follow the pointer, or the tilt of a phone, pass `{ follow: "pointer" }` as well. It
restyles the whole page as it moves, so keep it for small pages: see
[A moving light](https://abgin.dev/docs/styling/styles/).

## Colors

Clay, Jelly and Skeuo have colors of their own, chosen for their material. To put your brand color in, see
[Your colors in a style](https://abgin.dev/docs/styling/themes/).
Neumorphism takes the colors of your theme.

The colors of Clay, Jelly and Skeuo are [ready-made themes](https://abgin.dev/themes/)
of `@abgin/css`, named in each style's manifest (`"theme"`): a region of one of them takes its style's colors by
itself while its theme is a built-in one (light, dark, auto). Give it any other theme and that theme's colors make the
clay, the jelly or the hardware. To use them with another style, load `@abgin/css/themes/sadaf.css`, `themes/nilufar.css`
or `themes/simin.css` and set `data-theme` to `"sadaf"`, `"nilufar"` or `"simin"`, or `"sadaf-dark"`, `"nilufar-dark"`
or `"simin-dark"` for dark.

## Fonts

Clay and Jelly look best with Nunito. It is not loaded unless you add it:

```css
@import "@abgin/styles/fonts/nunito.css";
```

Without it, they use the system's rounded font.

## License

MIT. Nunito is under the SIL Open Font License (`fonts/OFL.txt`).
