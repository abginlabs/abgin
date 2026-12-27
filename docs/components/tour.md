# Tour

Use it to show people around: a light goes from one part of the page to the next, and a small card says what the part is
for. Three or four steps are enough.

**Any screen.** On a phone the card stands at the bottom of the screen, or at the top when the part is at the bottom.

```html
<button type="button" class="btn" data-tour-start="welcome">Show me around</button>

<div class="tour" popover="manual" id="welcome">
  <div data-tour-for="#search">
    <h3>Find any piece</h3>
    <p>Type a name, a glaze or a shelf.</p>
  </div>
  <div data-tour-for="#new" data-tour-next="click">
    <h3>Now you: add a piece</h3>
    <p>Press the round button. The tour goes on by itself.</p>
  </div>
</div>
```

```js
import { tour } from "@abgin/ui/tour";

tour.mount(document.querySelector("#welcome"));
// or let @abgin/ui/auto mount it
```

The steps are plain HTML, so a template of Laravel, a component of React or Vue, or a file writes them in the same way.
The script adds the light, the buttons and the count.

[Try it in the playground](../../examples/documentation/playground.html?component=tour), with every light. The
[review example](../../examples/documentation/overlays.html#tour) shows a page to its reader.

## Classes

Element: `<div popover="manual">` with a `<div>` for each step. JavaScript: required (`@abgin/ui/tour`).

| Class | Meaning |
|---|---|
| `tour` | Base class. The light glides from part to part, and the rest of the page is dark |
| `tour-liquid` | The light stretches like a drop on its way |
| `tour-iris` | It closes, and opens at the next part |
| `tour-comet` | It becomes a spark, flies over in a curve, and opens there |
| `tour-fade` | It fades from one part to the next |
| `tour-blur` | The rest of the page is blurred |
| `tour-gray` | The rest of the page loses its colors |
| `tour-clear` | The rest of the page stays as it is. Only the ring shows the part |
| `tour-dots` | Dots in place of "2 of 4" |
| `tour-line` | A line along the bottom of the card in place of "2 of 4" |
| `tour-light` `tour-shade` `tour-ring` | Made by the script: the light over the page, the shade with its hole, and the ring |
| `tour-foot` `tour-count` `tour-close` | Made by the script, in the card: the row of buttons, how far people are, and the cross |

## Settings of a step

| Attribute | Meaning |
|---|---|
| `data-tour-for="#search"` | The part, as a selector. Without it the card stands in the middle |
| `data-tour-next="click"` | The step goes on when this happens on the part. People can use the part meanwhile |
| `data-tour-free` | People can use the part, and go on with the button |
| `data-tour-page="/orders"` | The page of this step. The tour opens it and goes on there, when that page has the same tour |
| `data-tour-wait="2000"` | How long to wait for a part that isn't there yet, in milliseconds |
| `data-tour-air="8"` | The room between the part and the light, in pixels |
| `data-placement="inline-end center"` | Where the card stands, as for a [popover](popover.md). The default is `block-end center` |

A part that never comes is skipped. A part that moves, grows or scrolls keeps its light.

## Settings of the tour

| Attribute | Meaning |
|---|---|
| `data-tour-start="welcome"` | On a button: it starts the tour with this `id` |
| `data-tour-auto` | On the tour: it starts by itself, once for each visitor |
| `data-label-next` `data-label-back` `data-label-done` `data-label-end` | The words of the buttons |
| `data-label-count="{step} of {total}"` | How far people are |

## JavaScript

```js
import { startTour, tourEnd, tourStart } from "@abgin/ui/tour";

tourStart(document.querySelector("#welcome")); // tourStart(element, 3) starts at the third step
tourEnd(document.querySelector("#welcome"));

// From a list, without HTML
startTour(
  [
    { for: "#search", title: "Find any piece", text: "Type a name or a shelf." },
    { for: "#new", title: "Add a piece", next: "click" },
  ],
  "tour-liquid tour-blur",
);
```

It sends `abgin:tour` for each step and at the end. `event.detail` has `step`, `total`, `open`, and `done`, which is true
when people saw the last step.

## Keyboard

The right arrow goes on, the left arrow goes back, and Escape ends the tour. Tab stays in the card, and reaches the part
too when people can use it.

## How it moves

| Moment | What you see |
|---|---|
| It starts | The page gets dark, and the light closes in from the edges to the first part |
| Another step | The light glides over and takes the size and the corners of the next part. The card goes with it |
| The same with `tour-liquid` | The front edge runs ahead, and the back edge follows |
| `tour-iris` | The light closes to nothing, and opens at the next part a little too wide |
| `tour-comet` | The light shrinks to a spark that flies over with a tail |
| It arrives | One wave goes out from the ring. Where people have to press the part, the waves go on |
| It ends | The light and the card fade |

With reduced motion it only fades from part to part.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-tour-color` | the primary color | The ring, the light around it, the dots and the line |
| `--ab-tour-shade` | a dark blue, 62% | The color over the rest of the page |
| `--ab-tour-filter` | nothing | What happens to the rest of the page, such as `blur(4px)` or `sepia(1)` |
| `--ab-tour-max-size` | `21rem` | How wide the card may be |
| `--ab-tour-padding` | 20px, more with round corners | The room inside the card |
| `--ab-tour-bg` | the page color | The fill of the card |
| `--ab-tour-face` | nothing | A gradient or a grain on the card |
| `--ab-tour-fg` | the text color | The text |
| `--ab-tour-border` | the border color | The border |
| `--ab-tour-radius` | the container radius | The corners |
| `--ab-tour-shadow` | a soft dark shadow | The shadow of the card |

## Do and don't

| Do | Don't |
|---|---|
| Keep it to three or four steps. | Explain every button. Most people leave a tour of seven steps. |
| Let people start it, with a button they can find again later. | Start it over a page people have just come to work on. |
| Say what the part does for them: "Find any piece". | Name what they can see: "This is the search field". |

## Accessibility

- The card is a dialog named by the heading of its step. The focus goes into it, and back to the button at the end.
- A screen reader reads each new step.
- The part is blocked while it is only shown. With `data-tour-next` or `data-tour-free` people can reach it with the mouse
  and the keyboard.
- Each step has its own words, so nobody needs to see the light to follow.

## Direction

In right-to-left pages the card, the line and the arrow keys turn around.

## Standard and glass

The card is an `overlay` surface, like a popover: opaque in Standard, glass in Glass.
