# Knob

Use a knob for a value you turn, like the gain or the mix on studio gear: a round dial with an arc that shows how far
it is turned. It takes less room than a [range](range.md) and suits a row of settings that work together. For a value
people set once and read at a glance, a range is plainer.

**Works without JavaScript.** The knob is a range input in a wrapper. Without `@abgin/ui/knob` it is a plain slider
that works with the mouse, touch and the keyboard. With it, it becomes a dial.

```html
<div class="knob">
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

[Try it in the playground](../../examples/documentation/playground.html?component=knob), with every color and size.

## Classes

Element: a `<div>` (or a `<label>`) around an `<input type="range">`. JavaScript: optional, `@abgin/ui/knob`.

| Class | Meaning |
|---|---|
| `knob` | Base class, on the wrapper |
| `knob-input` | The range input. Its `min`, `max`, `step` and `value` are the knob's |
| `knob-value` | Optional: the value, written by the script as it changes (the input's `aria-valuetext` if it has one) |
| `knob-label` | Optional: a short name under the knob |
| `knob-primary`, `knob-secondary`, `knob-accent`, `knob-neutral`, `knob-info`, `knob-success`, `knob-warning`, `knob-error` | The color of the arc and the needle; primary by default |
| `knob-sm`, `knob-md`, `knob-lg` | Size: 3.25rem, 4.5rem (the default) and 6.5rem across |

## How it turns

The needle goes from -135 degrees at `min` to +135 degrees at `max`, through 270 degrees. Clockwise is always more, also
in right-to-left pages, as on any physical knob.

| Input | What it does |
|---|---|
| Drag up or right | More; down or left is less. 200px of drag turns it all the way |
| Drag with Shift | Five times finer |
| Mouse wheel | One step, while the knob has the focus, so scrolling past a knob never turns it |
| Arrow keys, Page Up/Down, Home, End | The range input's own |

A drag fires `input` as it goes and one `change` when you let go, as a slider does. The needle follows a drag at once
and springs to a value that comes from the keyboard, the wheel or a script (`snappy` spring). With reduced motion it
jumps.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-knob-color` | primary | The arc and the needle |
| `--ab-knob-size` | 4.5rem | The whole dial, arc included |
| `--ab-knob-arc`, `--ab-knob-gap` | 7.5% and 7% of the size | The width of the arc, and the gap between it and the cap |
| `--ab-knob-track` | a light line | The part of the arc above the value |
| `--ab-knob-cap`, `--ab-knob-cap-shadow` | the surface and the first elevation | The cap you turn |
| `--ab-knob-needle`, `--ab-knob-needle-width` | the color's ink | The needle on the cap |

The script sets `--ab-knob-value` (0 to 1) and `data-abgin-knob` on the wrapper. Design languages draw their own dial
from those: a machined knob in Skeuo, a puffy ball in Clay, a lens in Glass.

## Accessibility

- Give the input a name: `aria-label`, or a `<label class="knob">` around it with the name in `knob-label`.
- Keep `knob-value` and `knob-label` `aria-hidden` when the input already says them, so nothing is read twice.
- For a value with a unit, set `aria-valuetext` on the input ("40 percent"); the script shows it in `knob-value` too.
- The focus ring goes around the cap. In forced colors the arc takes the system's highlight color.

Tests and a size budget for the knob are still to come.
