# Widgets

A widget is a small tile that shows one thing at a glance: the time, a number, a list of three. Phones have them on the
home screen. `@abgin/widgets` brings them to admin panels and web apps.

> The package is new and has one widget, the [analog clock](analog-clock.md). Names may still change.

A widget is design only. It shows what your page puts in it, and it doesn't fetch data. For a grid, use the one you
have, such as Tailwind's.

```html
<article class="card widget widget-s widget-analog-clock" data-surface="bar" data-time-zone="Asia/Tehran">…</article>
```

- `card` makes it an Abgin card, so it takes the style and the theme of the page.
- `widget` is the parent: the frame, the sizes, the colors and the states that all widgets share.
- `widget-analog-clock` is the widget itself.
- `data-surface="bar"` makes the frame real glass in the Glass style. The other styles ignore it.

## Load only what you use

```sh
npm install @abgin/css @abgin/core @abgin/widgets
```

Load the parent once in your app. Then add one line for each widget you use, and one for each style you use with
colored widgets:

```css
@import "@abgin/css";
@import "@abgin/widgets/base.css";
@import "@abgin/widgets/analog-clock.css";

/* Only if you use the Jelly style with colored widgets. */
@import "@abgin/styles/jelly.css";
@import "@abgin/widgets/materials/jelly.css";
```

A widget that lives, such as a clock, has a script too. Give the ones you use to `start`, once, in the browser:

```js
import { start } from "@abgin/widgets";
import { analogClock } from "@abgin/widgets/analog-clock";

start(analogClock);
```

It runs on the widgets that are on the page now and on the ones that come later, and it cleans up after the ones that
leave. A widget that only shows something needs no script.

Your bundle holds the parent and the widgets you name. It stays the same however many widgets the package has.

If you load Abgin's CSS by component, a widget needs `card.css`, and `skeleton.css` for the pulse while it loads.

## Sizes

| Class | Shape |
|---|---|
| `widget-s` | A small square |
| `widget-m` | A wide tile, about two small ones |
| `widget-l` | A big square |
| none | It fills the place you give it |

A widget measures its own room, so it is right in any grid. From 17rem wide it shows the parts with `widget-from-m`.
From 17rem wide and high it also shows the ones with `widget-from-l`.

## Colors

Without any setting, a widget looks like the page. Two things make it colorful:

```html
<article class="card widget widget-s widget-analog-clock" data-theme="tint" style="--ab-widget-color: oklch(60% 0.2 20)">
```

`data-theme="tint"` makes a small theme from that one color, for the words and lines and for every Abgin component
inside. Any color works: if the words wouldn't read on it, the widget makes it a little deeper or lighter.

| Set | What it does |
|---|---|
| `--ab-widget-color` | The one color |
| `widget-sweep` | A gradient of it, from corner to corner |
| `widget-glow` | Soft light of three colors that belong to it |
| `--ab-widget-turn` | How far the gradient's colors are from the first, in degrees of hue: `50`, or `-70` |
| `--ab-widget-bg` | A gradient or a picture of your own. Set `--ab-widget-color` to the tone behind the words |

For a drawing of your own, put it first in the widget with the class `widget-art`, and color it with
`--ab-widget-tone`, `--ab-widget-tone-2`, `--ab-widget-tone-3` and `--ab-widget-line`.

On a picture of your own, check that the words read. The widget can't see the picture.

### Materials

In a style, a colored widget is made of that style's material: jelly, clay, colored glass, enamel in a metal rim. Each is
a file in `materials/`, named after its style. To change one, or to give Standard one, set its parts yourself:
`--ab-widget-gloss` (light and shade over the color), `--ab-widget-rim` (the edge), `--ab-widget-depth` (the shadow)
and `--ab-widget-well` (a sunken place inside, such as a dial).

## States

| `data-state` | What shows |
|---|---|
| none | The content |
| `loading` | The title and the shape of the content. Add `aria-busy="true"` |
| `empty` | The title and the `widget-message` with `data-for="empty"` |
| `error` | The title and the `widget-message` with `data-for="error"` |
| `old` | The content, and `widget-stamp` in place of the note, for "Updated 2 hours ago" |

## Change a widget

- **Its look:** set its variables, or write CSS for its parts. Your CSS wins over the package without `!important`.
- **A part of its script:** copy it with the part you change. If two widgets fit an element, the last one you give to
  `start` runs.

  ```js
  start(analogClock, { ...analogClock, match: "#server-time", now: () => new Date(Date.now() + serverOffset) });
  ```

## Make your own

A widget is a class, a small stylesheet, and a script if it lives. The parent brings the frame, the sizes, the
colors, the materials and the states.

```css
.widget-seconds .widget-value {
  font-size: 40cqmin;
}
```

```js
const seconds = {
  name: "seconds", // runs on .widget-seconds
  setup(element, { every }) {
    every("second", (date) => {
      element.querySelector(".widget-value").textContent = date.getSeconds();
    });
  },
};
start(analogClock, seconds);
```

`setup` gets the element and three tools:

| Tool | What it does |
|---|---|
| `every(beat, run)` | Runs at every new `"second"` or `"minute"`. All widgets share one timer, and it rests while the widget is out of sight or the page is hidden |
| `scope` | From [`@abgin/core/lifecycle`](../../packages/core): what you `listen()` to, `track()` or give to `onDispose()` is cleaned up when the widget leaves |
| `lang` | The language around the widget, for numbers and dates |

List the attributes your widget reads in `options`, such as `["data-time-zone"]`: when one changes, the widget begins
again.

### Adding one to the package

Put `NAME.css` in `packages/widgets/src`, and `NAME.ts` if it lives, with its export in `package.json`. The build
refuses a stylesheet that imports another one, names another widget, or has a rule that doesn't start at
`.widget-NAME`, and a parent that names a widget. That is what keeps an app's bundle as small with 200 widgets as with
one.
