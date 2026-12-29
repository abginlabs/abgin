# Knob

Use a knob for a value you turn, like the gain or the mix on studio gear: a round dial with an arc that shows how far
it is turned. It takes less room than a [range](range.md) and suits a row of settings that work together. For a value
people set once and read at a glance, a range is plainer.

**Any screen.** A knob is turned by dragging up and down, so it works with a finger as with a mouse.

**A dial from the first moment.** The stylesheet draws the dial, so the page never shows a slider first, and nothing
moves when the script arrives. `@abgin/ui/knob` turns it. In a browser with scripts switched off the knob is a plain
slider that works with the mouse, touch and the keyboard.

```html
<div class="knob" style="--ab-knob-value: 0.4">
  <input class="knob-input" type="range" min="0" max="100" value="40" aria-label="Gain" />
  <span class="knob-value" aria-hidden="true">40</span>
  <span class="knob-label" aria-hidden="true">Gain</span>
</div>
```

```js
import { knob } from "@abgin/ui/knob";

for (const element of document.querySelectorAll(".knob")) knob.mount(element);
// or let @abgin/ui/auto mount every knob, now and later
```

Write `--ab-knob-value` in your HTML, as above, and the needle and the arc are right before the script has loaded. It is
the part of the way from `min` to `max`: `(value - min) / (max - min)`. Leave it out and the dial waits with an empty
arc and no needle until the script reads the input. From then on the script keeps it up to date.

[Try it in the playground](../../examples/documentation/playground.html?component=knob), with every color and size.

## Classes

Element: a `<div>` (or a `<label>`) around an `<input type="range">`. JavaScript: `@abgin/ui/knob` turns it.

| Class | Meaning |
|---|---|
| `knob` | Base class, on the wrapper |
| `knob-input` | The range input. Its `min`, `max`, `step` and `value` are the knob's |
| `knob-value` | Optional: the value, written by the script as it changes (the input's `aria-valuetext` if it has one) |
| `knob-label` | Optional: a short name under the knob |
| `knob-min`, `knob-max` | Optional: the first and the last number, just outside the rim at the two ends of the arc |
| `knob-inside` | The value stands large in the middle of the cap, and the needle keeps to the rim |
| `knob-unit` | Optional, with `knob-inside`: a small word under the value, such as "minutes" |
| `knob-menu`, `knob-stop` | A menu: a knob on a `<nav>`, with a link at each stop. See [A knob that is a menu](#a-knob-that-is-a-menu) |
| `knob-primary`, `knob-secondary`, `knob-accent`, `knob-neutral`, `knob-info`, `knob-success`, `knob-warning`, `knob-error` | The color of the arc and the needle; primary by default |
| `knob-xs`, `knob-sm`, `knob-md`, `knob-lg`, `knob-xl` | Size: 2.75rem, 3.25rem, 4.5rem (the default), 6.5rem and 9rem across. The smallest is still a 44 px target |
| `knob-center` | The zero is at the top, and the arc runs from there to either side, for balance, tone or a filter |

`--ab-knob-zero` puts the zero elsewhere, from `0` at the start to `1` at the end:

```html
<div class="knob knob-center" style="--ab-knob-value: 0.7">
  <input class="knob-input" type="range" min="-10" max="10" value="4" aria-label="Balance" />
</div>
```

### The number inside

On a large knob the value can stand in the middle of the cap. `knob-min` and `knob-max` say where the scale starts and
ends:

```html
<div class="knob knob-inside" style="--ab-knob-size: 12rem; --ab-knob-value: 0.3636">
  <input class="knob-input" type="range" min="5" max="60" step="5" value="25" aria-label="Time" aria-valuetext="25 minutes" />
  <span class="knob-value" aria-hidden="true">25</span>
  <span class="knob-unit" aria-hidden="true">minutes</span>
  <span class="knob-min" aria-hidden="true">5</span>
  <span class="knob-max" aria-hidden="true">60</span>
</div>
```

The value grows with the knob. A knob with a `knob-unit` writes the number alone, also when the input has an
`aria-valuetext`. `knob-inside` suits `knob-lg` and larger.

### A knob that is a menu

For an app with two to five places. The names stand round the knob, from the start over the top to the end, and they are
plain links, so the keyboard, a screen reader and a router use them as any other link. The knob is for the hand: turn it,
the name it points at lights up, and letting go opens that place.

```html
<nav class="knob knob-menu knob-lg" aria-label="Main">
  <a class="knob-stop" href="/stones">Stones</a>
  <a class="knob-stop" href="/" aria-current="page">Today</a>
  <a class="knob-stop" href="/body">Body</a>
  <input class="knob-input" type="range" min="0" max="1" step="any" value="0.5" inert />
</nav>
```

```js
import { knob } from "@abgin/ui/knob";
import { knobMenu } from "@abgin/ui/knob-menu";

const menu = document.querySelector(".knob-menu");
knob.mount(menu);
knobMenu.mount(menu);
// or let @abgin/ui/auto do both
```

The knob points at the link with `aria-current`, and follows when your router moves it. Letting go clicks the link, so a
click handler of yours runs as usual. Keep the input `inert`: the links are the menu, and nothing is there twice. A
`<button>` works as a `knob-stop` too.

`--ab-knob-room` is the room at each side for the names, `6rem` by default.

## How it moves

| Moment | What you see |
|---|---|
| Drag | The needle and the arc follow the finger at once |
| Keyboard, wheel, script | The needle springs to the new value (`snappy` spring) |

With reduced motion it jumps.

## How it turns

The needle goes from -135 degrees at `min` to +135 degrees at `max`, through 270 degrees. Clockwise is always more, also
in right-to-left pages, as on any physical knob.

| Input | What it does |
|---|---|
| Drag up or right | More; down or left is less. 200px of drag turns it all the way |
| Drag with Shift | Five times finer |
| Mouse wheel | One step, while the knob has the focus, so scrolling past a knob never turns it |
| Arrow keys, Page Up/Down, Home, End | The range input's own |

A drag fires `input` as it goes and one `change` when you let go, as a slider does.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-knob-color` | primary | The arc and the needle |
| `--ab-knob-fill` | the color | The arc of the value. A design language may make it brighter than the color |
| `--ab-knob-text` | the color, mixed with the text until it reads | The needle, and the value under the knob |
| `--ab-knob-size` | 4.5rem | The whole dial, arc included |
| `--ab-knob-arc`, `--ab-knob-gap` | 7.5% and 7% of the size | The width of the arc, and the gap between it and the cap |
| `--ab-knob-track` | a light line | The part of the arc above the value |
| `--ab-knob-cap`, `--ab-knob-cap-shadow` | the surface and the first elevation | The cap you turn |
| `--ab-knob-needle`, `--ab-knob-needle-width` | the text color of the knob | The needle on the cap, and its width |
| `--ab-knob-needle-from`, `--ab-knob-needle-length` | 12% and 26% of the cap | Where the needle starts from the centre, and how long it is |
| `--ab-knob-zero` | `0`, and `0.5` with `knob-center` | Where the arc starts, 0 to 1 |
| `--ab-knob-room` | 6rem | With `knob-menu`: the room at each side for the names |
| `--ab-knob-value` | set by the script | How far it is turned, 0 to 1. Set it in your HTML, so it is right before the script has loaded |

The script sets `--ab-knob-value` and `data-abgin-knob` on the wrapper. Design languages draw their own dial
from those: a machined knob in Skeuo, a puffy ball in Clay, a lens in Glass.

## Style slots

These are [Look Contract](../LOOK_CONTRACT.md) slots. Standard leaves them unset and draws its own look; a style
such as Clay or Skeuo sets them to draw its own.

| Token | Default | What it changes |
|---|---|---|
| `--ab-knob-before-depth` | Unset | Its ::before part: its shadow |
| `--ab-knob-input-depth`, `--ab-knob-input-face`, `--ab-knob-input-fill`, `--ab-knob-input-motion`, `--ab-knob-input-scale` | Unset | The input: its shadow, painted face, fill color, motion and scale |
| `--ab-knob-label-ink-shadow`, `--ab-knob-label-tracking`, `--ab-knob-label-weight` | Unset | The label: its letter shadow, letter spacing and font weight |
| `--ab-knob-thumb-filter`, `--ab-knob-thumb-radius` | Unset | The thumb: its filter and corners |
| `--ab-knob-value-depth`, `--ab-knob-value-ink`, `--ab-knob-value-ink-shadow`, `--ab-knob-value-padding`, `--ab-knob-value-radius` | Unset | The value: its shadow, letter color, letter shadow, inner space and corners |

## Do and don't

| Do | Don't |
|---|---|
| Use knobs for a row of settings that work together, like a mixer. | Use a knob for one value on a form. A [range](range.md) is plainer. |
| Show the value under it when the number matters. | Use a knob for an exact number such as an age. A number field fits that. |

## Accessibility

- Give the input a name: `aria-label`, or a `<label class="knob">` around it with the name in `knob-label`.
- Keep `knob-value` and `knob-label` `aria-hidden` when the input already says them, so nothing is read twice.
- For a value with a unit, set `aria-valuetext` on the input ("40 percent"); the script shows it in `knob-value` too.
- The focus ring goes around the cap. In forced colors the arc takes the system's highlight color.

- In a `knob-menu` the links are the menu, in the order you write them. Give the `<nav>` a name, and keep the input
  `inert`.

## Direction

In a right-to-left page the first name of a `knob-menu` stands at the right.
Clockwise is always more, in right-to-left pages too, as on any physical knob, and so is a drag up or to the right.
Where scripts are off, the slider follows the page's direction, as a range does.

## Standard and glass

In glass appearance the cap is a clear lens over the dial, with a bright rim and a lit top edge, so the page shows
through it. The arc stays opaque, so the value is legible. Held, the lens grows a little, as the thumb of a range does.
