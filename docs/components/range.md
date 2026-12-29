# Range

Use a range input to adjust a bounded value along a track.

**Any screen.**

```html
<label for="volume">Volume</label>
<input class="range" type="range" id="volume" min="0" max="100" value="60" />
```

[Try it in the playground](../../examples/documentation/playground.html?component=range), with every color, size, and
look, and its code for HTML, React, and Vue.

Try the [range in the form example](../../examples/documentation/data-entry.html#range) with the pointer and arrow keys. The input's label identifies the value it adjusts.

## Classes

Element: `<input type="range">`. JavaScript: optional (`@abgin/ui/range-pair` for a pair, `@abgin/ui/range-lens` for a lens in Firefox).

| Class | Meaning |
|---|---|
| `range` | Base class |
| `range-primary`, `range-secondary`, `range-accent`, `range-neutral`, `range-info`, `range-success`, `range-warning`, `range-error` | Semantic color |
| `range-xs`, `range-sm`, `range-md`, `range-lg`, `range-xl` | Size; `md` is the default |
| `range-vertical` | Stands up, its start at the bottom, as a fader; 10rem long, or as long as `--ab-range-length` or its height says |
| `range-center` | Fills from the middle to the handle, to either side, for balance, tone or tempo. See [from the middle](#from-the-middle) |
| `range-plain` | No filled part, for a value that is only a place, such as a crossfader |
| `range-lens` | The track is a picture, and the handle magnifies what lies under it. See [a lens](#a-lens) |
| `range-pair` | On a `<div>` around two ranges: a lowest and a highest value on one track. See [from and to](#from-and-to) |
| `range-bubble` | The value over a handle of a pair. The script writes it; you don't add it |

The default color is primary.

## From the middle

Some values have their zero in the middle: balance, tone, tempo, a correction of a photo. `range-center` fills from
there to the handle, whichever side it is on, and the empty track at the zero says "nothing changed":

```html
<input class="range range-center" type="range" min="-12" max="12" value="4" aria-label="Treble" />
```

`--ab-range-zero` puts the zero elsewhere, from `0` at the start to `1` at the end. For a scale from -10 to 40, it is a
fifth of the way: `style="--ab-range-zero: 0.2"`.

A crossfader goes from one thing to another and has no amount. `range-plain` leaves the filled part out.

## A lens

Colors, days and photos are easier to choose when you see them. A `range-lens` has a picture for a track, and its handle
is a magnifier that glides over it:

```html
<input
  class="range range-lens"
  type="range"
  min="1"
  max="5"
  value="2"
  aria-label="Shade"
  aria-valuetext="Coral"
  style="
    --ab-range-count: 5;
    --ab-range-picture: linear-gradient(
      90deg,
      oklch(82% 0.08 20) 20%,
      oklch(70% 0.16 30) 0 40%,
      oklch(60% 0.2 25) 0 60%,
      oklch(48% 0.17 20) 0 80%,
      oklch(36% 0.11 15) 0
    );
  "
/>
```

- `--ab-range-picture` is any image: a gradient, a photo, or an SVG with the days of a month. It fills the track.
- `--ab-range-ratio` is the width of a photo divided by its height, such as `1.5`. The photo then keeps its shape, and the
  track shows a strip out of its middle.
- `--ab-range-count` says how many equal fields it has, one for each value. The chosen one then stands in the middle of
  the lens, the first and the last too. Leave it out for a picture without fields, such as all hues from red to red.
- `--ab-range-track` shows past the ends of the picture. Give it the color of the picture there.
- Say what is chosen in words: write `aria-valuetext` and a visible name with one line of your own script.

Chrome, Edge and Safari move the picture in the lens by themselves. Firefox needs `@abgin/ui/range-lens` (or
`@abgin/ui/auto`), which writes the place as `--ab-range-at`, from 0 to 1. An app that draws the range itself, such as in
React, can write it too.

## Upright

`range-vertical` stands the range up. `--ab-range-length` says how long it is; a `height` does the same. The range is
turned by its writing mode, so `block-size` is how wide it is, and `inline-size` how long.

```html
<input class="range range-vertical" type="range" aria-label="Volume" style="--ab-range-length: 14rem" />
```

## From and to

Two ranges in a `range-pair` share one track, for a price from and to, or the hours of a day. Each stays an ordinary
range, with its own name in the form, its own label, and its own keys:

```html
<p id="price">Price</p>
<div class="range-pair" role="group" aria-labelledby="price" data-label="{value} €">
  <input class="range" type="range" name="from" min="0" max="500" step="10" value="80" aria-label="Lowest price" />
  <input class="range" type="range" name="to" min="0" max="500" step="10" value="320" aria-label="Highest price" />
</div>
```

`@abgin/ui/range-pair` (or `@abgin/ui/auto`) does the rest:

- It fills the band between the handles, and keeps the first at or below the second: a handle stops at the other one.
- A press on the track moves the handle nearer to it.
- It writes each value over its handle, and one label for both when they come close. `data-label` gives the values a
  unit, such as `{value} €`, and screen readers hear the same; the numbers take the digits of the page's language.

Without the script both handles work and the form gets both values, but the band between them isn't drawn.

## How it moves

| Moment | What you see |
|---|---|
| Drag | The thumb follows the browser's own slider. In Glass it turns into a clear lens and grows, so the track shows through it, and settles back when you let go |
| Hover and press | The thumb takes on some of the range color |
| Keyboard focus | The focus ring fades in and grows out from the edge |
| Disabled | Faded to `--ab-state-disabled-opacity`, nothing moves |

With reduced motion the lens still shows in Glass, but the thumb doesn't grow.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-range-color` | `--ab-color-primary` | The filled part and the thumb's ring |
| `--ab-range-size` | from the size class | The thumb |
| `--ab-range-lens-scale` | `1.4` | How much the glass lens grows while you drag. It never grows past the input's height (24 px, or 44 px on touch screens) |
| `--ab-range-fill` | the color | The filled part of the track |
| `--ab-range-track` | a soft gray from the text color | The empty part of the track |
| `--ab-range-track-size` | 30% of the thumb | How thick the track is |
| `--ab-range-length` | `10rem` | How long a vertical range is |
| `--ab-range-zero` | `0.5` | Where a `range-center` fills from, `0` at the start and `1` at the end |
| `--ab-range-picture` | all hues | The track of a `range-lens`, and what its handle magnifies |
| `--ab-range-count` | Unset | How many equal fields that picture has |
| `--ab-range-ratio` | Unset | The width of a photo by its height, so it keeps its shape |
| `--ab-range-zoom` | `1.8` | How much the lens magnifies |
| `--ab-range-lens-size` | 2.75 times the thumb | The lens; the track is 62% of it |
| `--ab-range-at` | `0.5` | Where the lens is, from 0 to 1. Only for Firefox; the script writes it |
| `--ab-range-fill-size` | as thick as the track | How thick the filled part is |
| `--ab-range-thumb` | base 100 | The fill of the thumb |
| `--ab-range-text` | the color, deep enough to see | The ring around the thumb |
| `--ab-range-target` | `24px`, `44px` for a finger | The height that reacts to a press |
| `--ab-range-band` | the color | The band between the handles of a pair |
| `--ab-range-band-size` | 30% of the thumb | How thick that band is |
| `--ab-range-low`, `--ab-range-high` | `0` | Where the band starts and ends, from 0 to 1. The script sets them |

## Style slots

These are [Look Contract](../LOOK_CONTRACT.md) slots. Standard leaves them unset and draws its own look; a style
such as Clay or Skeuo sets them to draw its own.

| Token | Default | What it changes |
|---|---|---|
| `--ab-range-face` | Unset | The range: its painted face |
| `--ab-range-fill-face` | Unset | The filled part where the track draws it: the color stops from its middle to its edge |
| `--ab-range-progress-depth`, `--ab-range-progress-face` | Unset | The progress: its shadow and painted face |
| `--ab-range-thumb-depth`, `--ab-range-thumb-face`, `--ab-range-thumb-fill`, `--ab-range-thumb-filter`, `--ab-range-thumb-inline-size`, `--ab-range-thumb-radius`, `--ab-range-thumb-scale` | Unset | The thumb: its shadow, painted face, fill color, filter, width, corners and scale |
| `--ab-range-track-depth` | Unset | The track: its shadow |
| `--ab-range-lens-depth` | A bright rim and a shadow | The lens: its rim, the light on it and its shadow |
| `--ab-range-center-face` | A bar in the filled color | The part that `range-center` fills: its picture |

## Do and don't

| Do | Don't |
|---|---|
| Use it when the feel matters more than the exact number, like volume. | Use it for an exact number such as an age. A number field or a [stepper](stepper.md) fits that. |
| Show the value next to it when the number matters. | Make the steps so small that a finger can't land on one. |

## Accessibility

- The browser handles native arrow, Page Up, Page Down, Home, and End keys where supported.
- Give the input a label. When the exact value matters, display it as text and update it on input, for example in
  `<output for="volume">60</output>`.
- The built-in thumb ring targets 3:1 against the page. The control is at least 24 px high, or 44 px for coarse
  pointers.
- In forced colors, the browser draws the native control.

## Direction

The value increases from the inline start. Native keyboard handling follows the control’s direction. `range-vertical`
turns the control with the writing mode: the value increases upward whatever the page’s direction, and the up arrow
raises it.

## Standard and glass

In glass appearance, the thumb uses CSS material. The track stays opaque so the selected value remains visible; in pure
glass (`data-material="clear"`) it is a clear groove, and what is chosen has its color. While
you drag, the thumb becomes the same clear lens as the toggle's knob. On iPhone, Safari shows the press only when the page
listens for touches; `@abgin/ui/auto` does that for you.

## Unsupported

Variants, shapes, and tick marks.

## Limits

Firefox has a part of its own for the filled part. In Chrome and Edge 116 and Safari 26, and later ones, the track draws
it: a view timeline tells the track where the thumb is, with no script. An older Chrome or Safari lets the thumb draw it.
There the start of the fill is square, a `range-center` has no filled part, and a style's soft shadow around the thumb is cut at the edges of the range. A
vertical range needs a browser with vertical form controls (Chrome 124, Safari 17.4, Firefox 120); an older one shows it
lying down.
