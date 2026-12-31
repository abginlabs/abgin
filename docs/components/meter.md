# Meter

Use a meter to show how much of something there is: the storage left on a phone, the charge of a battery, a share of
sales. It is a bar by default, or a ring like the rings of Apple Watch and the download ring on iPhone. For a task that
is under way, a [progress bar](progress.md) says how far along it is; the ring works for that too.

**Any screen.** A bar stretches to the width it has; a ring keeps its size.

```html
<label for="storage">7.8 GB of 10 GB used</label>
<meter class="meter" id="storage" value="7.8" min="0" max="10" low="6" high="9" optimum="2"></meter>

<meter class="meter meter-circle" value="0.72" aria-label="Move goal"></meter>
<progress class="meter meter-circle" value="40" max="100" aria-label="Downloading"></progress>
```

[Try it in the playground](../../examples/documentation/playground.html?component=meter), with every color and size,
and its code for HTML, React, and Vue.

The [feedback example](../../examples/documentation/feedback.html#meter) shows the storage of a release as a bar and a
ring, which turn amber as the space runs low. The [dashboard starter](../../examples/documentation/dashboard.html) shows
the share of each best seller.

## Classes

Element: a `<meter>`, or a `<progress>` for the ring of a task under way. JavaScript: optional, for the ring
(`@abgin/abgin/ui/meter`).

| Class | Meaning |
|---|---|
| `meter` | Base class. A bar that fills with the value |
| `meter-primary`, `meter-secondary`, `meter-accent`, `meter-neutral`, `meter-info`, `meter-success`, `meter-warning`, `meter-error` | The color of a good value; `primary` is the default |
| `meter-xs`, `meter-sm`, `meter-md`, `meter-lg`, `meter-xl` | Size: how thick the bar is, or how big the ring; `md` is the default, an 8 px bar or a 40 px ring |
| `meter-circle` | A ring that fills clockwise from the top, with round ends |
| `meter-ring`, `meter-inside` | A frame around a ring, and what stands in its middle: a number, a picture or a button |
| `meter-vertical` | A bar that stands up and fills from the bottom, such as the level of a sound. `--ab-meter-length` says how tall |
| `meter-span` | A bar from one value to another on a scale, on a `<span>` |

## Good, fair, and poor

Give the meter `low`, `high`, and `optimum`, and the browser sorts the value into a region. The bar keeps its color in
the good region, turns amber with stripes in the fair one, and red with stripes twice as close in the poor one, so the
color is never the only sign. For storage, where less is better, set `optimum`
below `low`: 7.8 GB of 10 with `low="6"` and `high="9"` is fair, and 9.5 GB is poor.

A ring keeps one color, because browsers tell CSS the region of a bar only. To turn a ring amber or red, change its
color class as the value changes, `meter-warning` and then `meter-error`, as the feedback example does, and say it in
words beside the ring too, such as "Almost full": a color alone is not enough.

## From one value to another

A `<meter>` holds one value. For two, such as the coldest and the warmest of a day, the opening hours or the lowest and
the highest price of a year, use a `<span class="meter meter-span">`. Give it `--ab-meter-low` and `--ab-meter-high`, as
plain numbers in any unit, and say once around the bars where their scale begins and ends, so they compare:

```html
<ul style="--ab-meter-min: 10; --ab-meter-max: 30">
  <li>
    Today, 11 to 18 degrees
    <span class="meter meter-span" style="--ab-meter-low: 11; --ab-meter-high: 18; --ab-meter-mark: 15"></span>
  </li>
  <li>
    Friday, 14 to 24 degrees
    <span class="meter meter-span" style="--ab-meter-low: 14; --ab-meter-high: 24"></span>
  </li>
</ul>
```

`--ab-meter-mark` puts a dot on one more value, such as how warm it is now. `--ab-meter-picture` takes a gradient that lies
over the whole scale, so each bar shows its own part of it, from cold to warm. Right to left, turn it round with
`linear-gradient(calc(90deg * var(--ab-direction-sign)), …)`. It needs no script.

The bar says nothing to a screen reader. Write both values beside it, or give it `role="img"` and an `aria-label`.

## The ring

`meter-circle` turns a `<meter>` or a `<progress>` into a ring. A `<progress>` without a value has no end in sight: a
quarter of the ring goes round instead.

Put something in the middle with a `meter-ring` around the ring and a `meter-inside` after it. The frame is as big as the
ring, and what is inside stays in its middle. A picture is cut round and fills the middle:

```html
<div class="meter-ring">
  <meter class="meter meter-circle meter-xl" value="1.4" max="2" aria-label="Water today"></meter>
  <div class="meter-inside" aria-hidden="true">70%</div>
</div>
```

The ring needs the value as a number in CSS. Chrome and Edge read it from the attributes. Firefox and Safari can't yet,
so mount `@abgin/abgin/ui/meter` on the ring, or let `start()` do it. It passes the value on as `--ab-meter-value`,
from 0 to 1, and keeps it up to date. You can also set that property yourself, for example in React:
`style={{ "--ab-meter-value": 0.72 }}`. Without either, the ring stays empty in those browsers.

```ts
import { meter } from "@abgin/abgin";

for (const ring of document.querySelectorAll<HTMLElement>(".meter-circle")) meter.mount(ring);
```

## How it moves

| Moment | What you see |
|---|---|
| Change | The bar or the ring slides to the new value (`--ab-duration-normal`), and the color fades into its region |
| Loading | A `<progress>` ring without a value turns once every `--ab-duration-loop` |

With reduced motion the value jumps, and the loading ring holds still.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-meter-color` | primary | The color of a good value, and of a ring |
| `--ab-meter-fair` | warning | The color of a fair value |
| `--ab-meter-poor` | error | The color of a poor value |
| `--ab-meter-track` | the text color at 16% | The empty part |
| `--ab-meter-size` | `0.5rem` | How thick the bar is |
| `--ab-meter-length` | `6rem`, 24 steps of the space | How tall a vertical meter is |
| `--ab-meter-radius` | `--ab-radius-pill` | The corners of the bar |
| `--ab-meter-ring` | `2.5rem` | How big the ring is |
| `--ab-meter-thickness` | 14% of the ring | How thick the band of the ring is |
| `--ab-meter-value` | read from the attributes | How full the ring is, from 0 to 1 |
| `--ab-meter-low`, `--ab-meter-high` | none | Where a `meter-span` begins and ends |
| `--ab-meter-min`, `--ab-meter-max` | `0`, `100` | Where its scale begins and ends. Set them around several bars |
| `--ab-meter-mark` | none | One more value on it, as a dot |
| `--ab-meter-picture` | none | A gradient or a picture over the whole scale |

## Style slots

These are [Look Contract](../LOOK_CONTRACT.md) slots. Standard leaves them unset and draws its own look; a style
such as Clay or Skeuo sets them to draw its own.

| Token | Default | What it changes |
|---|---|---|
| `--ab-meter-circle-depth` | Unset | The circle: its shadow |
| `--ab-meter-depth` | Unset | The meter: its shadow |

## Do and don't

| Do | Don't |
|---|---|
| Say the number in words next to the meter: "7.8 GB of 10 GB". | Let the bar be the only place the value shows. |
| Use a meter for an amount, and a [progress bar](progress.md) for a task that finishes. | Use a meter to show that a page is loading. |
| Set `low`, `high`, and `optimum` when some values are a problem. | Color a meter red with a class to warn. Let the regions do it, so it changes with the value. |

## Accessibility

- A `<meter>` is read with its name and value, such as "Storage, 7.8". Name it with a `<label>`, `aria-label`, or
  `aria-labelledby`, and put the value in words close by, since a screen reader may not say the unit.
- A `<progress>` ring is read like any progress bar. Without a value it is read as busy.
- The end of the bar has a thin, deeper edge, so a light color such as amber keeps 3:1 against the track.
- The fair and the poor part of a bar carry stripes, so they are told apart without color, also in forced colors.
- In forced colors the bar and the ring use the highlight color on the canvas, with an outline.

## Direction

Right to left, a bar fills from the right. A ring always fills clockwise from the top, like a clock.

## Standard and glass

A meter looks the same in Standard and in regular Glass. It is content, not glass.

In pure glass (`data-material="clear"`) the track is a groove of clear glass, as the track of a progress bar is. The
filled part keeps its color. Import `@abgin/abgin/styles/glass/meter.css` for it.

## Disabled

A meter has no disabled look: it shows a value, and there is nothing to press.

## Unsupported

Variants. The `pill` and `square` shapes: use `--ab-meter-radius` for square corners on a bar.

## Limits

A ring keeps its color in every region, because a browser doesn't tell CSS which region a value is in; only the bar
draws the regions. Text inside a `<meter>` is only shown where meters aren't supported, so put a number in the middle
of a ring with your own layout.
