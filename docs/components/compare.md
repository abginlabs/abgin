# Compare

Use a compare to show what changed: a photo before and after, a page with and without a new look, a map then and now.
Two versions of the same thing lie on each other, and people drag a line between them. Both versions need the same size
and the same place for everything in them, or there is nothing to compare.

**Any screen.** A finger, a mouse and the keyboard all move the line. On a phone the page still scrolls when a finger
goes up or down over it.

**Pictures and live parts.** A version is a picture, or a part of the page whose buttons and fields go on working.

```html
<div class="compare">
  <img class="compare-item" src="roof-old.jpg" alt="The old roof, with missing tiles" />
  <img class="compare-item" src="roof-new.jpg" alt="The new roof" />
  <input class="compare-range" type="range" value="50" aria-label="Show more of the old roof" />
</div>
```

```js
import { compare } from "@abgin/abgin";

for (const element of document.querySelectorAll(".compare")) compare.mount(element);
// or let start() mount every compare, now and later
```

[Try it in the playground](../../examples/documentation/playground.html?component=compare), with pictures, two live
versions, and a line that goes up and down. The [meetup example](../../examples/documentation/meetup.html#place) shows
a river by day and at night.

## Classes

Element: a `<div>` around two versions and an `<input type="range">`. JavaScript: `@abgin/abgin/ui/compare`. Before it runs,
the line stands still in the middle.

| Class | Meaning |
|---|---|
| `compare` | Base class, on the element around everything |
| `compare-item` | A version. Exactly two: the first shows from the start to the line, the second from there on. An `<img>`, a `<figure>` with a picture in it, or any element |
| `compare-range` | The range input, a child of the compare. Nobody sees it; it holds the value, the keyboard, and what a screen reader hears |
| `compare-label` | Optional: the name of a version, on a [badge](badge.md) in it. It stands in the lower outer corner, and the line covers it on its way |
| `compare-handle` | Optional: a handle of your own, on a round [button](button.md) such as `btn btn-primary btn-circle`. Without one, the script adds a plain button of the page's style |
| `compare-vertical` | The line lies across: the first version above it, the second below |

## How the line moves

| What you do | What happens |
|---|---|
| Drag the handle, or anywhere on the line | The line stays under the hand |
| Press a picture | The line comes there, and you can go on dragging |
| Tap a picture | The line comes there |
| Swipe up or down over it | The page scrolls |
| Arrow keys, Page Up, Page Down, Home, End | The range input's own, and the line follows |
| Tab to something under the other version | The line steps aside, so what has the focus is seen |

A live version takes its own presses, so there only the line and its handle move it. With `compare-vertical` a finger
moves the handle or taps, because a swipe up or down scrolls the page.

A drag fires `input` as it goes and one `change` at the end, on the range input, as a slider does. To move the line from
your own code, set the value and fire `input`:

```js
range.value = "20";
range.dispatchEvent(new Event("input", { bubbles: true }));
```

## How it moves

| Moment | What you see |
|---|---|
| Drag | The line follows the pointer at once, and the two arrows step apart |
| A press on a picture, the keyboard, a script | The line glides there (`snappy` spring) |
| The value reaches an end | The handle stops before the edge, the line fades, and one version shows whole |

With reduced motion the line jumps.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-compare-line` | nearly white, in light and dark | The line, and the handle when it has no color class. What lies under them is a picture, and its light doesn't follow the page |
| `--ab-compare-ink` | nearly black | The arrows on the handle |
| `--ab-compare-line-size` | 3px | How wide the line is |
| `--ab-compare-line-face` | `none` | A gradient on the line |
| `--ab-compare-line-shadow`, `--ab-compare-handle-shadow` | soft shadows | What sets them off from a bright picture |
| `--ab-compare-handle-size` | the height of a large button | The handle |
| `--ab-compare-radius` | the corner of a card | The corners |
| `--ab-compare-reach` | 44px | How wide the strip is that takes hold of the line |
| `--ab-compare-at` | written by the script | Where the line is, from 0 to 1 |

The script sets `--ab-compare-at` and `data-abgin-compare` on the compare, which says `dragging` while the line is held.

## One side with a taste

A page can wear a [taste](../../packages/taste/README.md) on one side of the line only. The first version turns off the
pictures and the template, and names its theme; the second one wears both:

```html
<div class="compare-item" data-taste="off" data-taste-template="off" data-theme="light">…</div>
<div class="compare-item" data-theme="light">…</div>
```

## Do and don't

| Do | Don't |
|---|---|
| Compare two versions that line up, such as the same photo with other light. | Put two different photos on each other. A [carousel](carousel.md) or a grid shows them better. |
| Start where the difference shows, such as `value="35"`. | Hide the only place that says something under the line. |

## Accessibility

- Name the range input by what more of it shows: "Show more of the old roof".
- Both pictures need an `alt` that says what is different. The versions aren't hidden from a screen reader, which reads
  both.
- For a value that isn't a share, set `aria-valuetext` on the input.
- The focus ring lies inside the handle, in the color of its arrows, so it is seen on every picture. In forced colors
  the line and the arrows take the system's colors.
- In two live versions, use different `id`s, and remember that the Tab key passes through both.

## Direction

In right-to-left pages the first version is on the right, and the line and the arrow keys go the other way.

## Standard and glass

In Standard the line and the handle are white, on light and on dark pages. In glass the handle is a drop of glass that
shows the picture through it, also when the compare lies on a glass card. In Neumorphism, Clay, Jelly and Skeuo the line
is of the style's own material: a ridge, a rolled strip of clay, a strand of jelly, a machined rail.

The glass part is `@abgin/abgin/styles/glass/compare.css`. Load it wherever you load `@abgin/abgin/styles/glass.css`, also when only a
part of the page is glass: without it the handle outside that part is gray instead of white.
